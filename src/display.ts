import { useState, useEffect } from "react";
export function useDisplay() {
  const [expanded, setExpanded] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const changed = () => setExpanded(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const canExpand =
    !!document.fullscreenEnabled &&
    (expanded || !matchMedia("(display-mode: fullscreen)").matches);
  async function toggle() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else
      await document.documentElement.requestFullscreen({
        navigationUI: "hide",
      });
  }
  return { canExpand, expanded, toggle };
}
