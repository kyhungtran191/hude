"use client";
import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";

type Props = { button: ReactNode; children: (close: () => void) => ReactNode; panel?: string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">;

/** Nút mở một lớp nổi nhỏ. Dùng popover của trình duyệt nên nằm trên cả hộp thoại, bấm ra ngoài hoặc Esc là đóng. */
export function Popover({ button, children, panel = "w-56", ...props }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<CSSProperties>({});
  const close = useCallback(() => document.getElementById(id)?.hidePopover(), [id]);
  const place = () => {
    const r = trigger.current!.getBoundingClientRect(), w = document.documentElement.clientWidth, h = window.innerHeight;
    const x = r.left + r.width / 2 > w / 2 ? { right: Math.max(8, w - r.right), left: "auto" } : { left: Math.max(8, r.left), right: "auto" };
    const below = h - r.bottom, up = below < 320 && r.top > below;
    setAt({ ...x, ...(up ? { bottom: h - r.top + 6, top: "auto", maxHeight: r.top - 14 } : { top: r.bottom + 6, bottom: "auto", maxHeight: below - 14 }) });
  };
  useEffect(() => {
    if (!open) return;
    // Trang cuộn thì lớp nổi lệch khỏi nút, nên đóng lại.
    const away = (e: Event) => { if (!(e.target instanceof Node && box.current?.contains(e.target))) close(); };
    window.addEventListener("scroll", away, { capture: true, passive: true });
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", away, { capture: true }); window.removeEventListener("resize", close); };
  }, [open, close]);
  return (
    <>
      <button type="button" ref={trigger} popoverTarget={id} aria-expanded={open} {...props}>{button}</button>
      <div ref={box} id={id} popover="auto" style={at} className={`popover ${panel}`}
        onBeforeToggle={(e) => { if (e.target !== e.currentTarget) return; if (e.newState === "open") place(); setOpen(e.newState === "open"); }}>
        {open && children(close)}
      </div>
    </>
  );
}
