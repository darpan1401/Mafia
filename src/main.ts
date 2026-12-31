import { createElement as h, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { get, session, url, type State } from "./network";
import { render, type Act, type Run } from "./ui";
import { Home, rules } from "./home/home";
import { Pairing } from "./pairing/pairing";
import { TableScreen } from "./table/table";
import { useDisplay } from "./display";
import { night } from "./game";
import { useEffects } from "./audio/effects";
function App() {
  const display = useDisplay();
  const fullscreen = display.expanded ? "Exit full screen" : "Full screen";

  const [state, update] = useState<State>({});
  const [rulesOpen, setRulesOpen] = useState(false);
  const [name, setName] = useState(get("name") || "");
  const patch = (x: State) => update((s) => ({ ...s, ...x }));
  const [net] = useState(() => session(patch));
  const { table, error, pair, status, cloud } = state;
  const effects = useEffects(table);
  useEffect(() => {
    net.restore();
  }, [net]);
  const theme = table?.dead
    ? "fallen"
    : table && night(table.phase)
      ? "night"
      : "day";
  useEffect(() => {
    document.body.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        theme === "fallen"
          ? "#680a10"
          : theme === "night"
            ? "#080f22"
            : "#100e10",
      );
  }, [theme]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [table?.phase, !!pair]);
  const run: Run = async (f) => {
    patch({ error: "" });
    try {
      await f();
    } catch (e) {
      patch({ error: e instanceof Error ? e.message : String(e) });
    }
  };
  const act: Act = (type, options) =>
    run(() => net.act({ type, rev: table!.rev, ...options }));
  useEffect(() => {
    if (!table) return;
    let lock: WakeLockSentinel | undefined;
    const wake = async () => {
      try {
        if (!document.hidden)
          lock = await navigator.wakeLock?.request("screen");
      } catch {}
    };
    wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      lock?.release();
    };
  }, [!!table]);
  const screen = pair
    ? h(Pairing, { pair, net, run })
    : table
      ? h(TableScreen, { table, net, run, cloud, act })
      : h(Home, {
          name,
          setName,
          net,
          run,
          state,
          back: () => patch({ error: null, status: null }),
        });
  return render("app", {
    props: {
      layout: {
        className: pair ? "pairing-view" : table ? "game-view" : "home-view",
      },
      expand: { "aria-label": fullscreen, title: fullscreen },
    },
    show: {
      tools: !table && !pair && display.canExpand,
      sound: !!table && !pair,
      expand: display.canExpand,

      host: table?.id === "host" && !pair,
      home: !table && !pair,
      playing: table || pair,
      error,
      disconnected: table && !pair && status === "Disconnected",
      rulesOpen,
    },
    slots: {
      fullscreen,
      sound: effects.enabled ? "Sound on" : "Sound off",
      error,
      screen,
      rules: rulesOpen && rules(),
    },
    actions: {
      sound: effects.toggle,
      openRules: () => setRulesOpen(true),
      closeRules: () => setRulesOpen(false),
      expand: () => run(display.toggle),
      endRoom: () => {
        if (
          confirm(
            "End the room for everyone? The link and saved room will expire.",
          )
        ) {
          net.endRoom();
          location.replace(location.pathname);
        }
      },
      exit: () => {
        if (confirm("Leave this room? You can resume from this browser.")) {
          if (table?.id === "host") net.endRoom();
          else if (table) {
            void net.act({ type: "leave", rev: table.rev });
            net.stop();
          } else net.stop();
          location.hash = "";
          location.reload();
        }
      },
      dismiss: () => patch({ error: "" }),
      reconnect: () => net.join(name, table!.code),
      scan: () => net.scan(name),
    },
  });
}
createRoot(document.getElementById("root")!).render(h(App));
if (url("") && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js");
