"use client";

import { ChevronDown, MoreHorizontal } from "@/components/ui/icons";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type MenuItem = {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  current?: boolean;
};

export function ShareMenu({
  label = "Compartir",
  items,
  variant,
  triggerIcon,
  ariaLabel,
}: {
  label?: string;
  items: MenuItem[];
  variant?: "icon";
  triggerIcon?: ReactNode;
  ariaLabel?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const initial = useRef(0);
  const [open, setOpen] = useState(false);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const panel = menu.current;
    const button = trigger.current;
    if (!open || !panel || !button) return;

    function place() {
      if (!panel || !button) return;
      const anchor = button.getBoundingClientRect();
      const { width, height } = panel.getBoundingClientRect();
      const viewWidth = document.documentElement.clientWidth;
      const viewHeight = document.documentElement.clientHeight;
      const left = anchor.left + width + 8 <= viewWidth ? anchor.left : anchor.right - width;
      const top =
        anchor.bottom + height + 6 <= viewHeight - 8 ? anchor.bottom + 6 : anchor.top - height - 6;
      panel.style.left = Math.max(8, Math.min(left, viewWidth - width - 8)) + "px";
      panel.style.top = Math.max(8, Math.min(top, viewHeight - height - 8)) + "px";
    }

    place();
    const controls = panel.querySelectorAll<HTMLButtonElement>("[role=menuitem]");
    (controls[initial.current < 0 ? controls.length - 1 : 0] ?? panel).focus({
      preventScroll: true,
    });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function outside(event: MouseEvent) {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) close();
    }
    document.addEventListener("click", outside);
    return () => document.removeEventListener("click", outside);
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        id={id + "-trigger"}
        type="button"
        className={
          variant === "icon" ? "icon-btn share-menu-icon" : "btn btn-sm share-menu-trigger"
        }
        aria-label={ariaLabel ?? (variant === "icon" ? label : undefined)}
        title={variant === "icon" ? label : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          initial.current = 0;
          if (open) close();
          else setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          initial.current = event.key === "ArrowUp" ? -1 : 0;
          setOpen(true);
        }}
      >
        {variant === "icon" ? (
          <MoreHorizontal size={17} aria-hidden="true" />
        ) : (
          <>
            {triggerIcon} {label} {!triggerIcon && <ChevronDown size={14} aria-hidden="true" />}
          </>
        )}
      </button>
      {open &&
        createPortal(
          <div
            className="share-menu-panel"
            ref={menu}
            id={id}
            role="menu"
            aria-labelledby={id + "-trigger"}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === "Escape" || event.key === "Tab") {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                }
                close();
                return;
              }
              const controls = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitem]"),
              );
              const current = controls.indexOf(document.activeElement as HTMLButtonElement);
              let next: number;
              switch (event.key) {
                case "ArrowDown":
                  next = (current + 1) % controls.length;
                  break;
                case "ArrowUp":
                  next = (current - 1 + controls.length) % controls.length;
                  break;
                case "Home":
                  next = 0;
                  break;
                case "End":
                  next = controls.length - 1;
                  break;
                default:
                  return;
              }
              event.preventDefault();
              controls[next]?.focus();
            }}
          >
            {items.map((item, index) => (
              <button
                key={index}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={item.disabled || undefined}
                aria-current={item.current || undefined}
                onClick={() => {
                  if (item.disabled) return;
                  close();
                  item.onSelect();
                }}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
