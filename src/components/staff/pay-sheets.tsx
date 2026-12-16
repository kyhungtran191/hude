"use client";
import { TriangleAlert } from "lucide-react";
import QRCode from "qrcode";
import { useMemo, useRef, useState } from "react";
import { maxRedeem, normalizePhone } from "@/lib/domain/points";
import { rpc } from "@/lib/supabase/browser";
import type { FloorSession } from "@/lib/types";
import { uid } from "@/lib/uid";
import { billMemo, vietQR } from "@/lib/vietqr";
import { useI18n } from "../i18n";
import { Field, Group, Segments, Sheet, useRun } from "../ui";
import type { Bank } from "./floor-view";

type P = { session: FloorSession; onClose: () => void; reload: () => Promise<void> };

/** Mã QR vẽ bằng SVG, luôn nền trắng để máy quét đọc được. */
export function Qr({ text, className }: { text: string; className?: string }) {
  const { t } = useI18n();
  const { size, d } = useMemo(() => {
    const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
    let d = "";
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { size: m.size, d };
  }, [text]);
  return <svg viewBox={`-4 -4 ${size + 8} ${size + 8}`} className={className} shapeRendering="crispEdges" role="img" aria-label={t("Mã QR")}><rect x="-4" y="-4" width={size + 8} height={size + 8} fill="#fff" /><path d={d} fill="#000" /></svg>;
}

const digits = (s: string) => Number(s.replace(/\D/g, "").slice(0, 9)) || 0;
export function Money({ value, onChange, label, hint }: { value: number; onChange: (n: number) => void; label: string; hint?: string }) {
  const { lang } = useI18n();
  return <Field label={label} hint={hint}><input className="field num" inputMode="numeric" value={value ? new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US").format(value) : ""} placeholder="0" onChange={(e) => onChange(digits(e.target.value))} /></Field>;
}

export function PaySheet({ session: s, table, bank, unserved, onClose, reload }: P & { table: string; bank: Bank; unserved: number }) {
  const { t, vnd } = useI18n();
  const { run, busy } = useRun();
  const remaining = s.bill.total - s.bill.paid;
  const [method, setMethod] = useState<"cash" | "transfer">("cash");
  const [amount, setAmount] = useState(remaining);
  const [given, setGiven] = useState(0);
  const [base, setBase] = useState(remaining);
  const key = useRef("");
  if (base !== remaining) { setBase(remaining); setAmount(remaining); setGiven(0); } // bill đổi trong lúc đang thu
  const valid = amount > 0 && amount <= remaining;
  const hasBank = bank.bin && bank.account;
  const pay = async () => {
    key.current ||= uid();
    let closed = false;
    const ok = await run(async () => {
      closed = (await rpc<{ closed: boolean }>("take_payment", { p_session: s.id, p_method: method, p_amount: amount, p_expected: remaining, p_key: key.current })).closed;
    }, t("Đã thu {money}", { money: vnd(amount) }));
    key.current = "";
    await reload();
    if (ok && closed) onClose();
  };
  const split = [2, 3, 4].map((n) => [n, Math.ceil(remaining / n / 1000) * 1000] as const).filter(([, v]) => v < remaining);
  return (
    <Sheet open onClose={onClose} title={t("Thu tiền bàn {n}", { n: table })} footer={<button className="btn btn-primary min-h-13 w-full text-base" disabled={busy || !valid} onClick={pay}>{busy ? t("Đang ghi nhận") : t("Đã thu {money}", { money: vnd(amount) })}</button>}>
      <div className="grid gap-5">
        <p className="num text-4xl font-semibold">{vnd(remaining)}</p>
        {unserved > 0 && <p className="flex items-start gap-2 rounded-xl bg-accent-soft px-3.5 py-3 font-medium text-pretty text-accent-ink"><TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{t("Còn {n} món chưa mang ra. Hỏi khách trước khi thu.", { n: unserved })}</p>}
        <Segments label={t("Cách trả tiền")} value={method} onChange={setMethod} options={[{ value: "cash", label: t("Tiền mặt") }, { value: "transfer", label: t("Chuyển khoản") }]} />
        <div>
          <Money label={t("Thu lần này")} value={amount} onChange={setAmount} hint={amount > remaining ? t("Lớn hơn số còn lại của bill.") : amount < remaining && amount > 0 ? t("Sau lần này còn {money}.", { money: vnd(remaining - amount) }) : undefined} />
          {split.length > 0 && <div className="mt-2 flex flex-wrap gap-2"><button className="chip" aria-pressed={amount === remaining} onClick={() => setAmount(remaining)}>{t("Trả hết")}</button>{split.map(([n, v]) => <button key={n} className="chip" aria-pressed={amount === v} onClick={() => setAmount(v)}>{t("Chia {n}", { n })} <span className="num font-normal">{vnd(v)}</span></button>)}</div>}
        </div>
        {method === "cash" ? (
          <div>
            <Money label={t("Khách đưa (không bắt buộc)")} value={given} onChange={setGiven} />
            {given >= amount && amount > 0 && <p className="mt-2 text-lg">{t("Thối lại")} <strong className="num font-semibold">{vnd(given - amount)}</strong></p>}
            {given > 0 && given < amount && <p className="mt-2 text-danger">{t("Còn thiếu {money}.", { money: vnd(amount - given) })}</p>}
          </div>
        ) : hasBank && valid ? (
          <div className="grid justify-items-center gap-1 text-center">
            <Qr text={vietQR({ bin: bank.bin, account: bank.account, amount, memo: billMemo(s.bill_no) })} className="mb-2 w-64 rounded-xl" />
            <p className="font-semibold">{bank.holder}</p>
            <p className="text-muted">{bank.name} {bank.account}, {t("nội dung {memo}", { memo: billMemo(s.bill_no) })}</p>
            <p className="mt-1 text-pretty">{t("Kiểm tra tiền đã vào tài khoản rồi mới bấm Đã thu.")}</p>
          </div>
        ) : <p className="text-pretty text-danger">{hasBank ? t("Nhập số tiền hợp lệ để tạo mã.") : t("Chưa có tài khoản nhận tiền. Chủ quán nhập trong Quản lý, mục Cài đặt.")}</p>}
      </div>
    </Sheet>
  );
}

export function DiscountSheet({ session: s, onClose, reload }: P) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const [percent, setPercent] = useState(s.discount_percent);
  const [amount, setAmount] = useState(s.discount_amount);
  const [reason, setReason] = useState(s.discount_reason);
  const save = async (p: number, a: number, r: string) => { if (await run(async () => { await rpc("set_discount", { p_session: s.id, p_percent: p, p_amount: a, p_reason: r }); await reload(); }, p || a ? t("Đã giảm giá") : t("Đã bỏ giảm giá"))) onClose(); };
  return (
    <Sheet open onClose={onClose} title={t("Giảm giá")} footer={<div className="flex gap-2">{(s.discount_percent > 0 || s.discount_amount > 0) && <button className="btn btn-danger" disabled={busy} onClick={() => save(0, 0, "")}>{t("Bỏ giảm giá")}</button>}<button className="btn btn-primary min-h-12 flex-1" disabled={busy || (!percent && !amount) || !reason.trim()} onClick={() => save(percent, amount, reason)}>{t("Áp dụng")}</button></div>}>
      <div className="grid gap-5">
        <Group label={t("Theo phần trăm")}><div className="flex flex-wrap gap-2">{[0, 5, 10, 15, 20, 50, 100].map((p) => <button key={p} aria-pressed={percent === p} className="chip num" onClick={() => setPercent(p)}>{p}%</button>)}</div></Group>
        <Money label={t("Giảm thêm số tiền")} value={amount} onChange={setAmount} />
        <Field label={t("Lý do (bắt buộc)")}><input className="field" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("Ví dụ: khách quen, món ra chậm")} /></Field>
      </div>
    </Sheet>
  );
}

export function CustomerSheet({ session: s, pointValue, onClose, reload }: P & { pointValue: number }) {
  const { t, vnd } = useI18n();
  const { run, busy } = useRun();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [points, setPoints] = useState(s.points_to_redeem);
  const act = (fn: string, args: Record<string, unknown>, done: string) => run(async () => { await rpc(fn, args); await reload(); }, done);
  if (!s.customer) {
    const p = normalizePhone(phone);
    return (
      <Sheet open onClose={onClose} title={t("Khách thân thiết")} footer={<button className="btn btn-primary min-h-12 w-full" disabled={busy || !p} onClick={() => act("link_customer", { p_session: s.id, p_phone: p, p_name: name }, t("Đã gắn khách vào bill"))}>{t("Gắn vào bill")}</button>}>
        <div className="grid gap-5"><Field label={t("Số điện thoại")} hint={t("Số chưa có thẻ sẽ được tạo mới.")}><input className="field num" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field><Field label={t("Tên (nếu là khách mới)")}><input className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field></div>
      </Sheet>
    );
  }
  const max = maxRedeem(s.customer.points, s.bill.total + s.bill.points_discount - s.bill.paid, pointValue);
  const off = t("Không đổi điểm");
  return (
    <Sheet open onClose={onClose} title={s.customer.name || t("Khách thân thiết")} sub={`${s.customer.phone}, ${t("{n} điểm", { n: s.customer.points })}`} footer={<button className="btn btn-primary min-h-12 w-full" disabled={busy || points > max} onClick={async () => { if (await act("redeem_points", { p_session: s.id, p_points: points }, points ? t("Đã đổi {n} điểm", { n: points }) : off)) onClose(); }}>{points ? t("Đổi {n} điểm, giảm {money}", { n: points, money: vnd(points * pointValue) }) : off}</button>}>
      <Money label={t("Số điểm muốn đổi")} value={points} onChange={setPoints} hint={t("Bill này đổi được tối đa {n} điểm.", { n: max })} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><button className="btn btn-outline" disabled={!max} onClick={() => setPoints(max)}>{t("Đổi tối đa")}</button><button className="link text-danger" disabled={busy} onClick={() => act("link_customer", { p_session: s.id, p_phone: null, p_name: "" }, t("Đã gỡ khách khỏi bill"))}>{t("Gỡ khách khỏi bill")}</button></div>
    </Sheet>
  );
}
