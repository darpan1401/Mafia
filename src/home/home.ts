import {
  createElement as h,
  useState,
  useEffect,
  type ChangeEvent,
} from "react";
import { TextInput } from "react-native-web";
import { get, roomFromHash, url, type Network, type State } from "../network";
import { cards } from "../game";
import { render, icon, type Run } from "../ui";
interface InstallEvent extends Event {
  prompt(): Promise<void>;
}
export function rules() {
  return render("rules", {
    slots: {
      book: icon("book"),
      cards: Object.entries(cards).map(([key, [name, description]]) =>
        render("rule", { slots: { name, description } }, key),
      ),
    },
  });
}
export function Home({
  name,
  setName,
  net,
  run,
  state,
  back,
}: {
  name: string;
  setName: (s: string) => void;
  net: Network;
  run: Run;
  state: State;
  back: () => void;
}) {
  const initial = roomFromHash()?.code;
  const [linked, setLinked] = useState(!!initial);
  const [code, setCode] = useState(initial || get("recent") || "");
  const [joining, join] = useState(!!initial);
  const [install, setInstall] = useState<InstallEvent>();
  useEffect(() => {
    function prompt(e: Event) {
      e.preventDefault();
      setInstall(e as InstallEvent);
    }
    function hash() {
      const invite = roomFromHash();
      setLinked(!!invite);
      join(!!invite);
      if (invite) setCode(invite.code);
    }
    window.addEventListener("beforeinstallprompt", prompt);
    window.addEventListener("hashchange", hash);
    return () => {
      window.removeEventListener("beforeinstallprompt", prompt);
      window.removeEventListener("hashchange", hash);
    };
  }, []);
  const valid = (fn: () => void) => () =>
    run(() => {
      if (!name.trim()) throw Error("Enter your name to continue.");
      fn();
    });
  const busy = state.status === "Connecting…" && !state.error;
  return render("home", {
    slots: {
      name: h(TextInput, {
        value: name,
        onChangeText: setName,
        placeholder: "Enter your name",
        maxLength: 18,
        dataSet: { name: "player" },
      }),
      crown: icon("crown"),
      door: icon("door"),
      scan: icon("scan"),
      room: code,
      joinText: busy ? "Connecting…" : "Join room",
      hint: linked
        ? "Enter your name to join this room."
        : joining
          ? "Code needs internet to connect"
          : "4–15 players　 •　 1 moderator　 •　 12+",
    },
    show: {
      join: joining,
      linked,
      manual: joining && !linked,
      menu: !joining,
      resume: !joining && get("game"),
      file: !url(""),
      install,
    },
    props: {
      code: {
        value: code,
        onChange: (e: ChangeEvent<HTMLInputElement>) =>
          setCode(e.target.value.replace(/\D/g, "")),
      },
      join: { disabled: busy },
    },
    actions: {
      open: () => join(true),
      back: () => {
        if (linked)
          history.replaceState(null, "", location.pathname + location.search);
        setLinked(false);
        join(false);
        back();
      },
      join: valid(() => {
        if (code.length !== 6) throw Error("Enter 6 digits");
        net.join(name, code);
      }),
      host: valid(() => {
        if (!get("game") || confirm("Replace your saved room?"))
          net.host(name, false);
      }),
      resume: valid(() => net.host(name, true)),
      scan: valid(() => net.scan(name)),
      install: () => install?.prompt(),
    },
  });
}
