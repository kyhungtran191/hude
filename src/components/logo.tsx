const GLASS = [
  "M276 406C287 385 303 374 327 374H587C605 374 618 369 627 359C621 383 607 394 585 394H327C308 394 291 398 276 406Z",
  "M256 685C265 669 280 660 301 660H604C619 660 631 657 639 651C634 675 621 685 601 685Z",
];
const STRUTS = ["M413 388L343 486L438 555", "M442 424L532 426C555 427 566 437 566 456C566 469 561 479 552 486L464 555", "M438 576L355 663", "M464 576L546 663"];
const LIQUID = "M371 486C398 470 422 473 450 482C478 491 502 489 529 478L454 543V579A3.5 3.5 0 0 1 447 579V543Z";
const PILE = "M388 653C418 650 432 624 450.5 623C469 624 483 650 513 653Z";

function Frame() {
  return (
    <>
      {GLASS.map((d) => <path key={d} d={d} fill="currentColor" />)}
      {STRUTS.map((d) => <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth={19} strokeLinecap="round" strokeLinejoin="round" />)}
    </>
  );
}

export function Logo({ className, liquid = "var(--accent)" }: { className?: string; liquid?: string }) {
  return (
    <svg viewBox="250 353 395 338" className={className} role="img" aria-label="HUDE">
      <Frame />
      <g fill={liquid}>
        <path d={LIQUID} /><path d={PILE} />
        <circle cx="450.5" cy="595" r="4.3" /><circle cx="450.5" cy="608.5" r="4.3" />
      </g>
    </svg>
  );
}

/** Đồng hồ cát của HUDE: ly trên cạn dần khi món được làm và mang ra. p từ 0 đến 1. */
export function Hourglass({ p, className }: { p: number; className?: string }) {
  const level = p * 66;
  const flowing = p > 0 && p < 1;
  return (
    <svg viewBox="250 353 395 338" className={className} aria-hidden="true">
      <Frame />
      <defs>
        <clipPath id="hg-top"><path d="M371 470H529V478L450.5 546L371 486Z" /></clipPath>
        <clipPath id="hg-bottom"><path d="M450.5 590L514 653H387Z" /></clipPath>
      </defs>
      <g fill="var(--accent)">
        <g clipPath="url(#hg-top)">
          <path className="hg-move" style={{ transform: `translateY(${level}px)` }} d="M340 486C398 470 422 473 450 482C478 491 502 489 560 476V620H340Z" />
        </g>
        <g clipPath="url(#hg-bottom)">
          <path className="hg-move" style={{ transform: `translateY(${(1 - p) * 56}px)` }} d="M340 625C400 622 432 600 450.5 599C469 600 500 622 560 625V760H340Z" />
        </g>
        {flowing && (
          <g className="hg-drip">
            <rect x="447" y="543" width="7" height="38" rx="3.5" />
            <circle cx="450.5" cy="595" r="4.3" />
          </g>
        )}
      </g>
    </svg>
  );
}
