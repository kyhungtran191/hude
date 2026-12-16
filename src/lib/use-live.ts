"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "./supabase/browser";

/** Tải dữ liệu, cập nhật ngay khi database đổi, và tự tải lại mỗi 15 giây phòng khi rớt kết nối. */
export function useLive<T>(load: () => Promise<T>, tables: string[]) {
  const [data, setData] = useState<T | null>(null);
  const [offline, setOffline] = useState(false);
  const fn = useRef(load);
  useEffect(() => { fn.current = load; });
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    try {
      const d = await fn.current();
      if (n === seq.current) setData(d);
      setOffline(false);
    } catch { if (n === seq.current) setOffline(true); }
  }, []);
  const key = tables.join();
  useEffect(() => {
    const client = db();
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(t); t = setTimeout(reload, 150); };
    const channel = client.channel(`live-${key}-${Math.random()}`);
    for (const table of key.split(",")) channel.on("postgres_changes", { event: "*", schema: "public", table }, soon);
    channel.subscribe((s) => { if (s === "SUBSCRIBED") soon(); });
    soon();
    const every = setInterval(reload, 15000);
    const back = () => { if (document.visibilityState === "visible") soon(); };
    const lost = () => setOffline(true);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    window.addEventListener("offline", lost);
    return () => {
      clearTimeout(t); clearInterval(every); void client.removeChannel(channel);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back); window.removeEventListener("offline", lost);
    };
  }, [key, reload]);
  return { data, offline, reload };
}

/** Đồng hồ chạy mỗi 20 giây để hiển thị số phút chờ. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t); }, []);
  return now;
}
export const minutes = (since: string, now: number) => Math.max(0, Math.floor((now - Date.parse(since)) / 60000));

/** Kêu chuông khi có mã mới trong danh sách. Trình duyệt chỉ cho phát tiếng sau khi người dùng chạm màn hình. */
export function useChime(ids: string[] | null, muted = false) {
  const quiet = useRef(muted);
  useEffect(() => { quiet.current = muted; });
  const ctx = useRef<AudioContext | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const [ready, setReady] = useState(false);
  const ring = useCallback(() => {
    const c = ctx.current;
    if (!c || c.state !== "running" || quiet.current) return;
    [880, 1175].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + i * 0.18;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.35, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      o.connect(g).connect(c.destination);
      o.start(at); o.stop(at + 0.5);
    });
  }, []);
  useEffect(() => {
    const unlock = async () => {
      ctx.current ??= new AudioContext();
      if (ctx.current.state !== "running") await ctx.current.resume().catch(() => {});
      setReady(ctx.current.state === "running");
    };
    // Dùng click, không dùng pointerdown: dòng nhắc biến mất giữa lúc chạm sẽ làm nút xê dịch và mất cú bấm.
    window.addEventListener("click", unlock);
    return () => { window.removeEventListener("click", unlock); void ctx.current?.close(); ctx.current = null; };
  }, []);
  const key = ids?.join();
  useEffect(() => {
    if (key === undefined) return;
    const now = key ? key.split(",") : [];
    if (seen.current && now.some((i) => !seen.current!.has(i))) ring();
    seen.current = new Set([...(seen.current ?? []), ...now]);
  }, [key, ring]);
  return ready;
}
