import { createElement as h, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { get, session, url, type State } from "./network";
import { render, type Act, type Run } from "./ui";
import { Home, rules } from "./home/home";
import { Pairing } from "./pairing/pairing";
import { TableScreen } from "./table/table";
function App() {
  const [state, update] = useState<State>({});
  const [name, setName] = useState(get("name") || "");
  const patch = (x: State) => update((s) => ({ ...s, ...x }));
  const [net] = useState(() => session(patch));
  const { table, error, pair, status, cloud } = state;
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
    show: {
      host: table?.id === "host" && !pair,
      home: !table && !pair,
      playing: table || pair,
      error,
      disconnected: table && !pair && status === "Disconnected",
    },
    slots: { error, screen, rules: !pair && rules() },
    actions: {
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
        if (confirm("Leave table? Your seat is saved.")) {
          net.stop();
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
