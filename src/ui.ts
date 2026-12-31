import { createElement as h, Fragment, type ReactNode } from "react";
import { Pressable } from "react-native-web";
import type { Action } from "./game";

export type Run = (fn: () => unknown) => Promise<void>;
export type Act = (
  type: Action["type"],
  options?: Pick<Action, "n" | "target" | "i">,
) => Promise<void>;
interface Bindings {
  slots?: Record<string, ReactNode>;
  show?: Record<string, unknown>;
  props?: Record<string, object>;
  actions?: Record<string, () => unknown>;
}
const aliases: Record<string, string> = {
  class: "className",
  maxlength: "maxLength",
  inputmode: "inputMode",
  playsinline: "playsInline",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-width": "strokeWidth",
};
const booleanAttrs = new Set(["open", "muted", "playsinline", "readonly"]);

// Only developer-authored templates are read. Player text is passed to React as children.
export function render(
  id: string,
  bindings: Bindings = {},
  key?: string | number,
): ReactNode {
  const template = document.getElementById(id) as HTMLTemplateElement;
  const { slots = {}, show = {}, props = {}, actions = {} } = bindings;
  function node(el: ChildNode, index: number): ReactNode {
    if (!(el instanceof Element))
      return el.textContent?.trim() ? el.textContent : null;
    const condition = el.getAttribute("data-show");
    if (condition && !show[condition]) return null;
    if (el.localName === "slot") return slots[el.getAttribute("name")!];
    const attr: Record<string, unknown> = { key: "element-" + index };
    for (const a of el.attributes) {
      if (!a.name.startsWith("data-"))
        attr[aliases[a.name] || a.name] = booleanAttrs.has(a.name)
          ? true
          : a.value;
    }
    Object.assign(attr, props[el.getAttribute("data-bind") || ""]);
    const children = Array.from(el.childNodes, node);
    const append = el.getAttribute("data-append");
    if (append) children.push(slots[append]);
    const action = el.getAttribute("data-action");
    if (action) {
      const handler = actions[action];
      if (!handler) throw Error("Unknown action " + action + " in " + id);
      if (
        el.localName === "button" &&
        !el.classList.contains("plain") &&
        !el.classList.contains("card")
      ) {
        const variant = el.className || "primary";
        delete attr.className;
        const button = {
          ...attr,
          accessibilityRole: "button",
          onPress: handler,
          dataSet: { button: variant },
          children,
        };
        return h(Pressable, button);
      }
      attr.onClick = handler;
    }
    return h(el.localName, attr, ...children);
  }
  return h(
    Fragment,
    { key: key ?? id },
    ...Array.from(template.content.childNodes, node),
  );
}
export const icon = (name: string) => render("icon-" + name);
