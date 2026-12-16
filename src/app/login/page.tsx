import { redirect } from "next/navigation";
import { LangMenu } from "@/components/i18n";
import { Logo } from "@/components/logo";
import { LoginForm } from "@/components/staff/login-form";
import { currentStaff } from "@/lib/auth";
import { k } from "@/lib/i18n/core";
import { getI18n, pageMeta } from "@/lib/i18n/server";
import { home } from "@/lib/roles";

export const generateMetadata = pageMeta(k("Nhân viên đăng nhập"), { robots: { index: false } });

export default async function LoginPage() {
  const me = await currentStaff();
  if (me) redirect(home[me.role]);
  const { t } = await getI18n();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end p-3"><LangMenu /></header>
      <main className="mx-auto grid w-full max-w-[26rem] flex-1 content-center gap-6 px-5 pb-24">
        <Logo className="h-12 w-auto" />
        <h1 className="text-2xl font-semibold">{t("Nhân viên đăng nhập")}</h1>
        <LoginForm />
      </main>
    </div>
  );
}
