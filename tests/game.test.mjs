import test from "node:test";
import assert from "node:assert/strict";
import { join, make, move, tick, view } from "../src/game.ts";
const act = (g, id, type, target, n, text) =>
  move(g, id, { type, rev: g.rev, target, n, text }, g.since + 1);
const screen = (g, p) => view(g, p.id, new Set(), g.since);
function table(n = 6, count = 2) {
  const g = make("234567");
  for (let i = 1; i <= n; i++)
    join(g, String(i).padStart(32, "0"), "Player " + i);
  act(g, "host", "count", undefined, count);
  act(g, "host", "discussion", undefined, 15);
  act(g, "host", "voting", undefined, 30);
  act(g, "host", "start");
  return g;
}
const role = (g, name) => g.players.filter((p) => p.role === name);
const choose = (g, p, t) => act(g, p.id, "choose", t.id);
const advance = (g) => assert.ok(tick(g, g.until));
function begin(g) {
  for (const p of g.players) act(g, p.id, "ready");
  assert.equal(g.phase, "Nightfall");
  assert.equal(g.until - g.since, 5000);
  advance(g);
}
test("Role counts and private views for every supported room size", () => {
  for (let n = 4; n <= 15; n++) {
    const count = Math.floor((n - 1) / 2),
      g = table(n, count);
    assert.equal(role(g, "Mafia").length, count);
    assert.equal(role(g, "Civilian").length, n - count - 2);
    assert.equal(role(g, "Healer").length, 1);
    assert.equal(role(g, "Police").length, 1);
    for (const p of g.players) {
      assert.equal(join(g, p.key, p.name), p.id);
      const v = screen(g, p);
      assert.equal(
        v.players.filter((x) => x.role).length,
        p.role === "Mafia" ? count : 1,
      );
      assert.ok(!JSON.stringify(v).includes(p.key));
    }
    assert.throws(() => join(g, "a".repeat(32), "New player"));
    assert.equal(
      screen(g, { id: "host" }).players.filter((x) => x.role).length,
      n,
    );
  }
});
test("Host cannot act, private Mafia channel, heal, investigation, daytime timers", () => {
  const g = table();
  begin(g);
  const [m, b] = role(g, "Mafia"),
    [police] = role(g, "Police"),
    [healer] = role(g, "Healer"),
    [town] = role(g, "Civilian");
  assert.throws(() => act(g, "host", "close"));
  assert.throws(() => act(g, "host", "choose", town.id));
  assert.throws(() => choose(g, healer, m));
  assert.throws(() => choose(g, m, b));
  act(g, m.id, "chat", undefined, undefined, "target");
  assert.equal(screen(g, b).chat[0].text, "target");
  assert.equal(screen(g, town).chat, undefined);
  choose(g, m, town);
  assert.throws(() => choose(g, m, town));
  choose(g, b, town);
  assert.equal(g.phase, "Healer");
  choose(g, healer, town);
  assert.equal(g.phase, "Police");
  choose(g, police, b);
  assert.match(screen(g, police).intel, /is Mafia/);
  assert.ok(!JSON.stringify(screen(g, healer)).includes("is Mafia"));
  assert.equal(g.phase, "Dawn");
  assert.ok(!g.victim);
  advance(g);
  assert.equal(g.until - g.since, 15000);
  assert.ok(!tick(g, g.until - 1));
  advance(g);
  assert.equal(g.phase, "Voting");
  assert.equal(g.until - g.since, 30000);
  choose(g, town, m);
  assert.equal(screen(g, b).players.find((x) => x.id === m.id).votes, 1);
  assert.equal(
    screen(g, b).players.find((x) => x.id === town.id).choice,
    undefined,
  );
  act(g, "host", "close");
  assert.equal(g.phase, "Verdict");
  assert.equal(g.victim, m.id);
  assert.match(g.result, /Role: Mafia/);
  assert.equal(screen(g, m).dead, true);
  advance(g);
  advance(g);
  assert.throws(() => choose(g, m, healer));
});
test("Night victim waits for police, all living votes end poll and reveal Mafia", () => {
  const g = table(5, 1);
  begin(g);
  const [m] = role(g, "Mafia"),
    [c] = role(g, "Civilian"),
    [h] = role(g, "Healer"),
    [p] = role(g, "Police");
  choose(g, m, c);
  choose(g, h, h);
  assert.equal(c.live, true);
  choose(g, p, h);
  assert.equal(g.victim, c.id);
  assert.equal(c.live, false);
  assert.equal(screen(g, p).players.find((x) => x.id === c.id).role, undefined);
  advance(g);
  act(g, "host", "close");
  assert.throws(() => choose(g, c, m));
  assert.throws(() => choose(g, m, m));
  for (const x of g.players.filter((x) => x.live))
    choose(g, x, x === m ? p : m);
  assert.equal(g.phase, "Verdict");
  assert.equal(g.winner, "Town");
  advance(g);
  assert.equal(g.phase, "Final");
  act(g, "host", "again");
  assert.ok(g.players.every((p) => p.live && !p.role));
});
test("Ties spare players, expired turns advance, eliminated specials skipped", () => {
  const g = table();
  begin(g);
  const [a, b] = role(g, "Mafia"),
    [c, d] = role(g, "Civilian"),
    [h] = role(g, "Healer");
  choose(g, a, c);
  choose(g, b, d);
  advance(g);
  advance(g);
  assert.equal(g.victim, undefined);
  advance(g);
  advance(g);
  choose(g, c, a);
  choose(g, d, b);
  advance(g);
  assert.equal(g.victim, undefined);
  advance(g);
  advance(g);
  choose(g, a, h);
  choose(g, b, h);
  advance(g);
  advance(g);
  assert.equal(h.live, false);
  advance(g);
  advance(g);
  advance(g);
  advance(g);
  advance(g);
  choose(g, a, c);
  choose(g, b, c);
  assert.equal(g.phase, "Police");
  advance(g);
  assert.equal(g.winner, "Mafia");
});
