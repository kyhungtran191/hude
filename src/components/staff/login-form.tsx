"use client";
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { home, type Role } from "@/lib/roles";
import { k } from "@/lib/i18n/core";
import { db } from "@/lib/supabase/browser";
import { useI18n } from "../i18n";
import { Field, useRun } from "../ui";

export function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const { run, busy } = useRun();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      void run(async () => {
        const { data, error } = await db().auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw new Error(error.code === "invalid_credentials" ? k("Email hoặc mật khẩu chưa đúng.") : error.status === 429 ? k("Thử quá nhiều lần. Đợi vài phút rồi đăng nhập lại.") : k("Chưa đăng nhập được. Kiểm tra mạng rồi thử lại."));
        const { data: me } = await db().from("staff").select("role").eq("id", data.user.id).eq("active", true).maybeSingle();
        if (!me) { await db().auth.signOut({ scope: "local" }); throw new Error(k("Tài khoản này đã ngừng hoạt động. Liên hệ chủ quán.")); }
        router.replace(home[me.role as Role]);
        router.refresh();
      });
    }}>
      <Field label={t("Email")}><input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <div className="relative">
        <Field label={t("Mật khẩu")}><input className="field pr-12" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button type="button" className="iconbtn absolute right-0 bottom-0 text-muted" aria-label={show ? t("Ẩn mật khẩu") : t("Hiện mật khẩu")} onClick={() => setShow(!show)}>{show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}</button>
      </div>
      <button className="btn btn-primary min-h-12 w-full" disabled={busy}>{busy ? t("Đang đăng nhập") : t("Đăng nhập")}</button>
      <p className="text-sm text-pretty text-muted">{t("Quên mật khẩu thì nhờ chủ quán đặt lại trong mục Nhân viên.")}</p>
    </form>
  );
}
