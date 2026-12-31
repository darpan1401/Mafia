import { useEffect, useState } from "react";
import type { Table } from "../game";
import wolf from "./wolf.mp3";
import impact from "./impact.mp3";

let context: AudioContext | undefined;
let clips: Promise<AudioBuffer[]> | undefined;
let current: AudioBufferSourceNode | undefined;
function unlock() {
  if (!window.AudioContext) return;
  context ??= new AudioContext();
  if (context.state !== "running") void context.resume().catch(() => {});
  const ctx = context;
  clips ??= Promise.all(
    [wolf, impact].map((data) => {
      const bytes = Uint8Array.from(atob(data.split(",")[1]), (x) =>
        x.charCodeAt(0),
      );
      return ctx.decodeAudioData(bytes.buffer);
    }),
  );
}
export function useEffects(table?: Table) {
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(true);
  useEffect(() => {
    const wake = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".sound-toggle"))
        return;
      try {
        unlock();
        if (context)
          context.onstatechange = () =>
            setBlocked(context?.state !== "running");
        setBlocked(context?.state !== "running");
      } catch {
        setBlocked(true);
      }
    };
    window.addEventListener("click", wake, true);
    window.addEventListener("keydown", wake, true);
    return () => {
      window.removeEventListener("click", wake, true);
      window.removeEventListener("keydown", wake, true);
    };
  }, []);
  const cue = table?.phase === "Nightfall" ? 0 : table?.victim ? 1 : -1;
  const eventId =
    table && cue >= 0 ? table.code + "-" + table.since + "-" + cue : "";
  useEffect(() => {
    if (!table || cue < 0 || !eventId || muted) return;
    const elapsed = (table.now - table.since) / 1000;
    if (elapsed >= (cue === 0 ? 5 : 2)) return;
    if (!context || context.state !== "running" || !clips) {
      setBlocked(true);
      return;
    }
    let cancelled = false;
    void clips
      .then((buffers) => {
        if (cancelled || !context) return;
        current?.stop();
        current = context.createBufferSource();
        current.buffer = buffers[cue];
        current.connect(context.destination);
        current.start(0, Math.max(0, elapsed), cue === 0 ? 5 : 2);
      })
      .catch(() => setBlocked(true));
    return () => {
      cancelled = true;
    };
  }, [eventId]);
  function toggle() {
    if (blocked || muted) {
      unlock();
      setMuted(false);
      setBlocked(context?.state !== "running");
    } else {
      current?.stop();
      setMuted(true);
    }
  }
  return { toggle, enabled: !muted && !blocked };
}
