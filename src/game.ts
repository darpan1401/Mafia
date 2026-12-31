export type Role = "Civilian" | "Mafia" | "Healer" | "Police";
export type Phase =
  | "Lobby"
  | "Briefing"
  | "Nightfall"
  | "Mafia"
  | "Healer"
  | "Police"
  | "Dawn"
  | "Discussion"
  | "Voting"
  | "Verdict"
  | "Final";
type Player = {
  id: string;
  key: string;
  name: string;
  live: boolean;
  role?: Role;
  intel?: string;
};
type Message = { name: string; text: string };
export interface Game {
  code: string;
  hostName?: string;
  inviteId?: string;
  players: Player[];
  phase: Phase;
  round: number;
  rev: number;
  count: number;
  discussion: number;
  voting: number;
  until: number;
  since: number;
  choices: Record<string, string>;
  chat: Message[];
  attack?: string;
  save?: string;
  log: string[];
  result: string;
  victim?: string;
  winner?: string;
  lastTally: Record<string, number>;
}
export interface Action {
  type:
    | "count"
    | "discussion"
    | "voting"
    | "start"
    | "ready"
    | "choose"
    | "chat"
    | "close"
    | "again"
    | "remove";
  rev: number;
  target?: string;
  n?: number;
  text?: string;
}
export const timers = [15, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600];
export const maxBad = (n: number) => Math.max(1, Math.floor((n - 1) / 2));
export const make = (code: string): Game => ({
  code,
  players: [],
  phase: "Lobby",
  round: 0,
  rev: 0,
  count: 1,
  discussion: 120,
  voting: 60,
  until: 0,
  since: 0,
  choices: {},
  chat: [],
  log: [],
  result: "",
  lastTally: {},
});
function requireMove(
  ok: unknown,
  msg = "That action is unavailable.",
): asserts ok {
  if (!ok) throw Error(msg);
}
export function join(g: Game, key: string, name: string) {
  requireMove(typeof key === "string" && /^[0-9a-f]{32}$/.test(key));
  const old = g.players.find((x) => x.key === key);
  if (old) return old.id;
  requireMove(
    g.phase === "Lobby",
    "Game in progress. Rejoin in your original browser.",
  );
  requireMove(g.players.length < 15, "This room is full.");
  requireMove(
    typeof name === "string" && name.trim() && name.length <= 18,
    "Enter a name up to 18 characters.",
  );
  requireMove(
    !g.players.some((x) => x.name.toLowerCase() === name.trim().toLowerCase()),
    "That name is already taken.",
  );
  const id = crypto.randomUUID();
  g.players.push({ id, key, name: name.trim(), live: true });
  return id;
}
function randomIndex(n: number) {
  const limit = 2 ** 32 - (2 ** 32 % n);
  let value;
  do value = crypto.getRandomValues(new Uint32Array(1))[0];
  while (value >= limit);
  return value % n;
}
function assign(g: Game) {
  const roles: Role[] = Array(g.players.length).fill("Civilian");
  roles.fill("Mafia", 0, g.count);
  roles[g.count] = "Healer";
  roles[g.count + 1] = "Police";
  for (const p of g.players)
    p.role = roles.splice(randomIndex(roles.length), 1)[0];
}
export const night = (phase: Phase) =>
  ["Nightfall", "Mafia", "Healer", "Police"].includes(phase);
const alive = (g: Game) => g.players.filter((p) => p.live);
function actors(g: Game) {
  return alive(g).filter(
    (p) => g.phase === "Voting" || g.phase === "Briefing" || p.role === g.phase,
  );
}
function validTarget(g: Game, p: Player, t: Player) {
  if (!t.live) return false;
  if (g.phase === "Healer") return true;
  if (g.phase === "Mafia") return t.role !== "Mafia";
  return (g.phase === "Police" || g.phase === "Voting") && t.id !== p.id;
}
function tally(g: Game) {
  const totals: Record<string, number> = {};
  for (const id of Object.values(g.choices)) totals[id] = (totals[id] ?? 0) + 1;
  return totals;
}
function leader(g: Game) {
  const votes = Object.entries(tally(g)).sort((a, b) => b[1] - a[1]);
  return votes.length && votes[0][1] !== votes[1]?.[1]
    ? votes[0][0]
    : undefined;
}
function enter(g: Game, phase: Phase, seconds: number, now: number) {
  g.phase = phase;
  g.since = now;
  g.until = seconds ? now + seconds * 1000 : 0;
  g.rev++;
  g.choices = {};
  g.victim = undefined;
}
function nextNight(g: Game, now: number) {
  g.round++;
  g.attack = undefined;
  g.save = undefined;
  g.chat = [];
  enter(g, "Nightfall", 5, now);
}
function resolve(g: Game, day: boolean, now: number) {
  const id = day ? leader(g) : g.attack !== g.save ? g.attack : undefined;
  const victim = g.players.find((p) => p.id === id);
  if (day) g.lastTally = tally(g);
  enter(g, day ? "Verdict" : "Dawn", 8, now);
  if (victim) {
    victim.live = false;
    g.victim = victim.id;
    g.result = day
      ? victim.name + " was voted out. Role: " + victim.role + "."
      : victim.name + " was killed during the night.";
  } else
    g.result = day
      ? "No clear vote. Nobody was eliminated."
      : "Everyone survived the night.";
  g.log.unshift((day ? "Day " : "Night ") + g.round + " · " + g.result);
  g.log = g.log.slice(0, 12);
  const living = alive(g),
    mafia = living.filter((p) => p.role === "Mafia").length;
  if (!mafia) g.winner = "Town";
  else if (mafia * 2 >= living.length) g.winner = "Mafia";
}
function investigateOrResolve(g: Game, now: number) {
  if (alive(g).some((p) => p.role === "Police")) enter(g, "Police", 30, now);
  else resolve(g, false, now);
}
function advance(g: Game, now: number) {
  switch (g.phase) {
    case "Briefing":
      nextNight(g, now);
      break;
    case "Nightfall":
      enter(g, "Mafia", 60, now);
      break;
    case "Mafia":
      g.attack = leader(g);
      if (alive(g).some((p) => p.role === "Healer"))
        enter(g, "Healer", 30, now);
      else investigateOrResolve(g, now);
      break;
    case "Healer":
      g.save = leader(g);
      investigateOrResolve(g, now);
      break;
    case "Police":
      resolve(g, false, now);
      break;
    case "Dawn":
    case "Verdict":
      if (g.winner) enter(g, "Final", 0, now);
      else if (g.phase === "Dawn") enter(g, "Discussion", g.discussion, now);
      else nextNight(g, now);
      break;
    case "Discussion":
      enter(g, "Voting", g.voting, now);
      break;
    case "Voting":
      resolve(g, true, now);
      break;
  }
}
export function tick(g: Game, now = Date.now()) {
  if (!g.until || now < g.until) return false;
  // Resume with a full turn after background suspension instead of skipping players.
  advance(g, now);
  return true;
}
export function move(g: Game, id: string, a: Action, now = Date.now()) {
  requireMove(
    a.rev === g.rev && (!g.until || now < g.until),
    "The phase has changed.",
  );
  const host = id === "host",
    p = g.players.find((x) => x.id === id);
  if (host) {
    if (g.phase === "Lobby") {
      if (a.type === "start") {
        requireMove(
          g.players.length >= 4,
          "At least four players are required.",
        );
        assign(g);
        enter(g, "Briefing", 25, now);
      } else if (a.type === "count") {
        requireMove(
          a.n !== undefined &&
            Number.isInteger(a.n) &&
            a.n >= 1 &&
            a.n <= maxBad(g.players.length),
        );
        g.count = a.n;
      } else if (a.type === "discussion" || a.type === "voting") {
        requireMove(a.n !== undefined && timers.includes(a.n));
        g[a.type] = a.n;
      } else {
        requireMove(
          a.type === "remove" && g.players.some((x) => x.id === a.target),
        );
        g.players = g.players.filter((x) => x.id !== a.target);
        g.count = Math.min(g.count, maxBad(g.players.length));
      }
    } else if (g.phase === "Final" && a.type === "again") {
      const seats = g.players.map(({ id, key, name }) => ({
        id,
        key,
        name,
        live: true,
      }));
      Object.assign(g, make(g.code), {
        players: seats,
        count: g.count,
        discussion: g.discussion,
        voting: g.voting,
        rev: g.rev + 1,
        winner: undefined,
        attack: undefined,
        save: undefined,
      });
    } else {
      requireMove(
        a.type === "close" &&
          (g.phase === "Discussion" || g.phase === "Voting"),
      );
      advance(g, now);
    }
    return;
  }
  requireMove(p?.live && actors(g).includes(p));
  if (a.type === "chat") {
    requireMove(
      g.phase === "Mafia" &&
        typeof a.text === "string" &&
        a.text.trim() &&
        a.text.length <= 160,
    );
    g.chat.push({ name: p.name, text: a.text.trim() });
    g.chat = g.chat.slice(-24);
    return;
  }
  requireMove(!g.choices[p.id], "Your choice is locked.");
  if (g.phase === "Briefing") {
    requireMove(a.type === "ready");
    g.choices[p.id] = p.id;
  } else {
    const target = g.players.find((x) => x.id === a.target);
    requireMove(a.type === "choose" && target && validTarget(g, p, target));
    g.choices[p.id] = target.id;
    if (g.phase === "Police")
      p.intel =
        "Night " +
        g.round +
        " · " +
        target.name +
        " is " +
        (target.role === "Mafia" ? "Mafia." : "not Mafia.");
  }
  if (actors(g).every((x) => g.choices[x.id])) advance(g, now);
}
export function view(
  g: Game,
  id: string,
  online: { has: (id: string) => boolean },
  now = Date.now(),
) {
  const host = id === "host",
    me = g.players.find((x) => x.id === id);
  requireMove(host || me, "Seat removed.");
  const {
    phase,
    code,
    round,
    discussion,
    voting,
    count,
    rev,
    until,
    since,
    log,
    result,
    victim,
  } = g;
  const active = !!me && actors(g).includes(me),
    mafia = me?.live && me.role === "Mafia";
  const showTeam = phase === "Mafia" && (host || mafia);
  const totals =
    phase === "Voting" || showTeam
      ? tally(g)
      : phase === "Verdict"
        ? g.lastTally
        : {};
  const publicRole = phase === "Final";
  return {
    id,
    host,
    phase,
    code,
    round,
    discussion,
    voting,
    count,
    rev,
    until,
    since,
    now,
    log,
    result,
    victim,
    winner: publicRole ? g.winner : undefined,
    role: me?.role,
    intel: me?.live ? me.intel : undefined,
    dead: !!me && !me.live,
    active,
    locked: !!g.choices[id],
    chat: showTeam ? g.chat : undefined,
    canChat: !!mafia && phase === "Mafia" && actors(g).length > 1,
    progress:
      host || active || phase === "Voting" || phase === "Briefing"
        ? Object.keys(g.choices).length
        : undefined,
    required:
      host || active || phase === "Voting" || phase === "Briefing"
        ? actors(g).length
        : undefined,
    players: g.players.map((p) => ({
      id: p.id,
      name: p.name,
      live: p.live,
      online: online.has(p.id),
      role:
        host ||
        me === p ||
        publicRole ||
        (mafia && p.role === "Mafia") ||
        (!p.live && p.id === victim && phase === "Verdict")
          ? p.role
          : undefined,
      target: !!me && active && !g.choices[id] && validTarget(g, me, p),
      votes: totals[p.id] ?? 0,
      choice: host || showTeam || me === p ? g.choices[p.id] : undefined,
      intel: host ? p.intel : undefined,
    })),
  };
}
export type Table = ReturnType<typeof view>;
