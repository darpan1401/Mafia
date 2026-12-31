import type { ReactNode } from "react";
import { maxBad, type Table } from "../game";
import { get } from "../network";
import { render, type Act } from "../ui";
export function lobby(t: Table, act: Act, invite: ReactNode) {
  const host = t.id === "host",
    n = t.players.length,
    count = t.count;
  return render("lobby", {
    show: { host, guest: !host },
    slots: {
      name: get("name"),
      invite,
      roles:
        count +
        " traitor" +
        (count === 1 ? "" : "s") +
        " · " +
        Math.max(0, n - count) +
        " civilians",
      start: n < 4 ? "Need " + (4 - n) + " more players" : "Shuffle & deal",
    },
    props: {
      less: { disabled: count <= 1 },
      more: { disabled: count >= maxBad(n) },
      start: { disabled: n < 4 },
    },
    actions: {
      less: () => act("count", { n: count - 1 }),
      more: () => act("count", { n: count + 1 }),
      start: () => act("start"),
    },
  });
}
