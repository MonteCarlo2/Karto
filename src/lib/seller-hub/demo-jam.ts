import { DAY, searchPeriods, searchSummary, type JamReport, type SearchMetrics } from "./jam";
import type { SellerCatalogSnapshot, SellerSearchText } from "./types";

export type DemoMode = "active" | "archive" | "off";
export function demoMode(value: unknown): DemoMode {
  return value === "active" || value === "archive" ? value : "off";
}

const positions = [6, 17, 44, 9, 68, 121, 81, 23, 108, 4, 13, 58, 32, 96, 146];
const prior = [14, 21, 43, 8, 45, 94, 83, 24, 109, 5, 17, 54, 38, 98, 139];
const terms = [
  ["рюкзак для ноутбука", "городской рюкзак"],
  ["соевая свеча инжир", "ароматическая свеча"],
  ["рюкзак графит", "рюкзак для города"],
  ["кашпо керамическое", "горшок для комнатных растений"],
  ["свеча кедр", "свеча в стекле"],
];

function metrics(i: number, ago: number): SearchMetrics {
  const delta = Math.sin((i+ago)*1.4) * 4;
  const position = Math.max(1, Math.round(ago === 0 ? positions[i]! : ago === 7 ? prior[i]! :
    positions[i]! + (prior[i]! - positions[i]!) * Math.min(ago/7,1) + delta));
  const visibility = Math.max(4, Math.round(96-position*.61));
  const opens = Math.round(14 + visibility * (i===7 && !ago ? 3.4 : 2.1) + delta);
  const carts = Math.round(opens * .22);
  return { position, visibility, opens, carts, orders: i===7 ? 5 : Math.round(carts * .23) };
}

export function demoSearchDays(phrases: SellerSearchText[], end: string) {
  return phrases.map(p => ({
    text:p.text,
    days:[-2,1,-1,3,0,-1,0].map((shift,i)=>({
      dt:new Date(Date.parse(end)-(6-i)*DAY).toISOString().slice(0,10),
      avgPosition:(p.avgPosition ?? 3)+shift,
      orders:Math.floor((p.orders??0)/7)+( (i*3)%7 < (p.orders??0)%7 ? 1 : 0),
    })),
  }));
}

// Only used by the isolated demo cabinet and its guest chat.
export function withDemoJam(base: SellerCatalogSnapshot, mode: DemoMode, now: number): SellerCatalogSnapshot {
  const loadedAt = new Date(now).toISOString();
  if (mode === "off") return {...base, jamReport:undefined, jam:{
    status:"ok", loadedAt, active:false, state:"never", since:null, till:null,
  }};
  const active = mode === "active";
  const till = new Date(now + (active ? 18 : -3)*DAY).toISOString();
  const at = active ? now : Date.parse(till)-3600000;
  const periods = searchPeriods(at);
  const rows: JamReport["rows"] = {};
  base.items.forEach((item,i) => {
    if (i >= positions.length) return;
    const nmId=item.externalId;
    const row=metrics(i,0), previous=metrics(i,7);
    const phrases=terms[Math.floor(i/3)]!.map((term,j)=>{
      const openCard=Math.round(row.opens! * (j ? .26 : .56));
      const addToCart=Math.round(openCard*.22);
      const orders=Math.floor(row.orders! * (j ? .32 : .66));
      return {nmId,text:j ? term : term+" "+item.title.split(", ").at(-1),
        frequency:openCard*(j?48:15),avgPosition:row.position!+(j?9:-1),
        avgPositionDynamics:previous.position!-row.position!,openCard,addToCart,orders,
        openToCart:Math.round(addToCart*100/openCard),cartToOrder:Math.round(orders*100/addToCart),
        visibility:Math.max(1,row.visibility!-(j?7:0))};
    });
    rows[nmId]={...row,previous,phrases};
  });
  const history=Array.from({length:14},(_,i)=>{
    const ago=13-i;
    return {date:searchPeriods(at-ago*DAY).period.end,
      ...searchSummary(Object.fromEntries(Object.keys(rows).map((id,k)=>[id,metrics(k,ago)])))};
  });
  return {...base,jam:{status:"ok",loadedAt,active,state:active?"active":"inactive",
    since:new Date(now-40*DAY).toISOString(),till},
    jamReport:{...periods,updated:new Date(at).toISOString(),expires:till,rows,history}};
}
