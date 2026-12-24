import { useEffect, useId, useRef } from "react";
import { CheckIcon } from "./icons.jsx";

// A button that opens a short list of actions. The browser owns the popover:
// it sits in the top layer (never clipped by a card), closes on Escape or a
// click elsewhere, and only one is open at a time. This owns the keyboard:
// opening from the keyboard enters the list, arrows move, Tab leaves.
//
// Items: { key, label, icon, hint, onSelect, danger, disabled, attrs }, or
// { key, rule: true } for a line between two groups, or { key, heading } for a
// group's name. `checked` makes one a choice that is on or off, and `radio`
// one of several.
export default function ActionMenu({ label, items, children, className = "", disabled = false, triggerRef = null, ...props }) {
  const id = useId();
  const own = useRef(null), trigger = triggerRef ?? own;
  const menu = useRef(null), enter = useRef(false), wasOpen = useRef(false);
  const native = typeof HTMLButtonElement !== "undefined" && "commandForElement" in HTMLButtonElement.prototype;

  const buttons = () => [...menu.current.querySelectorAll('[role^="menuitem"]:not(:disabled)')];
  useEffect(() => {
    const node = menu.current, button = trigger.current;
    const onToggle = (event) => {
      const open = event.newState === "open";
      button.setAttribute("aria-expanded", String(open));
      if (!open) { enter.current = false; return; }
      if (!CSS.supports("position-area: block-end")) {
        const at = button.getBoundingClientRect(), box = node.getBoundingClientRect();
        node.style.left = `${Math.max(8, Math.min(at.right - box.width, innerWidth - box.width - 8))}px`;
        node.style.top = `${at.bottom + box.height + 8 > innerHeight ? Math.max(8, at.top - box.height - 4) : at.bottom + 4}px`;
      }
      // A pointer leaves focus on the button; the keyboard goes in.
      if (enter.current) buttons()[0]?.focus(); else button.focus({ focusVisible: false });
    };
    node.addEventListener("toggle", onToggle);
    return () => node.removeEventListener("toggle", onToggle);
  }, []);

  const close = () => { if (menu.current?.matches(":popover-open")) menu.current.hidePopover(); };
  function onTriggerKey(event) {
    if (event.key === "Enter" || event.key === " ") { enter.current = true; return; }
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    if (menu.current.matches(":popover-open")) { buttons()[0]?.focus(); return; }
    enter.current = true;
    trigger.current.click();
  }
  function onMenuKey(event) {
    const list = buttons(), at = list.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[event.key];
    if (to !== undefined) { event.preventDefault(); list[(to + list.length) % list.length]?.focus(); return; }
    if (event.key === "Tab") { trigger.current.focus(); close(); }
  }

  return (
    <>
      <button ref={trigger} type="button" aria-haspopup="menu" aria-expanded="false" aria-label={label} title={label} disabled={disabled}
        onKeyDown={onTriggerKey}
        {...(native ? { commandfor: id, command: "toggle-popover" } : {
          // Without invokers the light dismiss closes the menu on the press,
          // so the click that follows must not open it again.
          onPointerDown: () => { wasOpen.current = menu.current.matches(":popover-open"); },
          onClick: () => { if (!wasOpen.current) menu.current.showPopover({ source: trigger.current }); wasOpen.current = false; },
        })}
        className={className} {...props}>
        {children}
      </button>
      <div ref={menu} id={id} popover="auto" role="menu" aria-label={label} onKeyDown={onMenuKey} className="action-menu">
        {items.filter(Boolean).map((item) => item.rule ? <hr key={item.key} /> : item.heading ? <p key={item.key} role="presentation" className="menu-heading">{item.heading}</p> : (
          <button key={item.key} type="button" role={item.checked === undefined ? "menuitem" : item.radio ? "menuitemradio" : "menuitemcheckbox"} aria-checked={item.checked} tabIndex={-1} disabled={item.disabled} data-danger={item.danger || undefined} {...item.attrs}
            onPointerMove={(event) => event.currentTarget.focus({ focusVisible: false })}
            onClick={() => { trigger.current.focus({ focusVisible: false }); close(); item.onSelect(); }}>
            {item.icon && <item.icon aria-hidden="true" className="h-[18px] w-[18px] flex-none text-fg-muted" />}
            {item.label}
            {item.checked && <CheckIcon aria-hidden="true" className="ml-auto h-4 w-4 flex-none" />}
            {item.hint && <kbd aria-hidden="true" className="ml-auto max-sm:hidden">{item.hint}</kbd>}
          </button>
        ))}
      </div>
    </>
  );
}
