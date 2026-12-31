import { createElement as h } from "react";
import { cards, events, type Table } from "../game";
import type { Network } from "../network";
import { render, type Act, type Run } from "../ui";
import { invite } from "../pairing/pairing";
import { lobby } from "../lobby/lobby";
import { Hand } from "../hand/hand";

function ballot(t: Table, act: Act) {
  const night = t.phase === "Night",
    host = t.id === "host";
  const options =
    t.canVote &&
    t.players
      .filter((p) => p.live && p.id !== t.id && !(night && p.bad))
      .map((p) =>
        render(
          "vote",
          {
            slots: { name: p.name },
            actions: {
              vote: () =>
                confirm("Vote for " + p.name + "?") &&
                act("vote", { target: p.id }),
            },
          },
          p.id,
        ),
      );
  return render("ballot", {
    show: { host, tally: t.tally, waiting: !host && !t.canVote },
    slots: {
      title: night ? "Night falls" : "Council vote",
      instructions: night
        ? "Traitors choose a civilian in secret."
        : "Discuss, then vote to expel one player.",
      tally: t.tally?.join(" / "),
      options,
    },
    actions: {
      close: () =>
        confirm("Resolve using only votes received?") && act("close"),
    },
  });
}
function players(t: Table, act: Act) {
  const host = t.id === "host",
    remove = host && t.phase === "Lobby";
  return t.players.map((p) => {
    const status = [
      !p.live && "Out",
      p.ward && "Ward",
      p.echo && "Echo",
      p.bad != null && (p.bad ? "Traitor" : "Civilian"),
    ]
      .filter(Boolean)
      .join(" ");
    const vote = p.vote
      ? " → " + t.players.find((x) => x.id === p.vote)?.name
      : "";
    return render(
      "person",
      {
        props: { dot: { className: p.online ? "on" : "" } },
        show: { remove, status: !remove, private: host && !remove },
        slots: {
          name: p.name + (p.id === t.id ? " (you)" : ""),
          status,
          hand: (p.hand?.map((k) => cards[k][0]).join(" · ") ?? "") + vote,
        },
        actions: { remove: () => act("remove", { target: p.id }) },
      },
      p.id,
    );
  });
}
interface Props {
  table: Table;
  net: Network;
  run: Run;
  cloud?: string;
  act: Act;
}
export function TableScreen({ table: t, net, run, cloud, act }: Props) {
  const host = t.id === "host",
    me = t.players.find((p) => p.id === t.id),
    active = t.players.find((p) => p.id === t.active);
  const started = t.phase !== "Lobby",
    final = t.phase === "Final",
    count = t.players.length;
  const turn = started && !final && active;
  const control = turn && (host || active === me),
    watch = me?.live && !control && started && !final;
  const event = t.event && events[t.event];
  const invitation = host && invite(t.code, net, run, cloud);
  return render("table", {
    show: {
      started,
      final,
      host,
      role: me,
      team: me?.bad,
      turn,
      event,
      prompt: !event,
      draw: control && t.phase !== "Choose",
      watch,
      empty: !count,
      reconnect: host && started,
      end: host && started && !final,
    },
    props: { vault: { value: t.bank, max: t.goal } },
    slots: {
      name: host ? "Moderator" : me?.name,
      code: t.code,
      round: started ? "Round " + t.round : count + " / 15 players",
      lobby: !started && lobby(t, act, invitation),
      bank: t.bank + " / " + t.goal + " coins",
      deck:
        "Deck " +
        t.left +
        "　 Discard " +
        t.used +
        (t.bonus ? "　 ☀ +1 coin" : "") +
        (t.skip ? "　 No night" : ""),
      peek: me?.live ? "Peek at my role" : "Eliminated • Watching",
      role: me?.bad ? "Traitor" : "Civilian",
      team: t.players
        .filter((p) => p.bad)
        .map((p) => p.name)
        .join(", "),
      winner: t.winner,
      reason: t.log[0],
      turn:
        (active === me ? "Your turn" : active?.name + "’s turn") +
        (host ? " • Host override" : ""),
      event: event?.[0],
      effect: event?.[1],
      prompt: t.phase === "Draw" ? "Draw a card" : "Keep three cards",
      draw: event ? "Continue & draw" : "Draw card",
      hand:
        control &&
        active &&
        h(Hand, {
          key: "hand-" + t.rev,
          player: active,
          table: t,
          act,
          choose: t.phase === "Choose",
        }),
      watch: watch && h(Hand, { player: me, table: t, act }),
      vote: (t.phase === "Night" || t.phase === "Council") && ballot(t, act),
      log: t.log
        .slice(0, 8)
        .map((text, i) => render("news", { slots: { text } }, i)),
      count,
      players: players(t, act),
      invite: invitation,
    },
    actions: {
      reset: () => act("reset"),
      draw: () => act(event ? "continue" : "draw"),
      end: () => confirm("End this game for everyone?") && act("reset"),
    },
  });
}
