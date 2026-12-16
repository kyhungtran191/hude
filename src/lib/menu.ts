import "server-only";
import type { Category, OptionGroup } from "./domain/pricing";
import { businessDate } from "./domain/business-day";
import type { Tr } from "./i18n/core";
import { admin } from "./supabase/admin";

export type Show = { id: string; title: string; performer: string; description: string; tr?: Tr; starts_at: string };
export type Venue = { venue_name: string; address: string; phone: string; open_hours: string; wifi_name: string; wifi_password: string; song_limit: number; vnd_per_point: number; point_value: number; day_cutoff_hour: number };

export async function getMenu(): Promise<Category[]> {
  const { data, error } = await admin.from("categories")
    .select("id,name,tr,menu_items(id,category_id,name,description,tr,price,station,image_url,available,sort,item_option_groups(option_groups(id,name,tr,min_select,max_select,sort,options(id,group_id,name,tr,price_delta,sort))))")
    .eq("active", true).eq("menu_items.active", true).order("sort");
  if (error) throw error;
  const bySort = (a: { sort: number }, b: { sort: number }) => a.sort - b.sort;
  return data.map((c) => ({
    id: c.id, name: c.name, tr: c.tr,
    items: [...c.menu_items].sort(bySort).map(({ item_option_groups, ...i }) => ({
      ...i,
      groups: (item_option_groups.map((g) => g.option_groups) as unknown as OptionGroup[])
        .map((g) => ({ ...g, options: [...g.options].sort(bySort) })).sort(bySort),
    })),
  })).filter((c) => c.items.length) as Category[];
}

export async function getVenue(): Promise<Venue> {
  const { data, error } = await admin.from("settings")
    .select("venue_name,address,phone,open_hours,wifi_name,wifi_password,song_limit,vnd_per_point,point_value,day_cutoff_hour").single();
  if (error) throw error;
  return data;
}

/** Lịch diễn từ đêm nay trở đi. */
export async function getShows(cutoff: number): Promise<Show[]> {
  const tonight = new Date(`${businessDate(new Date(), cutoff)}T${String(cutoff).padStart(2, "0")}:00:00+07:00`);
  const { data, error } = await admin.from("shows").select("id,title,performer,description,tr,starts_at")
    .eq("published", true).gte("starts_at", tonight.toISOString()).order("starts_at").limit(12);
  if (error) throw error;
  return data;
}
