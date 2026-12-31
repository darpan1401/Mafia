import test from "node:test";
import assert from "node:assert/strict";
import { make, join, view, move, voters, cards } from "../src/game.ts";
const act = (g, type, extra = {}, id = "host") =>
  move(g, id, { rev: g.rev, type, ...extra });
function game(n = 15) {
  const g = make("123456");
  for (let i = 1; i <= n; i++)
    join(g, String(i).padStart(32, "0"), "Guest " + i);
  act(g, "count", { n: Math.floor(n / 5) || 1 });
  act(g, "start");
  return g;
}
test("15 players, host visibility, rejoin and role privacy", () => {
  const g = game();
  const host = view(g, "host", new Set());
  assert.equal(host.players.filter((p) => p.bad).length, 3);
  assert.ok(host.players.every((p) => p.hand.length === 3));
  const p = g.players.find((x) => !x.bad);
  assert.equal(join(g, p.key, "Different"), p.id);
  const me = JSON.parse(JSON.stringify(view(g, p.id, new Set())));
  for (const x of me.players) {
    assert.equal(x.key, undefined);
    if (x.id !== p.id) {
      assert.equal(x.bad, undefined);
      assert.equal(x.hand, undefined);
    }
  }
  assert.throws(() => act(g, "reset", {}, p.id));
  assert.throws(() => act(g, "draw", {}, g.order[1]));
  assert.throws(() => join(g, "a".repeat(32), "extra"));
  act(g, "reset");
  assert.throws(() => join(g, "a".repeat(32), "extra"));
  assert.ok(g.players.every((x) => !x.hand.length && x.bad === undefined));
});
test("public event, draw, play and discard", () => {
  const g = game(),
    id = g.order[0],
    p = g.players.find((x) => x.id === id);
  g.pile.push("ruby", "rain");
  act(g, "draw", {}, id);
  assert.equal(view(g, g.order[1], new Set()).event, "rain");
  act(g, "continue", {}, id);
  assert.equal(p.hand.length, 4);
  act(g, "play", { i: 3 }, id);
  assert.equal(g.bank, 4);
  assert.equal(p.hand.length, 3);
  g.pile.push("gold");
  act(g, "draw");
  act(g, "discard", { i: 3 });
  assert.equal(g.bank, 4);
});
test("night, ward and voting", () => {
  const g = game(5),
    bad = g.players.find((p) => p.bad),
    good = g.players.find((p) => !p.bad);
  g.phase = "Council";
  g.order = [];
  good.ward = true;
  act(g, "close");
  assert.equal(g.phase, "Night");
  assert.throws(() => act(g, "vote", { target: bad.id }, good.id));
  act(g, "vote", { target: good.id }, bad.id);
  assert.ok(good.live);
  assert.equal(g.round, 2);
  g.phase = "Council";
  g.order = [];
  for (const x of voters(g))
    act(g, "vote", { target: x.bad ? good.id : bad.id }, x.id);
  assert.equal(g.winner, "Civilians");
});
test("vault and traitor victories", () => {
  const g = game(4);
  g.bank = g.goal - 1;
  g.pile.push("silver");
  act(g, "draw");
  act(g, "play", { i: 3 });
  assert.equal(g.winner, "Civilians");
  const t = game(4);
  t.phase = "Council";
  t.order = [];
  const [a, b] = t.players.filter((x) => !x.bad);
  for (const p of voters(t))
    act(t, "vote", { target: p === a ? b.id : a.id }, p.id);
  act(t, "vote", { target: b.id }, voters(t)[0].id);
  assert.equal(t.winner, "Traitors");
});
test("multiple complete tables for every supported size", () => {
  for (let n = 4; n <= 15; n++)
    for (let r = 0; r < 10; r++) {
      const g = game(n);
      for (let step = 0; step < 1000 && g.phase !== "Final"; step++) {
        for (const p of g.players)
          assert.equal(
            p.hand.length,
            p.live ? (p.id === g.order[0] && g.phase === "Choose" ? 4 : 3) : 0,
          );
        if (g.phase === "Draw") act(g, "draw");
        else if (g.phase === "Event") act(g, "continue");
        else if (g.phase === "Choose") {
          const p = g.players.find((x) => x.id === g.order[0]);
          assert.ok(cards[p.hand[3]]);
          act(g, "play", {
            i: 3,
            target: g.players.find((x) => x.live && x !== p).id,
          });
        } else {
          const target = g.players.find((p) => p.live && !p.bad);
          for (const p of voters(g))
            act(
              g,
              "vote",
              {
                target:
                  p === target
                    ? g.players.find((x) => x.live && x !== p).id
                    : target.id,
              },
              p.id,
            );
        }
      }
      assert.equal(g.phase, "Final");
    }
});
