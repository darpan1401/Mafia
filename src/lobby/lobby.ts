import type { ReactNode, ChangeEvent } from "react";
import { timers, maxBad, type Table } from "../game";
import { get } from "../network";
import { render, type Act } from "../ui";
export function lobby(t: Table, act: Act, invite: ReactNode) {
  const { host, count } = t,
    n = t.players.length;
  const control = (type: "discussion" | "voting") => ({
    disabled: !host,
    value: t[type],
    onChange: (e: ChangeEvent<HTMLSelectElement>) =>
      act(type, { n: Number(e.currentTarget.value) }),
  });
  const options = timers.map((n) =>
    render(
      "duration",
      {
        props: { duration: { value: n } },
        slots: { time: n % 60 ? n + " sec" : n / 60 + " min" },
      },
      n,
    ),
  );
  return render("lobby", {
    show: { host, guest: !host },
    slots: {
      name: get("name"),
      invite,
      mafia: count,
      civilian:
        Math.max(0, n - count - 2) +
        (n - count - 2 === 1 ? " Civilian" : " Civilians"),
      discussion: options,
      voting: options,
      start: n < 4 ? "Need " + (4 - n) + " more players" : "Start game",
    },
    props: {
      less: { disabled: count <= 1 },
      more: { disabled: count >= maxBad(n) },
      discussion: control("discussion"),
      voting: control("voting"),
      start: { disabled: n < 4 },
    },
    actions: {
      less: () => act("count", { n: count - 1 }),
      more: () => act("count", { n: count + 1 }),
      start: () => act("start"),
    },
  });
}
