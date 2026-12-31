export const cards = {
  silver: ["Silver", "Bank 1 coin for the fort.", 1],
  gold: ["Gold", "Bank 2 coins for the fort.", 2],
  ruby: ["Ruby", "Bank 3 coins for the fort.", 3],
  ward: ["Ward", "Block one night attack on yourself this round."],
  torch: ["Torch", "Privately see a random card in another hand."],
  echo: ["Echo", "Your council vote counts twice this round."],
  mist: ["Mist", "Remove 1 coin from the vault."],
  key: ["Key", "Bank 2 coins if the vault already holds 3. Otherwise bank 1."],
} as const;
export const events = {
  caravan: ["Moon caravan", "The vault gains 2 coins."],
  eclipse: ["Eclipse", "The vault loses 2 coins."],
  dawn: ["Early dawn", "Night is skipped this round."],
  rain: [
    "Silver rain",
    "Currency earns 1 extra coin for the rest of this round.",
  ],
  storm: ["Sandstorm", "All active wards break."],
  bell: ["The bell", "Everyone names one suspect aloud before play resumes."],
} as const;
type Card = keyof typeof cards;
type Special = keyof typeof events;
type Phase =
  "Lobby" | "Draw" | "Choose" | "Event" | "Council" | "Night" | "Final";
interface Player {
  name: string;
  key: string;
  id: string;
  live: boolean;
  hand: Card[];
  bad?: boolean;
  ward?: boolean;
  echo?: boolean;
  note?: string;
}
export interface Game {
  code: string;
  hostName?: string;
  inviteId?: string;
  players: Player[];
  phase: Phase;
  count: number;
  round: number;
  log: string[];
  rev: number;
  votes: Record<string, string>;
  bank: number;
  goal: number;
  pile: (Card | Special)[];
  bin: (Card | Special)[];
  order: string[];
  skip?: boolean;
  bonus?: boolean;
  event?: Special | null;
  winner?: string;
}
export interface Action {
  type:
    | "reset"
    | "start"
    | "count"
    | "remove"
    | "close"
    | "vote"
    | "draw"
    | "continue"
    | "play"
    | "discard";
  rev: number;
  target?: string;
  n?: number;
  i?: number;
}
export type Table = ReturnType<typeof view>;
export function shuffle<T>(a: T[]) {
  for (let j = a.length - 1; j > 0; j--) {
    const k = Math.floor(Math.random() * (j + 1));
    [a[j], a[k]] = [a[k], a[j]];
  }
  return a;
}
export const make = (code: string): Game => ({
  goal: 0,
  pile: [],
  bin: [],
  order: [],
  code,
  players: [],
  phase: "Lobby",
  count: 1,
  round: 0,
  log: [],
  rev: 0,
  votes: {},
  bank: 0,
});
const alive = (g: Game) => g.players.filter((p) => p.live);
const traitors = (g: Game) => alive(g).filter((p) => p.bad);
export const voters = (g: Game) =>
  g.phase === "Night" ? traitors(g) : g.phase === "Council" ? alive(g) : [];
export const maxBad = (n: number) => Math.max(1, Math.floor((n - 1) / 2));
function check(ok: unknown, msg = "Move unavailable"): asserts ok {
  if (!ok) throw Error(msg);
}
export function join(g: Game, key: string, name: string) {
  check(typeof key === "string" && /^[a-f0-9]{32}$/.test(key));
  let p = g.players.find((x) => x.key === key);
  if (p) return p.id;
  check(
    g.phase === "Lobby",
    "Game in progress. Rejoin from the original browser.",
  );
  check(g.players.length < 15, "Room full");
  check(
    typeof name === "string" && name.trim() && name.length <= 18,
    "Enter a name (1–18 characters).",
  );
  check(
    !g.players.some((x) => x.name.toLowerCase() === name.trim().toLowerCase()),
    "Name already taken",
  );
  const id = crypto.randomUUID();
  g.players.push({ name: name.trim(), id, key, live: true, hand: [] });
  g.rev++;
  return id;
}
function say(g: Game, s: string) {
  g.log = [s, ...g.log].slice(0, 40);
}
function bank(g: Game, n: number) {
  g.bank = Math.max(0, g.bank + n);
}
function win(g: Game) {
  const t = traitors(g).length;
  const reason = !t
    ? "All traitors exposed"
    : g.bank >= g.goal
      ? "Vault filled"
      : 2 * t >= alive(g).length
        ? "Traitors control the fort"
        : "";
  if (reason) {
    g.phase = "Final";
    g.winner = t && g.bank < g.goal ? "Traitors" : "Civilians";
    say(g, reason);
    return true;
  }
}
function round(g: Game) {
  g.round++;
  g.phase = "Draw";
  g.skip = g.bonus = false;
  for (const p of g.players) p.ward = p.echo = false;
  g.order = shuffle(alive(g).map((p) => p.id));
  say(g, "Round " + g.round + " • Turns shuffled");
}
function start(g: Game) {
  const n = g.players.length;
  check(n >= 4, "Need 4 players");
  const ids = shuffle(g.players.map((p) => p.id)).slice(0, g.count);
  g.goal = 4 * n;
  g.pile = [];
  g.bin = [];
  for (let i = 0; i < n; i++)
    g.pile.push(
      "silver",
      "silver",
      "gold",
      "gold",
      "ruby",
      "ward",
      "torch",
      "echo",
      "mist",
      "key",
    );
  shuffle(g.pile);
  for (const p of g.players) {
    p.bad = ids.includes(p.id);
    p.hand = g.pile.splice(-3) as Card[];
    p.note = "";
  }
  g.pile.push(
    ...shuffle(Object.keys(events) as Special[]).slice(0, Math.ceil(n / 2)),
    ...Array.from(
      { length: Math.floor(n / 3) },
      () => shuffle(Object.keys(events) as Special[])[0],
    ),
  );
  shuffle(g.pile);
  round(g);
}
function isEvent(c: Card | Special): c is Special {
  return c in events;
}
function draw(g: Game, p: Player) {
  if (!g.pile.length) {
    g.pile = shuffle(g.bin);
    g.bin = [];
    say(g, "Discard pile reshuffled");
  }
  const c = g.pile.pop()!;
  if (isEvent(c)) {
    g.bin.push(c);
    g.event = c;
    g.phase = "Event";
    if (c === "eclipse") bank(g, -2);
    if (c === "caravan") bank(g, 2);
    if (c === "dawn") g.skip = true;
    if (c === "rain") g.bonus = true;
    if (c === "storm") g.players.forEach((x) => (x.ward = false));
    say(g, p.name + " drew " + events[c].join(" • "));
  } else {
    p.hand.push(c);
    g.phase = "Choose";
  }
}
function exclude(g: Game, p: Player) {
  p.live = false;
  g.bin.push(...p.hand);
  p.hand = [];
  say(g, p.name + " is out • " + (p.bad ? "Traitor" : "Civilian"));
}
function resolve(g: Game) {
  const night = g.phase === "Night",
    scores = new Map();
  for (const p of voters(g)) {
    const id = g.votes[p.id];
    if (id) scores.set(id, (scores.get(id) || 0) + (!night && p.echo ? 2 : 1));
  }
  const top = Math.max(...scores.values());
  const list = alive(g).filter((p) => scores.get(p.id) === top);
  if (list.length !== 1)
    say(
      g,
      night
        ? "No clear target • everyone survived"
        : "No clear leader • nobody expelled",
    );
  else if (night && list[0].ward) say(g, "A ward stopped the night attack");
  else exclude(g, list[0]);
  g.votes = {};
  if (win(g)) return;
  if (night || g.skip) round(g);
  else g.phase = "Night";
}
export function move(g: Game, id: string, a: Action) {
  check(a.rev === g.rev, "Table changed. Try again.");
  const host = id === "host",
    p = g.players.find((x) => x.id === id),
    t = a.type;
  const target = g.players.find((x) => x.id === a.target);
  if (host && t === "reset") {
    const players = g.players.map(({ name, id, key }) => ({
      name,
      id,
      key,
      live: true,
      hand: [],
    }));
    const fresh = { ...make(g.code), players, count: g.count, rev: g.rev };
    delete g.winner;
    delete g.event;
    delete g.skip;
    delete g.bonus;
    Object.assign(g, fresh);
  } else if (g.phase === "Lobby") {
    check(host);
    if (t === "count") {
      check(
        a.n !== undefined &&
          Number.isInteger(a.n) &&
          a.n >= 1 &&
          a.n <= maxBad(g.players.length),
      );
      g.count = a.n;
    } else if (t === "remove") {
      check(target);
      g.players = g.players.filter((x) => x !== target);
      g.count = Math.min(g.count, maxBad(g.players.length));
    } else {
      check(t === "start");
      start(g);
    }
  } else if (["Council", "Night"].includes(g.phase)) {
    if (host) {
      check(t === "close");
      resolve(g);
    } else {
      check(
        t === "vote" &&
          p &&
          voters(g).includes(p) &&
          !g.votes[id] &&
          target?.live &&
          target !== p &&
          !(g.phase === "Night" && target.bad),
      );
      g.votes[id] = target.id;
      if (voters(g).every((x) => g.votes[x.id])) resolve(g);
      else return; // concurrent ballots use the same phase revision
    }
  } else {
    const active = g.players.find((x) => x.id === g.order?.[0]);
    check(active && (host || p === active));
    if (g.phase === "Event") {
      check(t === "continue");
      g.event = null;
      if (!win(g)) draw(g, active);
    } else if (g.phase === "Draw") {
      check(t === "draw");
      draw(g, active);
    } else {
      check(
        g.phase === "Choose" &&
          ["play", "discard"].includes(t) &&
          a.i !== undefined &&
          Number.isInteger(a.i) &&
          a.i >= 0 &&
          a.i < 4,
      );
      const c = active.hand[a.i];
      if (t === "play") {
        if (c === "torch") {
          check(target?.live && target !== active, "Select another player");
          active.note =
            target.name +
            " holds " +
            cards[shuffle([...target.hand])[0]][0] +
            " • Round " +
            g.round;
        }
        if (c === "echo" || c === "ward") active[c] = true;
        if (c === "mist") bank(g, -1);
        if (c === "key") bank(g, g.bank >= 3 ? 2 : 1);
        const value = cards[c][2];
        if (value) bank(g, value + Number(g.bonus));
        say(g, active.name + " played " + cards[c][0]);
      } else say(g, active.name + " discarded face down");
      g.bin.push(...active.hand.splice(a.i, 1));
      g.order.shift();
      if (!win(g)) g.phase = g.order.length ? "Draw" : "Council";
    }
  }
  g.rev++;
}
export function view(
  g: Game,
  id: string,
  online: { has(id: string): boolean },
) {
  const host = id === "host",
    me = g.players.find((p) => p.id === id);
  check(host || me, "Seat removed");
  const night = g.phase === "Night";
  const {
    code,
    phase,
    count,
    round,
    log,
    rev,
    bank,
    goal,
    event,
    skip,
    bonus,
    winner,
  } = g;
  return {
    code,
    phase,
    count,
    round,
    log,
    rev,
    bank,
    goal,
    event,
    skip,
    bonus,
    winner,
    id,
    active: g.order?.[0],
    left: g.pile?.length,
    used: g.bin?.length,
    canVote: !!me && voters(g).includes(me) && !g.votes[id],
    tally:
      host || !night ? [Object.keys(g.votes).length, voters(g).length] : null,
    players: g.players.map((p) => {
      const show = host || p === me;
      return {
        name: p.name,
        id: p.id,
        online: online.has(p.id),
        live: p.live,
        ward: p.ward,
        echo: p.echo,
        bad:
          show || !p.live || phase === "Final" || (me?.bad && p.bad)
            ? p.bad
            : undefined,
        hand: show ? p.hand : undefined,
        note: show ? p.note : undefined,
        vote: host ? g.votes[p.id] : undefined,
      };
    }),
  };
}
