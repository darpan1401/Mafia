import Peer, { type DataConnection } from "peerjs";
import { zlibSync, unzlibSync, strToU8, strFromU8 } from "fflate";
import { make, join, move, view } from "./game";
import type { Action, Game, Table } from "./game";
export type Network = ReturnType<typeof session>;
export interface Pair {
  host: boolean;
  data?: string;
  waiting?: boolean;
}
export interface State {
  table?: Table;
  pair?: Pair | null;
  status?: string | null;
  error?: string | null;
  cloud?: string;
}
type Message =
  | Action
  | { type: "join"; key: string; name: string; inviteId?: string }
  | { table: Table }
  | { error: string };
interface Link {
  send: (message: Message) => void;
  close: () => void;
}

const memory: Record<string, string> = {};
export const get = (k: string) => {
  try {
    return localStorage.getItem("mf:" + k) || memory[k];
  } catch {
    return memory[k];
  }
};
export const set = (k: string, v: string) => {
  memory[k] = v;
  try {
    localStorage.setItem("mf:" + k, v);
  } catch {}
};
const secret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const config = { iceServers: [] };
const onlineConfig = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
export function roomFromHash() {
  const match = /^#room\/(\d{6})\/([a-f0-9]{16})$/.exec(location.hash);
  if (match) return { code: match[1], inviteId: match[2] };
  if (/^#\d{6}$/.test(location.hash)) return { code: location.hash.slice(1) };
  return null;
}
const prefix = "moonfort-v1-";
export const url = (code: string) =>
  !/^https?:$/.test(location.protocol)
    ? ""
    : location.href.split(/[?#]/)[0] + "#" + code;
export function session(update: (patch: State) => void) {
  let g: Game,
    peer: Peer,
    guest: Link,
    code: string,
    name: string,
    joiningInvite: string | undefined,
    manual: RTCPeerConnection | null,
    dead = false,
    wait: number;
  const links = new Map<string, Link>();
  const emit = (x: State) => {
    if (!dead) update(x);
  };
  const fail = (e: unknown) => {
    clearTimeout(wait);
    emit({
      error: e instanceof Error ? e.message : String(e),
      ...(!g && !guest ? { status: "Retry" } : {}),
    });
  };
  function publish() {
    set("game", JSON.stringify(g));
    emit({ table: view(g, "host", links) });
    for (const [id, c] of links) {
      if (!g.players.some((p) => p.id === id)) {
        c.send({ error: "Seat removed" });
        links.delete(id);
        c.close();
        continue;
      }
      c.send({ table: view(g, id, links) });
    }
  }
  function wire(link: Link, host: boolean) {
    let id: string;
    const c = Object.assign(link, { data, ready, end });
    return c;
    function data(a: Message) {
      try {
        if (!host) {
          if (c !== guest) return;
          if ("table" in a) {
            clearTimeout(wait);
            emit({
              table: a.table,
              status: "Connected",
              pair: null,
              error: "",
            });
          } else if ("error" in a) {
            clearTimeout(wait);
            emit({ error: a.error, status: "Retry" });
          }
          return;
        }
        if (!("type" in a)) return;
        if (!id) {
          if (a.type !== "join") throw Error("Join first");
          if (a.inviteId !== undefined && a.inviteId !== g.inviteId)
            throw Error("Room link expired. Ask the host for a fresh invite.");
          id = join(g, a.key, a.name);
          const old = links.get(id);
          links.set(id, c);
          old?.close();
        } else if (a.type !== "join" && links.get(id) === c) move(g, id, a);
        else return;
        publish();
      } catch (e) {
        c.send({ error: e instanceof Error ? e.message : String(e) });
      }
    }
    function ready() {
      if (!host) {
        guest = c;
        let key = get("key:" + code);
        if (!key) {
          key = secret();
          set("key:" + code, key);
        }
        set("recent", code);
        set("name", name);
        c.send({ type: "join", name, key, inviteId: joiningInvite });
      }
    }
    function end() {
      if (dead) return;
      if (host && links.get(id) === c) {
        links.delete(id);
        publish();
      }
      if (!host && guest === c)
        emit({
          status: "Disconnected",
          error: "Reconnect with the same browser and room.",
        });
    }
  }
  function peerLink(d: DataConnection, host: boolean) {
    const c = wire(
      {
        send: (x) => {
          if (d.open) d.send(x);
        },
        close: () => d.close(),
      },
      host,
    );
    d.on("open", c.ready);
    d.on("data", (msg) => c.data(msg as Message));
    d.on("close", c.end);
    d.on("error", c.end);
  }
  function enable() {
    emit({ cloud: "Starting…", error: "" });
    online(true);
  }
  function online(host: boolean) {
    if (peer && !peer.destroyed) {
      if (peer.disconnected) peer.reconnect();
      else if (peer.open && !host) connect();
      return;
    }
    function connect() {
      peerLink(
        peer.connect(prefix + code, { reliable: true, serialization: "json" }),
        false,
      );
    }
    peer = host
      ? new Peer(prefix + code, { config: onlineConfig })
      : new Peer({ config: onlineConfig });
    peer.on("open", () =>
      host ? emit({ cloud: "Ready", error: "" }) : connect(),
    );
    if (host) peer.on("connection", (d) => peerLink(d, true));
    peer.on("disconnected", () => emit(host ? { cloud: "Offline" } : {}));
    peer.on("error", (e) => {
      if (host)
        emit({
          cloud: peer.open ? "Ready" : "Offline",
          error:
            e.type === "unavailable-id"
              ? "Room code in use. Close other host tabs or create a fresh room."
              : "Link service unavailable. Use offline pairing.",
        });
      else
        fail(
          e.type === "peer-unavailable"
            ? "Room unavailable. Check that the host is online and the invite is current."
            : "Cannot reach room. Check internet or pair offline.",
        );
    });
  }
  async function pack(pc: RTCPeerConnection, desc: RTCSessionDescriptionInit) {
    await pc.setLocalDescription(desc);
    if (pc.iceGatheringState !== "complete")
      await new Promise<void>((done) => {
        const timeout = setTimeout(done, 4000);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") {
            clearTimeout(timeout);
            done();
          }
        };
      });
    const { type, sdp } = pc.localDescription!;
    if (!sdp.includes("a=candidate:"))
      throw Error("No LAN address found. Check Wi-Fi and browser permissions.");
    const data =
      "MF1." +
      btoa(
        String.fromCharCode(
          ...zlibSync(strToU8(JSON.stringify({ code, type, sdp }))),
        ),
      );
    if (data.length > 2200)
      throw Error("Too many network interfaces. Disable VPN and retry.");
    if (manual === pc) emit({ pair: { host: !!g, data }, error: "" });
  }
  function unpack(raw: string, type: RTCSdpType) {
    if (!raw.startsWith("MF1.") || raw.length > 2200)
      throw Error("Scan the offline pairing QR.");
    const obj = JSON.parse(
      strFromU8(
        unzlibSync(
          Uint8Array.from(atob(raw.slice(4)), (s) => s.charCodeAt(0)),
          { out: new Uint8Array(16384) },
        ),
      ),
    );
    if (obj.type !== type || !/^\d{6}$/.test(obj.code) || !obj.sdp)
      throw Error("Wrong pairing step.");
    return obj;
  }
  function channel(d: RTCDataChannel, pc: RTCPeerConnection, host: boolean) {
    const c = wire(
      {
        send: (x) => {
          if (d.readyState === "open") d.send(JSON.stringify(x));
        },
        close: () => pc.close(),
      },
      host,
    );
    d.onopen = () => {
      if (manual === pc) {
        manual = null;
        emit({ pair: null, error: "" });
      }
      c.ready();
    };
    d.onclose = c.end;
    d.onmessage = (e) => {
      try {
        c.data(JSON.parse(e.data));
      } catch {
        pc.close();
      }
    };
    pc.onconnectionstatechange = () => {
      if (["closed", "failed"].includes(pc.connectionState)) {
        c.end();
        if (manual === pc)
          fail("Pairing failed. Check hotspot isolation, retry both scans.");
      }
    };
  }
  function cancel() {
    const previous = manual;
    manual = null;
    previous?.close();
    emit({ pair: null, error: "" });
  }
  return {
    host(n: string, resume: boolean) {
      name = n;
      set("name", name);
      g = resume
        ? JSON.parse(get("game"))
        : make(
            String(
              100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000),
            ),
          );
      g.hostName = name;
      g.inviteId ??= secret().slice(0, 16);
      code = g.code;
      publish();
      if (url("") && navigator.onLine) enable();
    },
    enable,
    inviteLink() {
      return url("room/" + code + "/" + g.inviteId);
    },
    endRoom() {
      if (!g) return;
      set("game", "");
      this.stop();
    },
    join(n: string, k: string) {
      const invite = roomFromHash();
      joiningInvite = invite?.code === k ? invite.inviteId : undefined;
      code = k;
      name = n;
      emit({ status: "Connecting…", error: "" });
      clearTimeout(wait);
      wait = setTimeout(
        () =>
          fail("Still waiting. Check host and LAN, or try offline pairing."),
        15000,
      );
      online(false);
    },
    async offer() {
      cancel();
      emit({ pair: { host: true } });
      const pc = (manual = new RTCPeerConnection(config));
      channel(pc.createDataChannel("table"), pc, true);
      await pack(pc, await pc.createOffer());
    },
    scan(n: string) {
      clearTimeout(wait);
      joiningInvite = undefined;
      cancel();
      name = n;
      emit({ pair: { host: false } });
    },
    async read(raw: string) {
      if (g) {
        const answer = unpack(raw, "answer");
        if (answer.code !== code) throw Error("Different room");
        if (!manual) throw Error("Restart pairing");
        await manual.setRemoteDescription(answer);
        emit({ pair: { host: true, waiting: true } });
      } else {
        const offer = unpack(raw, "offer");
        code = offer.code;
        const pc = (manual = new RTCPeerConnection(config));
        pc.ondatachannel = (e) => channel(e.channel, pc, false);
        await pc.setRemoteDescription(offer);
        await pack(pc, await pc.createAnswer());
      }
    },
    cancel,
    act(a: Action) {
      if (g) {
        move(g, "host", a);
        publish();
      } else guest?.send(a);
    },
    stop() {
      dead = true;
      clearTimeout(wait);
      manual?.close();
      guest?.close();
      links.forEach((c) => c.close());
      peer?.destroy();
    },
  };
}
