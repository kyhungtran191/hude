"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { defaultOptions, toggleOption, unitPrice, type CartLine, type MenuItem } from "@/lib/domain/pricing";
import { useI18n } from "./i18n";
import { Field, Sheet, Stepper } from "./ui";

type Props = { onClose: () => void; onAdd: (line: Omit<CartLine, "key">) => void; /** Nhân viên luôn thấy tên tiếng Việt. */ staff?: boolean };

/** Chọn tùy chọn, ghi chú và số lượng cho một món. Dùng chung cho khách và nhân viên. */
export function ItemSheet({ item, ...rest }: { item: MenuItem | null } & Props) {
  return item && <Inner key={item.id} item={item} {...rest} />;
}

function Inner({ item, onClose, onAdd, staff }: { item: MenuItem } & Props) {
  const { t, vnd, tr } = useI18n();
  const name = (row: { name: string }) => (staff ? row.name : tr(row, "name"));
  const [picked, setPicked] = useState(() => defaultOptions(item));
  const [note, setNote] = useState("");
  const [qty, setQty] = useState(1);
  const missing = item.groups.find((g) => g.options.filter((o) => picked.includes(o.id)).length < g.min_select);
  return (
    <Sheet open title={name(item)} sub={staff ? item.description : tr(item, "description")} photo={item.image_url} onClose={onClose} footer={
      <div className="flex items-center gap-3">
        <Stepper value={qty} onChange={setQty} label={t("Số lượng")} />
        <button className="btn btn-accent min-h-13 flex-1 text-base" disabled={!!missing} onClick={() => { onAdd({ item, optionIds: picked, note, qty }); onClose(); }}>
          {missing ? t("Chọn {name}", { name: name(missing) }) : <span>{t("Thêm vào giỏ")} <span className="num">· {vnd(unitPrice(item, picked) * qty)}</span></span>}
        </button>
      </div>
    }>
      <div className="grid gap-5">
        {item.groups.map((g) => (
          <fieldset key={g.id} className="min-w-0">
            <legend className="mb-2 font-semibold">{name(g)}{g.max_select > 1 && <span className="font-normal text-muted"> ({t("tối đa {n}", { n: g.max_select })})</span>}</legend>
            {g.max_select === 1 ? (
              <div className="flex flex-wrap gap-2">
                {g.options.map((o) => <button key={o.id} type="button" className="chip" aria-pressed={picked.includes(o.id)} onClick={() => setPicked(toggleOption(g, picked, o.id))}>{name(o)}{o.price_delta > 0 && <span className="num font-normal">+{vnd(o.price_delta)}</span>}</button>)}
              </div>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {g.options.map((o) => {
                  const on = picked.includes(o.id);
                  return (
                    <li key={o.id}><button type="button" aria-pressed={on} className="flex min-h-12 w-full items-center gap-3 text-left" onClick={() => setPicked(toggleOption(g, picked, o.id))}>
                      <span className={`grid size-5 place-items-center rounded-md ${on ? "bg-primary text-primary-foreground" : "border border-border-strong"}`}>{on && <Check className="size-3.5 stroke-[3]" aria-hidden />}</span>
                      <span className="flex-1">{name(o)}</span>{o.price_delta > 0 && <span className="num text-muted">+{vnd(o.price_delta)}</span>}
                    </button></li>
                  );
                })}
              </ul>
            )}
          </fieldset>
        ))}
        <Field label={t("Ghi chú cho quầy")}><input className="field" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Ví dụ: để riêng chanh")} /></Field>
      </div>
    </Sheet>
  );
}
