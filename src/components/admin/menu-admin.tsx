"use client";
import { ImagePlus, Martini, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { k, type Tr } from "@/lib/i18n/core";
import { db, must } from "@/lib/supabase/browser";
import { uid } from "@/lib/uid";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Select } from "../pickers";
import { Money } from "../staff/pay-sheets";
import { Checkbox, Empty, Field, Group as Box, Segments, Sheet, useConfirm, useRun, Wait } from "../ui";
import { Bar, Line } from "./frame";
import { cleanTr, setTr, Translations } from "./translations";

type Cat = { id: string; name: string; sort: number; active: boolean; tr: Tr };
type Item = { id: string; category_id: string; name: string; description: string; price: number; station: "bar" | "kitchen"; image_url: string | null; available: boolean; active: boolean; sort: number; tr: Tr; item_option_groups: { group_id: string }[] };
type Opt = { id: string; group_id: string; name: string; price_delta: number; sort: number; tr: Tr };
type Group = { id: string; name: string; min_select: number; max_select: number; sort: number; tr: Tr; options: Opt[] };
type Data = { cats: Cat[]; items: Item[]; groups: Group[] };
const next = (l: { sort: number }[]) => Math.max(0, ...l.map((x) => x.sort)) + 1;

export function MenuAdmin() {
  const { t, vnd } = useI18n();
  const { data, offline, reload } = useLive<Data>(async () => {
    const [cats, items, groups] = await Promise.all([
      must<Cat[]>(db().from("categories").select().order("sort")),
      must<Item[]>(db().from("menu_items").select("*,item_option_groups(group_id)").order("sort")),
      must<Group[]>(db().from("option_groups").select("*,options(*)").order("sort")),
    ]);
    return { cats, items, groups: groups.map((g) => ({ ...g, options: g.options.sort((a, b) => a.sort - b.sort) })) };
  }, ["menu_items"]);
  const [item, setItem] = useState<Partial<Item> | null>(null);
  const [cat, setCat] = useState<Partial<Cat> | null>(null);
  const [group, setGroup] = useState<Partial<Group> | null>(null);
  if (!data) return <div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được thực đơn. Kiểm tra mạng rồi thử lại.")} className="grid gap-3" block="h-40" n={3} /></div>;
  const missing = data.items.filter((i) => i.active && (!i.tr?.en?.name || !i.tr?.hk?.name)).length;
  return (
    <>
      <Bar text={missing > 0 ? t("{n} món chưa có tên tiếng Anh hoặc tiếng Quảng Đông. Khách chọn ngôn ngữ đó sẽ thấy tên tiếng Việt.", { n: missing }) : t("Giá và tên mới áp dụng cho đơn gọi sau khi lưu.")}><button className="btn btn-outline" onClick={() => setCat({})}>{t("Thêm nhóm món")}</button><button className="btn btn-primary" disabled={!data.cats.length} onClick={() => setItem({ category_id: data.cats[0].id })}><Plus className="size-5" aria-hidden />{t("Thêm món")}</button></Bar>
      {!data.cats.length && <div className="card"><Empty icon={Martini}>{t("Chưa có thực đơn. Thêm nhóm món trước, rồi thêm món vào nhóm.")}</Empty></div>}
      <div className="grid gap-6">
        {data.cats.map((c) => (
          <section key={c.id}>
            <div className="mb-1 flex items-center gap-1"><h2 className={`text-lg font-semibold ${c.active ? "" : "text-muted"}`}>{c.name}{!c.active && ` (${t("đang ẩn")})`}</h2><button className="iconbtn text-muted" aria-label={t("Sửa nhóm {name}", { name: c.name })} onClick={() => setCat(c)}><Pencil className="size-4" aria-hidden /></button></div>
            <ul className="card divide-y divide-border overflow-hidden">{data.items.filter((i) => i.category_id === c.id).map((i) => (
              <Line key={i.id} onClick={() => setItem(i)}>
                <span className="flex min-w-0 items-center gap-3">
                  {i.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.image_url} alt="" loading="lazy" className={`size-11 shrink-0 rounded-lg object-cover ${i.active ? "" : "opacity-50"}`} />
                  ) : <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-sunken text-muted"><Martini className="size-5" aria-hidden /></span>}
                  <span className={`min-w-0 ${i.active ? "" : "text-muted"}`}><span className="font-medium text-pretty">{i.name}</span>{!i.active ? ` (${t("đang ẩn")})` : !i.available && <span className="text-danger"> {t("đang báo hết")}</span>}<span className="block text-sm text-pretty text-muted">{[i.station === "bar" ? t("Quầy bar") : t("Bếp"), ...data.groups.filter((g) => i.item_option_groups.some((x) => x.group_id === g.id)).map((g) => g.name)].join(", ")}</span></span>
                </span>
                <span className="num font-medium">{vnd(i.price)}</span>
              </Line>))}
              {!data.items.some((i) => i.category_id === c.id) && <li className="px-5 py-4 text-muted">{t("Nhóm này chưa có món.")}</li>}</ul>
          </section>
        ))}
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">{t("Nhóm tùy chọn")}</h2><p className="text-sm text-muted">{t("Ví dụ: đá, độ ngọt, topping. Một nhóm dùng được cho nhiều món.")}</p></div><button className="btn btn-outline" onClick={() => setGroup({ options: [] })}>{t("Thêm nhóm tùy chọn")}</button></div>
          {data.groups.length > 0 && <ul className="card divide-y divide-border overflow-hidden">{data.groups.map((g) => <Line key={g.id} onClick={() => setGroup(g)}><span><span className="font-medium">{g.name}</span><span className="block text-sm text-pretty text-muted">{g.options.map((o) => o.name + (o.price_delta ? ` +${vnd(o.price_delta)}` : "")).join(", ") || t("Chưa có lựa chọn")}</span></span></Line>)}</ul>}
        </section>
      </div>
      {item && <ItemForm key={item.id ?? "new"} init={item} data={data} onClose={() => setItem(null)} reload={reload} />}
      {cat && <CatForm key={cat.id ?? "new"} init={cat} data={data} onClose={() => setCat(null)} reload={reload} />}
      {group && <GroupForm key={group.id ?? "new"} init={group} data={data} onClose={() => setGroup(null)} reload={reload} />}
    </>
  );
}

type F<T> = { init: Partial<T>; data: Data; onClose: () => void; reload: () => Promise<void> };
export function SaveBar({ busy, ok, onSave, onDelete }: { busy: boolean; ok: boolean; onSave: () => void; onDelete?: () => void }) {
  const { t } = useI18n();
  return <div className="flex gap-2">{onDelete && <button className="btn btn-danger min-h-12" disabled={busy} onClick={onDelete}>{t("Xóa")}</button>}<button className="btn btn-primary min-h-12 flex-1" disabled={busy || !ok} onClick={onSave}>{t("Lưu")}</button></div>;
}

function ItemForm({ init, data, onClose, reload }: F<Item>) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const ask = useConfirm();
  const [f, setF] = useState({ category_id: init.category_id!, name: init.name ?? "", description: init.description ?? "", price: init.price ?? 0, station: init.station ?? "bar" as const, image_url: init.image_url ?? null, active: init.active ?? true, sort: init.sort ?? 0, tr: init.tr ?? {} as Tr });
  const [groups, setGroups] = useState(init.item_option_groups?.map((g) => g.group_id) ?? []);
  const set = <K extends keyof typeof f>(key: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [key]: v }));
  const upload = (file?: File) => file && run(async () => {
    if (file.size > 5 * 1024 * 1024) throw new Error(k("Ảnh tối đa 5 MB. Chọn ảnh nhỏ hơn."));
    const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
    if (!ext) throw new Error(k("Chọn ảnh JPG, PNG hoặc WebP."));
    const path = `${uid()}.${ext}`;
    const { error } = await db().storage.from("menu").upload(path, file, { contentType: file.type });
    if (error) throw new Error(k("Chưa tải ảnh lên được. Thử lại."));
    set("image_url", db().storage.from("menu").getPublicUrl(path).data.publicUrl);
  });
  const save = async () => {
    const row = { ...f, name: f.name.trim(), tr: cleanTr(f.tr), sort: init.id ? f.sort : next(data.items.filter((i) => i.category_id === f.category_id)) };
    if (await run(async () => {
      const [{ id }] = await must<{ id: string }[]>(init.id ? db().from("menu_items").update(row).eq("id", init.id).select("id") : db().from("menu_items").insert(row).select("id"));
      const had = init.item_option_groups?.map((g) => g.group_id) ?? [];
      const gone = had.filter((g) => !groups.includes(g)), added = groups.filter((g) => !had.includes(g));
      if (gone.length) await must(db().from("item_option_groups").delete().eq("item_id", id).in("group_id", gone));
      if (added.length) await must(db().from("item_option_groups").insert(added.map((group_id) => ({ item_id: id, group_id }))));
      await reload();
    }, t("Đã lưu món"))) onClose();
  };
  const del = async () => { if (await ask({ title: t("Xóa {name}?", { name: init.name! }), body: t("Bill cũ vẫn giữ nguyên."), yes: t("Xóa món") }) && await run(async () => { await must(db().from("menu_items").delete().eq("id", init.id!)); await reload(); }, t("Đã xóa món"))) onClose(); };
  return (
    <Sheet open onClose={onClose} title={init.id ? t("Sửa món") : t("Thêm món")} footer={<SaveBar busy={busy} ok={!!f.name.trim()} onSave={save} onDelete={init.id ? del : undefined} />}>
      <div className="grid gap-5">
        <Field label={t("Tên món")}><input className="field" maxLength={80} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label={t("Mô tả")}><input className="field" maxLength={200} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder={t("Thành phần hoặc hương vị")} /></Field>
        <Translations tr={f.tr} onChange={(tr) => set("tr", tr)} fields={[{ key: "name", label: t("Tên món"), max: 80 }, { key: "description", label: t("Mô tả"), max: 200 }]} />
        <Money label={t("Giá")} value={f.price} onChange={(v) => set("price", v)} />
        <Box label={t("Nơi làm")}><Segments label={t("Nơi làm")} value={f.station} onChange={(v) => set("station", v)} options={[{ value: "bar", label: t("Quầy bar") }, { value: "kitchen", label: t("Bếp") }]} /></Box>
        <div className="grid grid-cols-[1fr_7rem] gap-3"><Box label={t("Nhóm")}><Select label={t("Nhóm")} value={f.category_id} onChange={(v) => set("category_id", v)} options={data.cats.map((c) => ({ value: c.id, label: c.name }))} /></Box><Field label={t("Thứ tự")}><input className="field num" type="number" value={f.sort} onChange={(e) => set("sort", Number(e.target.value))} /></Field></div>
        <Box label={t("Ảnh")} hint={t("JPG, PNG hoặc WebP, tối đa 5 MB.")}>
          <div className="flex items-center gap-3">
            {f.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.image_url} alt="" className="h-20 w-28 rounded-xl object-cover" />
            )}
            <label className="btn btn-outline has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground"><ImagePlus className="size-5" aria-hidden />{f.image_url ? t("Đổi ảnh") : t("Chọn ảnh")}<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} /></label>
            {f.image_url && <button className="iconbtn text-danger" aria-label={t("Bỏ ảnh")} onClick={() => set("image_url", null)}><Trash2 className="size-5" aria-hidden /></button>}
          </div>
        </Box>
        {data.groups.length > 0 && <Box label={t("Tùy chọn của món")}>{data.groups.map((g) => <Checkbox key={g.id} label={g.name} checked={groups.includes(g.id)} onChange={(v) => setGroups((x) => (v ? [...x, g.id] : x.filter((i) => i !== g.id)))} />)}</Box>}
        <Checkbox label={t("Hiện trên thực đơn")} checked={f.active} onChange={(v) => set("active", v)} />
      </div>
    </Sheet>
  );
}

function CatForm({ init, data, onClose, reload }: F<Cat>) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const [f, setF] = useState({ name: init.name ?? "", sort: init.sort ?? next(data.cats), active: init.active ?? true, tr: init.tr ?? {} as Tr });
  const empty = !data.items.some((i) => i.category_id === init.id);
  const save = async () => { const row = { ...f, name: f.name.trim(), tr: cleanTr(f.tr) }; if (await run(async () => { await must(init.id ? db().from("categories").update(row).eq("id", init.id) : db().from("categories").insert(row)); await reload(); }, t("Đã lưu nhóm món"))) onClose(); };
  const del = async () => { if (await run(async () => { await must(db().from("categories").delete().eq("id", init.id!)); await reload(); }, t("Đã xóa nhóm món"))) onClose(); };
  return (
    <Sheet open onClose={onClose} title={init.id ? t("Sửa nhóm món") : t("Thêm nhóm món")} footer={<SaveBar busy={busy} ok={!!f.name.trim()} onSave={save} onDelete={init.id && empty ? del : undefined} />}>
      <div className="grid gap-5">
        <div className="grid grid-cols-[1fr_7rem] gap-3"><Field label={t("Tên nhóm")}><input className="field" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label={t("Thứ tự")}><input className="field num" type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) })} /></Field></div>
        <Translations tr={f.tr} onChange={(tr) => setF({ ...f, tr })} fields={[{ key: "name", label: t("Tên nhóm"), max: 60 }]} />
        <Checkbox label={t("Hiện trên thực đơn")} checked={f.active} onChange={(active) => setF({ ...f, active })} />
      </div>
    </Sheet>
  );
}

function GroupForm({ init, data, onClose, reload }: F<Group>) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const ask = useConfirm();
  const [f, setF] = useState({ name: init.name ?? "", min_select: init.min_select ?? 1, max_select: init.max_select ?? 1, tr: init.tr ?? {} as Tr });
  const [opts, setOpts] = useState<{ id?: string; name: string; price_delta: number; tr?: Tr }[]>(init.options?.length ? init.options : [{ name: "", price_delta: 0 }]);
  const real = opts.filter((o) => o.name.trim());
  const ok = !!f.name.trim() && real.length > 0 && f.max_select >= Math.max(1, f.min_select) && real.length >= f.min_select;
  const edit = (i: number, patch: Partial<(typeof opts)[number]>) => setOpts(opts.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const save = async () => {
    const row = { ...f, name: f.name.trim(), tr: cleanTr(f.tr) };
    if (await run(async () => {
      const id = init.id ?? (await must<{ id: string }[]>(db().from("option_groups").insert({ ...row, sort: next(data.groups) }).select("id")))[0].id;
      if (init.id) await must(db().from("option_groups").update(row).eq("id", id));
      const gone = init.options?.filter((o) => !real.some((r) => r.id === o.id)).map((o) => o.id) ?? [];
      if (gone.length) await must(db().from("options").delete().in("id", gone));
      await must(db().from("options").upsert(real.map((o, i) => ({ id: o.id ?? uid(), group_id: id, name: o.name.trim(), price_delta: o.price_delta, sort: i + 1, tr: cleanTr(o.tr) }))));
      await reload();
    }, t("Đã lưu nhóm tùy chọn"))) onClose();
  };
  const del = async () => { if (await ask({ title: t("Xóa nhóm {name}?", { name: init.name! }), body: t("Nhóm này sẽ biến mất khỏi mọi món đang dùng nó."), yes: t("Xóa nhóm") }) && await run(async () => { await must(db().from("option_groups").delete().eq("id", init.id!)); await reload(); }, t("Đã xóa nhóm tùy chọn"))) onClose(); };
  return (
    <Sheet open onClose={onClose} title={init.id ? t("Sửa nhóm tùy chọn") : t("Thêm nhóm tùy chọn")} footer={<SaveBar busy={busy} ok={ok} onSave={save} onDelete={init.id ? del : undefined} />}>
      <div className="grid gap-5">
        <Field label={t("Tên nhóm")}><input className="field" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Translations tr={f.tr} onChange={(tr) => setF({ ...f, tr })} fields={[{ key: "name", label: t("Tên nhóm"), max: 60 }]} />
        <div className="grid grid-cols-2 gap-3"><Field label={t("Chọn ít nhất")} hint={t("0 là không bắt buộc")}><input className="field num" type="number" min={0} value={f.min_select} onChange={(e) => setF({ ...f, min_select: Math.max(0, Number(e.target.value)) })} /></Field><Field label={t("Chọn nhiều nhất")}><input className="field num" type="number" min={1} value={f.max_select} onChange={(e) => setF({ ...f, max_select: Math.max(1, Number(e.target.value)) })} /></Field></div>
        <Box label={t("Các lựa chọn và giá cộng thêm")}>
          <ul className="divide-y divide-border border-y border-border">
            {opts.map((o, i) => (
              <li key={i} className="grid grid-cols-[1fr_7.5rem_2.75rem] gap-2 py-3">
                <input className="field" aria-label={t("Lựa chọn {n}", { n: i + 1 })} placeholder={t("Lựa chọn {n}", { n: i + 1 })} maxLength={60} value={o.name} onChange={(e) => edit(i, { name: e.target.value })} />
                <input className="field num" aria-label={t("Cộng thêm, lựa chọn {n}", { n: i + 1 })} inputMode="numeric" placeholder="+0" value={o.price_delta || ""} onChange={(e) => edit(i, { price_delta: Number(e.target.value.replace(/\D/g, "").slice(0, 8)) })} />
                <button className="iconbtn text-danger" aria-label={t("Xóa lựa chọn {n}", { n: i + 1 })} onClick={() => setOpts(opts.filter((_, j) => j !== i))}><Trash2 className="size-5" aria-hidden /></button>
                <div className="col-span-3 grid grid-cols-2 gap-2">
                  <input className="field" lang="en" aria-label={`${t("Lựa chọn {n}", { n: i + 1 })}, English`} placeholder="English" maxLength={60} value={o.tr?.en?.name ?? ""} onChange={(e) => edit(i, { tr: setTr(o.tr, "en", "name", e.target.value) })} />
                  <input className="field" lang="zh-HK" aria-label={`${t("Lựa chọn {n}", { n: i + 1 })}, 繁體中文`} placeholder="繁體中文" maxLength={60} value={o.tr?.hk?.name ?? ""} onChange={(e) => edit(i, { tr: setTr(o.tr, "hk", "name", e.target.value) })} />
                </div>
              </li>
            ))}
          </ul>
          <button className="btn btn-outline mt-3" onClick={() => setOpts([...opts, { name: "", price_delta: 0 }])}><Plus className="size-5" aria-hidden />{t("Thêm lựa chọn")}</button>
        </Box>
      </div>
    </Sheet>
  );
}
