import { GuestApp } from "@/components/guest/guest-app";
import { guestState } from "@/lib/guest";
import { k } from "@/lib/i18n/core";
import { pageMeta } from "@/lib/i18n/server";
import { getMenu, getShows, getVenue } from "@/lib/menu";

export const generateMetadata = pageMeta(k("Gọi món"), { robots: { index: false }, referrer: "no-referrer" });

export default async function TablePage({ params }: PageProps<"/t/[token]">) {
  const { token } = await params;
  const valid = /^[0-9a-f]{18}$/.test(token);
  const [menu, venue, state] = await Promise.all([getMenu(), getVenue(), valid ? guestState(token) : { phase: "invalid" as const }]);
  const invalid = state.phase === "invalid";
  // mã sai thì không gửi kèm mật khẩu wifi ra ngoài
  return <GuestApp token={token} menu={invalid ? [] : menu} venue={invalid ? { ...venue, wifi_name: "", wifi_password: "" } : venue} shows={await getShows(venue.day_cutoff_hour)} initial={state} />;
}
