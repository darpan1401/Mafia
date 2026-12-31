import { useEffect, useState } from "react";
import type { Table } from "../game";
import wolf from "./wolf.mp3";
import impact from "./impact.mp3";

let context: AudioContext | undefined;
let clips: Promise<AudioBuffer[]> | undefined;
let current: AudioBufferSourceNode | undefined;
let siren: OscillatorNode | undefined;
let sirenGain: GainNode | undefined;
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
  const cue = table?.phase === "Night" ? 0 : table?.victim ? 1 : -1;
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
        siren?.stop();
        current = context.createBufferSource();
        current.buffer = buffers[cue];
        current.connect(context.destination);
        current.start(0, elapsed, Math.max(0, (cue === 0 ? 5 : 2) - elapsed));
        if (cue === 0 && elapsed < 3.4) {
          const now = context.currentTime;
          const duration = 3.4 - elapsed;
          siren = context.createOscillator();
          sirenGain = context.createGain();
          siren.type = "sine";
          const cycle = 0.72;
          const position = elapsed % cycle;
          const high = position < cycle / 2;
          siren.frequency.setValueAtTime(high ? 700 : 440, now);
          let at = 0;
          let rising = !high;
          while (at < duration) {
            const part = cycle / 2 - (at === 0 ? position % (cycle / 2) : 0);
            const next = Math.min(duration, at + Math.max(0.04, part));
            siren.frequency.linearRampToValueAtTime(
              rising ? 700 : 440,
              now + next,
            );
            rising = !rising;
            at = next;
          }
          sirenGain.gain.setValueAtTime(0.0001, now);
          sirenGain.gain.linearRampToValueAtTime(0.045, now + 0.08);
          sirenGain.gain.setValueAtTime(
            0.045,
            now + Math.max(0.1, duration - 0.15),
          );
          sirenGain.gain.linearRampToValueAtTime(0.0001, now + duration);
          siren.connect(sirenGain);
          sirenGain.connect(context.destination);
          siren.start(now);
          siren.stop(now + duration + 0.04);
        }
      })
      .catch(() => setBlocked(true));
    return () => {
      cancelled = true;
    };
  }, [blocked, eventId, muted]);
  function toggle() {
    if (blocked || muted) {
      unlock();
      setMuted(false);
      setBlocked(context?.state !== "running");
    } else {
      current?.stop();
      siren?.stop();
      setMuted(true);
    }
  }
  return { toggle, enabled: !muted && !blocked };
}
