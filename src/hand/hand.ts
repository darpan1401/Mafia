import { useState, type ChangeEvent } from "react";
import { cards, type Table } from "../game";
import { render, icon, type Act } from "../ui";
export function Hand({
  player,
  table,
  act,
  choose = false,
}: {
  player: Table["players"][number];
  table: Table;
  act: Act;
  choose?: boolean;
}) {
  const [sel, pick] = useState<number>(),
    [target, aim] = useState("");
  const hand = player.hand ?? [],
    selected = sel === undefined ? undefined : hand[sel];
  const torch = choose && selected === "torch";
  const items = hand.map((k, i) => {
    const [name, , value] = cards[k];
    return render(
      "card",
      {
        slots: {
          name,
          icon: icon(k),
          type: value ? "COIN" : "ACT",
          value: value ? "+" + value : "✦",
        },
        props: {
          card: { className: "card " + k + (i === sel ? " selected" : "") },
        },
        actions: { pick: () => pick(i) },
      },
      i,
    );
  });
  const options =
    torch &&
    table.players
      .filter((p) => p.live && p !== player)
      .map((p) =>
        render(
          "target",
          { props: { target: { value: p.id } }, slots: { name: p.name } },
          p.id,
        ),
      );
  return render("hand", {
    show: {
      selected,
      torch,
      choose: choose && selected,
      hint: !selected,
      note: player.note,
    },
    slots: {
      name: player.name,
      count: hand.length === 4 ? "Pick 1 of 4" : "3 cards",
      cards: items,
      title: selected && cards[selected][0],
      description: selected && cards[selected][1],
      options,
      hint: choose
        ? "Choose one to play or discard."
        : "Tap a card to inspect it.",
      note: player.note,
    },
    props: {
      target: {
        value: target,
        onChange: (e: ChangeEvent<HTMLSelectElement>) =>
          aim(e.currentTarget.value),
      },
      play: { disabled: torch && !target },
    },
    actions: {
      discard: () => act("discard", { i: sel }),
      play: () => act("play", { i: sel, target }),
    },
  });
}
