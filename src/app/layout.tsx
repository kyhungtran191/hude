import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { I18nProvider } from "@/components/i18n";
import { ScrollbarAutohide } from "@/components/scrollbar-autohide";
import { Toaster } from "@/components/ui";
import { langs } from "@/lib/i18n/core";
import { getI18n } from "@/lib/i18n/server";
import "./globals.css";

// Archivo có chữ số rộng bằng nhau nên cột tiền thẳng hàng. Chữ Hán lấy font có sẵn trên máy.
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin", "vietnamese"] });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: { default: "HUDE Acoustic Bar", template: "%s | HUDE" }, description: t("Nhạc mộc và đồ uống. Xem lịch diễn, thực đơn và đặt bàn tại HUDE.") };
}
export const viewport: Viewport = { themeColor: "#111110" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { lang, dict } = await getI18n();
  return (
    <html lang={langs[lang].html} className={archivo.variable}>
      <body className="min-h-dvh">
        <I18nProvider lang={lang} dict={dict}><Toaster>{children}</Toaster></I18nProvider>
        <ScrollbarAutohide />
      </body>
    </html>
  );
}
