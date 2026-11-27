import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  id?: string;
  value: string | number;
  onChange: (e: { target: { value: string } }) => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  children?: React.ReactNode;
  options?: SelectOption[];
}

function nodeToText(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return nodeToText(node.props.children);
  }
  return "";
}

function collectOptions(children: React.ReactNode, out: SelectOption[]): void {
  React.Children.forEach(children, (child) => {
    if (child == null || typeof child === "boolean") return;
    if (Array.isArray(child)) {
      collectOptions(child, out);
      return;
    }
    if (!React.isValidElement<{ value?: string | number; disabled?: boolean; children?: React.ReactNode }>(child)) {
      return;
    }
    if (child.type === React.Fragment) {
      collectOptions(child.props.children, out);
      return;
    }
    if (child.type === "option") {
      const label = nodeToText(child.props.children);
      const val = child.props.value !== undefined ? String(child.props.value) : label;
      out.push({ value: val, label, disabled: Boolean(child.props.disabled) });
      return;
    }
    if (child.props.children) {
      collectOptions(child.props.children, out);
    }
  });
}

export const Select: React.FC<SelectProps> = ({
  id,
  value,
  onChange,
  disabled = false,
  className = "",
  style,
  title,
  children,
  options: propOptions,
}) => {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [pos, setPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    minWidth: number;
    maxWidth: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const opts = useMemo(() => {
    if (propOptions) return propOptions;
    const extracted: SelectOption[] = [];
    collectOptions(children, extracted);
    return extracted;
  }, [children, propOptions]);

  const strVal = value == null ? "" : String(value);
  const selectedIdx = opts.findIndex((o) => o.value === strVal);
  const selectedOpt = selectedIdx >= 0 ? opts[selectedIdx] : undefined;
  const displayLabel = selectedOpt ? selectedOpt.label : strVal || opts[0]?.label || "";

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, openUp ? spaceAbove : spaceBelow));
    const maxWidth = Math.min(420, window.innerWidth - 16);
    const minWidth = Math.min(Math.max(rect.width, 120), maxWidth);
    const estWidth = Math.max(minWidth, Math.min(maxWidth, rect.width));
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - estWidth - 8));

    setPos({
      top: openUp ? undefined : rect.bottom + 5,
      bottom: openUp ? window.innerHeight - rect.top + 5 : undefined,
      left,
      minWidth,
      maxWidth,
      maxHeight,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePos();
    setActiveIdx(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, selectedIdx, updatePos]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onResize = () => updatePos();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, updatePos]);

  const choose = (opt: SelectOption) => {
    if (opt.disabled) return;
    setOpen(false);
    if (opt.value !== strVal) {
      onChange({ target: { value: opt.value } });
    }
    triggerRef.current?.focus();
  };

  const moveIndex = (delta: number) => {
    if (!opts.length) return;
    let next = activeIdx < 0 ? Math.max(0, selectedIdx) : activeIdx;
    for (let i = 0; i < opts.length; i++) {
      next = (next + delta + opts.length) % opts.length;
      if (!opts[next].disabled) {
        setActiveIdx(next);
        return;
      }
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else moveIndex(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else moveIndex(-1);
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      const idx = opts.findIndex((o) => !o.disabled);
      if (idx >= 0) setActiveIdx(idx);
    } else if (e.key === "End" && open) {
      e.preventDefault();
      for (let i = opts.length - 1; i >= 0; i--) {
        if (!opts[i].disabled) {
          setActiveIdx(i);
          break;
        }
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else if (activeIdx >= 0 && opts[activeIdx]) {
        choose(opts[activeIdx]);
      } else {
        setOpen(false);
      }
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        title={title}
        style={style}
        className={`csel-trigger ${className} ${open ? "open" : ""}`.trim()}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={onKeyDown}
      >
        <span className="csel-val">{displayLabel}</span>
        <svg className="csel-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && pos
        ? createPortal(
            <div
              ref={menuRef}
              className="csel-menu"
              role="listbox"
              style={{
                top: pos.top,
                bottom: pos.bottom,
                left: pos.left,
                minWidth: pos.minWidth,
                maxWidth: pos.maxWidth,
              }}
            >
              <div className="csel-list" style={{ maxHeight: pos.maxHeight }}>
                {opts.map((opt, idx) => {
                  const selected = opt.value === strVal;
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="option"
                      disabled={opt.disabled}
                      aria-selected={selected}
                      className={`csel-opt ${selected ? "selected" : ""} ${active ? "active" : ""}`.trim()}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => choose(opt)}
                    >
                      <span className="csel-opt-lbl">{opt.label}</span>
                      {selected ? (
                        <svg className="csel-chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                          <path d="m5 12 5 5L20 7" />
                        </svg>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
};
