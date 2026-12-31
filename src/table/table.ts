import { createElement as h, useEffect, useState } from "react";
import { night, type Phase, type Role, type Table } from "../game";
import { render, type Act, type Run } from "../ui";
import { invite } from "../pairing/pairing";
import { lobby } from "../lobby/lobby";
import type { Network } from "../network";

const guide: Record<Role, string> = {
  Mafia:
    "Pick a living non-Mafia target. Your team's target ticks are visible to Mafia.",
  Healer: "Protect one living person each night. You may protect yourself.",
  Police:
    "Investigate one other player each night to learn whether they are Mafia.",
  Civilian: "Listen for contradictions and vote out the Mafia.",
};
const title: Record<Phase, string> = {
  Lobby: "Lobby",
  Intro: "Night begins in",
  Night: "Night operation",
  Special: "Healer and Police",
  Dawn: "Daybreak",
  Discussion: "Discussion",
  Voting: "Town vote",
  Verdict: "The verdict",
  Final: "Game over",
};
function instructions(t: Table) {
  if (t.dead && ["Night", "Voting", "Discussion"].includes(t.phase))
    return "Spectating · You can follow the game, but cannot act.";
  switch (t.phase) {
    case "Intro":
      return "Get ready. Night starts after the countdown.";
    case "Night":
      if (t.host)
        return "Ten seconds. Mafia target ticks are visible only to Mafia and the moderator.";
      if (t.role === "Mafia")
        return "All living Mafia must tick the same target within 10 seconds. Your team's ticks update live. A missed or different tick means everyone survives the night.";
      if (t.role === "Healer")
        return "Choose one living player to protect during the ten-second night.";
      if (t.role === "Police")
        return "Choose one other player to investigate during the ten-second night.";
      return "The night action is underway. Discussion starts after the outcome.";
    case "Special":
      if (t.role === "Healer") return "Five seconds: choose who to protect.";
      if (t.role === "Police")
        return "Five seconds: choose who to investigate.";
      return t.host
        ? "Healer and Police have five seconds to act."
        : "Mafia has completed the hit. Healer and Police are acting now.";
    case "Dawn":
      return "The night outcome is shown to everyone. Discussion follows.";
    case "Discussion":
      return "Share your suspicions. The host starts voting when discussion is done.";
    case "Voting":
      return t.host
        ? "The host ends voting when everyone has voted."
        : "Choose who to vote out. A tie means everyone stays.";
    case "Verdict":
      return "Voting is closed. The town has spoken.";
    case "Final":
      return t.winner === "Mafia"
        ? "The Mafia control the city. All roles are revealed."
        : "The last Mafia member is out. All roles are revealed.";
    default:
      return "";
  }
}
function Clock({ t }: { t: Table }) {
  const [left, setLeft] = useState(() => Math.ceil((t.until - t.now) / 1000));
  useEffect(() => {
    const finish = performance.now() + t.until - t.now;
    const frame = () =>
      setLeft(Math.max(0, Math.ceil((finish - performance.now()) / 1000)));
    frame();
    const timer = setInterval(frame, 200);
    return () => clearInterval(timer);
  }, [t]);
  return render("clock", {
    slots: {
      left: Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"),
    },
    props: { time: { className: left <= 10 ? "urgent" : "" } },
  });
}
function Countdown({ t }: { t: Table }) {
  const [left, setLeft] = useState(() => Math.ceil((t.until - t.now) / 1000));
  useEffect(() => {
    const end = performance.now() + t.until - t.now;
    const timer = setInterval(
      () => setLeft(Math.max(0, Math.ceil((end - performance.now()) / 1000))),
      100,
    );
    return () => clearInterval(timer);
  }, [t]);
  return String(left);
}
const nameOf = (t: Table, id?: string) =>
  t.players.find((p) => p.id === id)?.name;
function roster(t: Table, act: Act) {
  const remove = t.host && t.phase === "Lobby";
  const team = t.role === "Mafia" && t.phase === "Night";
  return t.players.map((p) => {
    const status = [
      !p.live && "Out",
      (t.host || t.phase === "Final" || !p.live) && p.role,
      !p.online && "Offline",
    ]
      .filter(Boolean)
      .join(" · ");
    const action =
      (t.host || (team && p.role === "Mafia")) && p.choice
        ? "Selected " + nameOf(t, p.choice)
        : undefined;
    return render(
      "person",
      {
        props: {
          dot: { className: !p.live ? "eliminated" : p.online ? "on" : "" },
        },
        show: { remove, status: !remove, action, intel: p.intel },
        slots: {
          name: p.name + (p.id === t.id ? " (you)" : ""),
          status,
          action,
          intel: p.intel,
        },
        actions: { remove: () => act("remove", { target: p.id }) },
      },
      p.id,
    );
  });
}
function privateRole(t: Table) {
  if (!t.role || t.dead || t.phase === "Final") return null;
  return render(
    "secret",
    {
      show: { team: t.role === "Mafia", intel: t.intel },
      slots: {
        role: t.role,
        description: guide[t.role],
        intel: t.intel,
        team: t.players
          .filter((p) => p.role === "Mafia")
          .map((p) => p.name)
          .join(", "),
      },
    },
    "secret-" + t.rev,
  );
}
interface Props {
  table: Table;
  act: Act;
  net: Network;
  run: Run;
  cloud?: string;
}
export function TableScreen({ table: t, act, net, run, cloud }: Props) {
  const { phase, host, players } = t;
  const started = phase !== "Lobby",
    poll = phase === "Voting",
    finished = phase === "Final";
  const invitation = host && invite(t.code, net, run, cloud);
  const candidates = players.filter((p) => p.target),
    living = players.filter((p) => p.live),
    mafiaView = host || t.role === "Mafia";
  const verb =
    phase === "Night"
      ? t.role === "Healer"
        ? "Protect"
        : t.role === "Police"
          ? "Investigate"
          : "Target"
      : "Vote out";
  const choices = candidates.map((p) =>
    render(
      "target",
      {
        slots: {
          name: p.name,
          mark: p.choice ? "✓" : "",
          votes: p.votes + (p.votes === 1 ? " Mafia tick" : " Mafia ticks"),
        },
        show: {
          votes: phase === "Night" && mafiaView && p.votes > 0,
        },
        props: { button: { className: p.choice ? "sub selected" : "sub" } },
        actions: {
          select: () => {
            if (phase !== "Night" && !confirm(verb + " " + p.name + "?"))
              return;
            void act("choose", { target: p.id });
          },
        },
      },
      p.id,
    ),
  );
  const results = poll || phase === "Verdict";
  const votes =
    results &&
    players
      .filter((p) => p.live || p.id === t.victim)
      .sort((a, b) => b.votes - a.votes)
      .map((p) =>
        render(
          "vote",
          {
            slots: {
              name: p.name,
              total: p.votes + (p.votes === 1 ? " vote" : " votes"),
            },
            props: {
              total: {
                value: p.votes,
                max: living.length + Number(!!t.victim),
                "aria-label": p.name,
              },
            },
          },
          p.id,
        ),
      );
  const close = host && (phase === "Discussion" || poll);
  const latest = phase === "Dawn" || phase === "Verdict" || finished;
  const mine = players.find((p) => p.id === t.id);
  return render("table", {
    show: {
      countdown: phase === "Intro",
      started,
      dead: t.dead,
      empty: !players.length,
      report: latest,
      locked: !!mine?.choice && !(phase === "Night" && t.role === "Mafia"),
      team: phase === "Night" && t.role === "Mafia",
      progress: !!t.required && t.progress !== undefined,
      options: choices.length,
      close,
      again: host && finished,
      results,
      news: t.log.length,
      reconnect: started && host,
    },
    slots: {
      countdown: h(Countdown, { t }),
      sweep: t.victim && t.now - t.since < 3200 && render("sweep", {}, t.since),
      name: host ? "Moderator" : mine?.name,
      code: t.code,
      count: started
        ? living.length + " alive"
        : players.length + " / 15 players",
      lobby: !started && lobby(t, act, invitation),
      round: (night(phase) ? "Night " : "Day ") + t.round,
      clock: t.until ? h(Clock, { t, key: "clock-" + t.rev }) : null,
      title: finished ? t.winner + " wins" : title[phase],
      instruction: instructions(t),
      report: t.result,
      secret: privateRole(t),
      role: t.role,
      locked:
        phase === "Night" && t.role === "Mafia" && mine?.choice
          ? "Your current tick: " +
            nameOf(t, mine.choice) +
            " · You can change it."
          : "Choice saved · " + nameOf(t, mine?.choice),
      progress: t.progress + " / " + t.required + " Mafia ticks",
      targets: choices,
      close: poll ? "End voting" : "Start voting",
      votesTitle: poll ? "Live votes" : "Final vote count",
      votes,
      log: t.log.map((text, i) => render("news", { slots: { text } }, i)),
      roster: "Players · " + players.length,
      players: roster(t, act),
      invite: invitation,
    },
    actions: {
      close: () => act("close"),
      again: () => act("again"),
    },
  });
}
