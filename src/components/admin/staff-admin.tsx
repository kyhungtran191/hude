"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { k } from "@/lib/i18n/core";
import { roleName, type Role } from "@/lib/roles";
import { db, must } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Select } from "../pickers";
import { Checkbox, Field, Group, Sheet, useRun, Wait } from "../ui";
import { Bar, Line } from "./frame";
import { SaveBar } from "./menu-admin";

type S = { id: string; name: string; role: Role; active: boolean };
const can: Record<Role, string> = { owner: k("Làm được mọi việc, xem doanh thu"), cashier: k("Phục vụ, thu tiền, giảm giá, chốt ca"), waiter: k("Mở bàn, gọi món, mang món, nhận đặt bàn"), bar: k("Chỉ màn hình quầy bar"), kitchen: k("Chỉ màn hình bếp"), stage: k("Chỉ danh sách bài hát") };

export function StaffAdmin({ me }: { me: string }) {
  const { t } = useI18n();
  const { data, offline, reload } = useLive(() => must<S[]>(db().from("staff").select("id,name,role,active").order("created_at")), ["tables"]);
  const [edit, setEdit] = useState<Partial<S> | null>(null);
  return (
    <>
      <Bar text={t("Mỗi người một tài khoản để biết ai đã hủy món, giảm giá hay thu tiền.")}><button className="btn btn-primary" onClick={() => setEdit({})}><Plus className="size-5" aria-hidden />{t("Thêm nhân viên")}</button></Bar>
      {!data ? <div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được nhân viên. Kiểm tra mạng rồi thử lại.")} className="grid gap-2" block="h-16" /></div>
        : <ul className="card divide-y divide-border overflow-hidden">{data.map((s) => <Line key={s.id} onClick={() => setEdit(s)}><span className={s.active ? "" : "text-muted"}><span className="font-medium">{s.name}</span>{s.id === me && ` (${t("bạn")})`}<span className="block text-sm text-muted">{s.active ? t(can[s.role]) : t("Đã khóa, không đăng nhập được")}</span></span><span className="shrink-0 text-muted">{t(roleName[s.role])}</span></Line>)}</ul>}
      {edit && <Form key={edit.id ?? "new"} init={edit} self={edit.id === me} onClose={() => setEdit(null)} reload={reload} />}
    </>
  );
}
function Form({ init, self, onClose, reload }: { init: Partial<S>; self: boolean; onClose: () => void; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const [f, setF] = useState({ name: init.name ?? "", role: init.role ?? ("waiter" as Role), active: init.active ?? true, email: "", password: "" });
  const save = async () => {
    if (await run(async () => {
      const body = init.id ? { id: init.id, name: f.name, role: f.role, active: f.active, password: f.password || undefined } : { email: f.email.trim(), password: f.password, name: f.name, role: f.role };
      const r = await fetch("/api/admin/staff", { method: init.id ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => { throw new Error(k("Mất kết nối. Kiểm tra mạng rồi thử lại.")); });
      if (!r.ok) throw new Error((await r.json()).error);
      await reload();
    }, t("Đã lưu nhân viên"))) onClose();
  };
  return (
    <Sheet open onClose={onClose} title={init.id ? init.name! : t("Thêm nhân viên")} footer={<SaveBar busy={busy} ok={!!f.name.trim() && (!!init.id || (!!f.email && f.password.length >= 8))} onSave={save} />}>
      <div className="grid gap-5">
        <Field label={t("Tên")}><input className="field" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        {!init.id && <Field label={t("Email đăng nhập")}><input className="field" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>}
        <Field label={init.id ? t("Mật khẩu mới (để trống nếu không đổi)") : t("Mật khẩu")} hint={t("Ít nhất 8 ký tự.")}><input className="field" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <Group label={t("Vai trò")} hint={t(can[f.role])}><Select label={t("Vai trò")} disabled={self} value={f.role} onChange={(role) => setF({ ...f, role })} options={(Object.keys(roleName) as Role[]).map((r) => ({ value: r, label: t(roleName[r]) }))} /></Group>
        {init.id && !self && <Checkbox label={t("Được đăng nhập")} checked={f.active} onChange={(active) => setF({ ...f, active })} />}
      </div>
    </Sheet>
  );
}
