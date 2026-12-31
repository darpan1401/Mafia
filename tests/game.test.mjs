import test from "node:test";
import assert from "node:assert/strict";
import { join, make, move, tick, view } from "../src/game.ts";

const act = (g, id, type, target, n) =>
  move(g, id, { type, rev: g.rev, target, n }, g.since + 1);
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
const choose = (g, p, target) => act(g, p.id, "choose", target.id);
const advance = (g) => assert.ok(tick(g, g.until));

test("Random role counts, four-player minimum and private role views", () => {
  const tooSmall = make("100000");
  for (let i = 1; i <= 3; i++)
    join(tooSmall, String(i).padStart(32, "0"), "Player " + i);
  assert.throws(() => act(tooSmall, "host", "start"), /four players/);

  for (let n = 4; n <= 15; n++) {
    const count = Math.floor((n - 1) / 2),
      g = table(n, count);
    assert.equal(g.phase, "Night");
    assert.equal(g.until - g.since, 10000);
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
    assert.equal(
      screen(g, { id: "host" }).players.filter((x) => x.role).length,
      n,
    );
  }
});

test("Ten-second simultaneous night, private live Mafia ticks, heal and police", () => {
  const g = table(),
    [m1, m2] = role(g, "Mafia"),
    [police] = role(g, "Police"),
    [healer] = role(g, "Healer"),
    [c1, c2] = role(g, "Civilian");
  assert.throws(() => act(g, "host", "close"));
  assert.throws(() => act(g, "host", "choose", c1.id));
  assert.throws(() => choose(g, m1, m2));
  assert.throws(() => choose(g, police, police));

  choose(g, m1, c1);
  choose(g, m2, c1);
  choose(g, healer, c2);
  choose(g, police, m1);
  assert.equal(g.phase, "Night");
  assert.equal(g.until - g.since, 10000);
  assert.match(screen(g, police).intel, /is Mafia/);
  assert.equal(screen(g, healer).players.find((p) => p.id === c2.id).votes, 0);

  const team = screen(g, m1),
    host = screen(g, { id: "host" }),
    civilian = screen(g, c1);
  assert.equal(team.players.find((p) => p.id === m2.id).choice, c1.id);
  assert.equal(team.players.find((p) => p.id === c1.id).votes, 2);
  assert.equal(host.players.find((p) => p.id === m1.id).choice, c1.id);
  assert.equal(civilian.players.find((p) => p.id === m2.id).choice, undefined);
  assert.equal(civilian.players.find((p) => p.id === c2.id).votes, 0);

  advance(g);
  assert.equal(g.phase, "Dawn");
  assert.equal(g.victim, c1.id);
  assert.match(g.result, new RegExp(c1.name + " was killed"));
  advance(g);
  assert.equal(g.phase, "Discussion");
  assert.equal(g.until - g.since, 15000);
  act(g, "host", "close");
  assert.equal(g.phase, "Voting");
});

test("Night kill and day vote eliminate players and reveal the voted role", () => {
  const g = table(5, 1),
    [mafia] = role(g, "Mafia"),
    [civilian] = role(g, "Civilian"),
    [healer] = role(g, "Healer"),
    [police] = role(g, "Police");
  choose(g, mafia, civilian);
  choose(g, healer, healer);
  choose(g, police, mafia);
  advance(g);
  assert.equal(g.phase, "Dawn");
  assert.equal(g.victim, civilian.id);
  assert.equal(civilian.live, false);
  assert.equal(screen(g, civilian).dead, true);
  assert.equal(
    screen(g, civilian).players.find((p) => p.id === mafia.id).target,
    false,
  );
  advance(g);
  assert.equal(g.phase, "Discussion");
  act(g, "host", "close");
  assert.equal(g.phase, "Voting");
  assert.throws(() => choose(g, civilian, mafia));

  for (const voter of g.players.filter((p) => p.live))
    choose(g, voter, voter === mafia ? healer : mafia);
  assert.equal(g.phase, "Verdict");
  assert.equal(g.victim, mafia.id);
  assert.match(g.result, /Role: Mafia/);
  assert.equal(screen(g, mafia).dead, true);
  advance(g);
  assert.equal(g.phase, "Final");
  assert.equal(g.winner, "Town");
  act(g, "host", "again");
  assert.equal(g.phase, "Lobby");
  assert.ok(g.players.every((p) => p.live && !p.role));
});

test("Mafia target ties spare everyone and expired night advances on time", () => {
  const g = table(6, 2),
    [m1, m2] = role(g, "Mafia"),
    [c1, c2] = role(g, "Civilian"),
    [healer] = role(g, "Healer"),
    [police] = role(g, "Police");
  choose(g, m1, c1);
  choose(g, m2, c2);
  choose(g, healer, healer);
  choose(g, police, m1);
  assert.equal(tick(g, g.until - 1), false);
  advance(g);
  assert.equal(g.phase, "Dawn");
  assert.equal(g.victim, undefined);
  assert.match(g.result, /Everyone survived/);
});

test("Mafia win only after every non-Mafia role is eliminated", () => {
  const g = table(4, 1),
    [mafia] = role(g, "Mafia");
  assert.equal(g.winner, undefined);
  for (const p of g.players.filter((p) => p !== mafia)) p.live = false;
  g.phase = "Night";
  g.until = 1;
  g.since = 0;
  tick(g, 1);
  assert.equal(g.winner, "Mafia");
});
