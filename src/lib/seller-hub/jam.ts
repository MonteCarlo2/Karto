import type { SellerCatalogSnapshot, SellerJamSubscription } from "./types";
import type { SellerProductEvent } from "./event-engine/types";

export const DAY = 86400000;
export type SearchMetrics = { position:number|null; visibility:number|null; opens:number|null; carts:number|null; orders:number|null };
export type SearchRow = SearchMetrics & { previous?:SearchMetrics; phrases?: import("./types").SellerSearchText[] };
export type SearchPeriod = { start:string; end:string };
export type JamReport = {
  period:SearchPeriod; prior:SearchPeriod; updated:string;
  rows:Record<string,SearchRow>;
  history:Array<{date:string;position:number|null;visibility:number|null;opens:number|null;orders:number|null;count:number}>;
  expires:string; deniedAt?:string;
};

export function jamMode(sub?:SellerJamSubscription, now=Date.now()) {
  if (!sub || sub.state === "unknown") return "unknown";
  if(sub.verifiedBySearch && sub.active)return now-Date.parse(sub.loadedAt)<12*3600000?"active":"unknown";
  const end = Date.parse(sub.till ?? "");
  if (end > now && sub.active === true) return "active";
  if (end <= now && now < end + 7*DAY) return "archive";
  return "off";
}

// У некоторых типов подключения WB не отдаёт даты. Только успешный закрытый
// отчёт доказывает доступ. Эту проверку нельзя выдавать за дату оплаты.
export function resolveJam(sub:SellerJamSubscription|undefined, report:JamReport|undefined, now:number):SellerJamSubscription|undefined {
  if (!report || sub?.state!=="unknown" || sub.httpStatus!==403) return sub;
  if(report.deniedAt)return {...sub,verifiedBySearch:true,active:false,till:report.deniedAt,state:"inactive"};
  if(now-Date.parse(report.updated)>=12*3600000)return sub;
  return {...sub,verifiedBySearch:true,active:true,loadedAt:report.updated,state:"active"};
}

export function jamReport(s?:SellerCatalogSnapshot, now=Date.now(), liveOnly=false) {
  const mode=jamMode(s?.jam,now);
  const report=s?.jamReport;
  if (!report || (mode!=="active" && (liveOnly || mode!=="archive"))) return;
  if (!Number.isFinite(Date.parse(report.updated)) || !Number.isFinite(Date.parse(report.expires)) || Date.parse(report.deniedAt??report.expires)+7*DAY <= now || (report.deniedAt && mode==="active")) return;
  if (liveOnly && now-Date.parse(report.updated)>36*3600000) return;
  return report;
}

export function searchPeriods(now:number) {
  const day=(ago:number)=>new Date(now+3*3600000-ago*DAY).toISOString().slice(0,10);
  return {period:{start:day(7),end:day(1)},prior:{start:day(14),end:day(8)}};
}

export function searchPage(json:unknown) {
  const data=(json as {data?:{products?:unknown[]}})?.data?.products;
  if(!Array.isArray(data)) throw new Error("WB не вернул таблицу поиска");
  const rows:Record<string,SearchMetrics>={};
  for(const raw of data){
    const item=raw as Record<string,unknown>;
    if(!/^\d+$/.test(String(item.nmId))) continue;
    const metric=(key:string)=>{
      const n=(item[key] as {current?:unknown}|undefined)?.current;
      return typeof n==="number" && Number.isFinite(n) && n>=0 ? n : null;
    };
    rows[String(item.nmId)]={position:metric("avgPosition")||null,visibility:metric("visibility"),opens:metric("openCard"),carts:metric("addToCart"),orders:metric("orders")};
  }
  return {rows,count:data.length};
}

export function searchSummary(rows:Record<string,SearchRow>) {
  const values=Object.values(rows);
  const avg=(key:"position"|"visibility")=>{
    const nums=values.map(r=>r[key]).filter((v):v is number=>v!=null);
    return nums.length?Math.round(nums.reduce((s,n)=>s+n,0)*10/nums.length)/10:null;
  };
  const total=(key:"opens"|"orders")=>values.length && values.every(row=>row[key]!=null) ? values.reduce((sum,row)=>sum+row[key]!,0) : null;
  return {position:avg("position"),visibility:avg("visibility"),count:values.length,
    opens:total("opens"), orders:total("orders")};
}

export function searchSignals(row:SearchRow){
  const out:Array<{title:string;detail:string;good:boolean}>=[];
  const prev=row.previous;
  const term=row.phrases?.find(p=>(p.orders??0)>=2 && (p.avgPosition??0)>10 && (p.avgPosition??0)<=50);
  if(term)out.push({title:"Перспективный поисковый запрос",detail:"«"+term.text+"» · заказов: "+term.orders+", средняя позиция: "+term.avgPosition+". Проверьте соответствие фразы описанию товара.",good:true});
  if(!prev) return out;
  const p=row.position,b=prev.position;
  if(p!=null && b!=null){
    const detail="Средняя позиция в поиске WB: "+b+" → "+p+".";
    if(b>10 && p<=10) out.push({title:"Товар вошёл в топ-10",detail,good:true});
    else if(b<=100 && p>100) out.push({title:"Товар вышел из топ-100",detail,good:false});
    else if(p-b>=10) out.push({title:"Позиция в поиске снизилась",detail,good:false});
  }
  if(row.visibility!=null && prev.visibility!=null && prev.visibility-row.visibility>=10)
    out.push({title:"Видимость в поиске снизилась",detail:"Видимость: "+prev.visibility+"% → "+row.visibility+"%. Сравните позиции и доступность товара.",good:false});
  if(row.opens!=null && prev.opens!=null && prev.opens>=30 && row.opens>=prev.opens*1.25 && row.orders!=null && prev.orders!=null && row.orders<=prev.orders)
    out.push({title:"Переходов больше, заказы не растут",detail:"Переходы: "+prev.opens+" → "+row.opens+". Заказы: "+prev.orders+" → "+row.orders+". Проверьте конверсию и сроки доставки.",good:false});
  return out;
}

export function jamEvents(s:SellerCatalogSnapshot,now=Date.now()):SellerProductEvent[]{
  const report=jamReport(s,now,true);
  if(!report)return [];
  return s.items.flatMap(item=>{
    const row=report.rows[item.externalId];
    if(!row)return [];
    return searchSignals(row).map(({title,detail,good}):SellerProductEvent=>({
      id:["search_change",report.period.end,item.externalId,["Товар вошёл в топ-10","Товар вышел из топ-100","Позиция в поиске снизилась","Видимость в поиске снизилась","Переходов больше, заказы не растут","Перспективный поисковый запрос"].indexOf(title)].join(":"),kind:"search_change",group:"sales",
      createdAt:report.updated,severity:good?"info":"important",title,
      detail:detail+" "+report.period.start+" — "+report.period.end+" к предыдущим 7 дням.",
      productTitle:item.title,vendorCode:item.vendorCode,nmId:item.externalId,itemId:item.id
    }));
  });
}
