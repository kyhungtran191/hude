import { notFound } from "next/navigation";
import { Shell } from "@/components/staff/shell";
import { StationView } from "@/components/staff/station-view";
import { requireStaff } from "@/lib/auth";
import { k } from "@/lib/i18n/core";
import { pageMeta } from "@/lib/i18n/server";

export const generateMetadata = pageMeta(k("Quầy"), { robots: { index: false } });
export default async function StationPage({ params }: PageProps<"/station/[name]">) {
  const { name } = await params;
  if (name !== "bar" && name !== "kitchen") notFound();
  const me = await requireStaff("cashier", name);
  return <Shell me={me}><StationView key={name} station={name} /></Shell>;
}
