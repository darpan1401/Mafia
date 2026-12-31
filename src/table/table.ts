import {
  createElement as h,
  useState,
  useEffect,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { night, type Table, type Phase, type Role } from "../game";
import { render, type Act, type Run } from "../ui";
import { invite } from "../pairing/pairing";
import { lobby } from "../lobby/lobby";
import type { Network } from "../network";

const guide: Record<Role, string> = {
  Mafia: "Choose a victim with your team. Reach parity with the town to win.",
  Healer: "Protect one person each night. You may protect yourself.",
  Police:
    "Investigate one other player each night to learn whether they are Mafia.",
  Civilian: "Listen for contradictions and vote out the Mafia.",
};
const title: Record<Phase, string> = {
  Lobby: "Lobby",
  Briefing: "Secret identities",
  Nightfall: "Night falls",
  Mafia: "Mafia, wake up",
  Healer: "Healer, wake up",
  Police: "Police, wake up",
  Dawn: "Daybreak",
  Discussion: "Discussion",
  Voting: "Town vote",
  Verdict: "The verdict",
  Final: "Game over",
};
function instructions(t: Table) {
  if (
    t.dead &&
    ["Mafia", "Healer", "Police", "Voting", "Discussion"].includes(t.phase)
  )
    return "Spectating · Wait for the remaining players.";
  const waiting = "Keep your eyes closed. Wait for the host to call your role.";
  switch (t.phase) {
    case "Briefing":
      return t.host
        ? "Let everyone check their role in private. Night begins when all are ready or time runs out."
        : "Open your role privately, hide it and tap Ready.";
    case "Nightfall":
      return "Everyone, close your eyes. Wait for your turn.";
    case "Mafia":
      return t.host
        ? "Ask the Mafia to open their eyes and agree on one target."
        : t.active
          ? "Choose one victim. The most votes decide the attack. A tie spares everyone."
          : waiting;
    case "Healer":
      return t.host
        ? "Ask the Mafia to close their eyes. Call the Healer."
        : t.active
          ? "Who will you protect tonight? You can choose yourself."
          : waiting;
    case "Police":
      return t.host
        ? "Only the Police should open their eyes now."
        : t.active
          ? "Choose someone to investigate. Check your role for the result at dawn."
          : waiting;
    case "Dawn":
      return "Everyone, open your eyes.";
    case "Discussion":
      return "Share your suspicions. Who is hiding something?";
    case "Voting":
      return t.host
        ? "The poll closes automatically when all living players vote."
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
const nameOf = (t: Table, id?: string) =>
  t.players.find((p) => p.id === id)?.name;
function Chat({ t, act }: { t: Table; act: Act }) {
  const [text, setText] = useState("");
  const send = () => {
    if (text.trim()) {
      act("chat", { text: text.trim() });
      setText("");
    }
  };
  const plan = t.players
    .filter((p) => p.choice)
    .map((p) => p.name + " → " + nameOf(t, p.choice))
    .join(" · ");
  return render("chat", {
    slots: {
      plan,
      messages: t.chat
        ?.slice()
        .reverse()
        .map((m, i) =>
          render("news", { slots: { text: m.name + " · " + m.text } }, i),
        ),
    },
    show: { plan, write: t.canChat, messages: t.chat?.length },
    props: {
      input: {
        value: text,
        onChange: (e: ChangeEvent<HTMLInputElement>) =>
          setText(e.currentTarget.value),
        onKeyDown: (e: KeyboardEvent) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) send();
        },
      },
      send: { disabled: !text.trim() },
    },
    actions: { send },
  });
}
function roster(t: Table, act: Act) {
  const remove = t.host && t.phase === "Lobby";
  return t.players.map((p) => {
    const status = [
      !p.live && "Out",
      (t.host || t.phase === "Final" || !p.live) && p.role,
      !p.online && "Offline",
    ]
      .filter(Boolean)
      .join(" · ");
    const action =
      t.host && p.choice
        ? t.phase === "Briefing"
          ? "Ready"
          : "Selected " + nameOf(t, p.choice)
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
    brief = phase === "Briefing",
    poll = phase === "Voting",
    finished = phase === "Final";
  const invitation = host && invite(t.code, net, run, cloud);
  const candidates = players.filter((p) => p.target),
    living = players.filter((p) => p.live);
  const verb =
    phase === "Mafia"
      ? "Attack"
      : phase === "Healer"
        ? "Protect"
        : phase === "Police"
          ? "Investigate"
          : "Vote out";
  const choices = candidates.map((p) =>
    render(
      "target",
      {
        slots: { name: p.name },
        actions: {
          select: () =>
            confirm(verb + " " + p.name + "?") &&
            act("choose", { target: p.id }),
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
      started,
      dead: t.dead,
      empty: !players.length,
      report: latest,
      ready: brief && t.active && !t.locked,
      locked: t.locked,
      progress: !!t.required && t.progress !== undefined,
      options: choices.length,
      close,
      again: host && finished,
      results,
      news: t.log.length,
      reconnect: started && host,
    },
    slots: {
      sweep: t.victim && t.now - t.since < 3200 && render("sweep", {}, t.since),
      name: host ? "Moderator" : mine?.name,
      code: t.code,
      count: started
        ? living.length + " alive"
        : players.length + " / 15 players",
      lobby: !started && lobby(t, act, invitation),
      round: brief
        ? "Role assignment"
        : (night(phase) ? "Night " : "Day ") + t.round,
      clock: t.until ? h(Clock, { t, key: "clock-" + t.rev }) : null,
      title: finished ? t.winner + " wins" : title[phase],
      instruction: instructions(t),
      report: t.result,
      secret: privateRole(t),
      role: t.role,
      locked: brief
        ? "Ready. Close your eyes."
        : "Locked · " + nameOf(t, mine?.choice),
      progress:
        t.progress +
        " / " +
        t.required +
        (brief ? " ready" : " choices locked"),
      chat: t.chat && (t.canChat || host) ? h(Chat, { t, act }) : null,
      targets: choices,
      close: poll ? "Close voting now" : "End discussion",
      votesTitle: poll ? "Live votes" : "Final vote count",
      votes,
      log: t.log.map((text, i) => render("news", { slots: { text } }, i)),
      roster: "Players · " + players.length,
      players: roster(t, act),
      invite: invitation,
    },
    actions: {
      ready: () => act("ready"),
      close: () => act("close"),
      again: () => act("again"),
    },
  });
}
