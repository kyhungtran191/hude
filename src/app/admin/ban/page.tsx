import { TablesAdmin } from "@/components/admin/tables-admin";
export default function Page() { return <TablesAdmin siteUrl={(process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "")} />; }
