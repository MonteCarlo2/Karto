import {fetchWbSearchTexts} from "@/lib/services/wildberries/seo-client";
import type { Job } from "./jobs";
import type { SellerJamSubscription } from "../types";
import { DAY, jamMode, searchPage, searchPeriods, searchSummary, type JamReport, type SearchMetrics } from "../jam";
import { WildberriesApiError } from "@/lib/services/wildberries/client";

type Cursor = ReturnType<typeof searchPeriods> & {
  offset:number; stage:"period"|"prior"; periodRows:Record<string,SearchMetrics>; priorRows:Record<string,SearchMetrics>;
};

// Один запрос за проход. До получения обеих полных недель читатели видят предыдущий отчёт.
export const jamJob:Job = async ({store,key,token,now,db})=>{
  const sub=(await store.readSnapshot<SellerJamSubscription>(key,"subscription"))?.payload;
  const mode=jamMode(sub,now);
  const last=(await store.readSnapshot<JamReport>(key,"jam_search"))?.payload;
  const verify=mode==="unknown" && sub?.httpStatus===403;
  if(!verify && (mode!=="active" || !sub?.till)){
    await store.writeCursor(key,"jam_search",{});
    if(last && (mode==="off" || Date.parse(last.expires)+7*DAY<=now)){
      const {error}=await db.from("seller_hub_snapshots").delete().eq("user_id",key.userId).eq("marketplace_id",key.marketplaceId).eq("source","jam_search");
      if(error)throw new Error("Не удалось очистить архив поиска");
      return {status:"ok",changed:true};
    }
    return {status:"ok",changed:false};
  }
  const saved=await store.readCursor(key,"jam_search") as Partial<Cursor>;
  const dates=searchPeriods(now);
  const cursor:Cursor=saved.period && saved.stage && saved.period.end>=searchPeriods(now-DAY).period.end ?
    saved as Cursor : {...dates,offset:0,stage:"period",periodRows:{},priorRows:{}};
  const response=await fetch("https://seller-analytics-api.wildberries.ru/api/v2/search-report/table/details",{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(20000),
    headers:{Authorization:token.startsWith("Bearer ")?token:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({currentPeriod:cursor[cursor.stage],orderBy:{field:"avgPosition",mode:"asc"},positionCluster:"all",
      includeSubstitutedSKUs:false,includeSearchTexts:true,limit:1000,offset:cursor.offset})
  });
  if(verify && response.status===402){
    await store.writeCursor(key,"jam_search",{});
    if(!last)return {status:"ok",changed:false};
    if(!last.deniedAt)return {status:"ok",changed:await store.publishSnapshot(key,"jam_search",{...last,deniedAt:new Date(now).toISOString()})};
    if(Date.parse(last.deniedAt)+7*DAY<=now){
      const {error}=await db.from("seller_hub_snapshots").delete().eq("user_id",key.userId).eq("marketplace_id",key.marketplaceId).eq("source","jam_search");
      if(error)throw Error("Не удалось очистить архив поиска");
      return {status:"ok",changed:true};
    }
    return {status:"ok",changed:false};
  }
  if(!response.ok)throw new WildberriesApiError("Отчёт поиска WB недоступен",response.status);
  const page=searchPage(await response.json());
  const target=cursor.stage==="period"?cursor.periodRows:cursor.priorRows;
  if(page.count===1000 && Object.keys(page.rows).every(id=>target[id])) throw new Error("Повтор страницы поиска WB");
  Object.assign(target,page.rows);
  if(page.count===1000 || cursor.stage==="period"){
    if(page.count===1000)cursor.offset+=1000;
    else {cursor.stage="prior";cursor.offset=0;}
    await store.writeCursor(key,"jam_search",cursor);
    return {status:"ok",changed:false,retryInMs:22000};
  }
  const rows:JamReport["rows"]={};
  for(const [id,row] of Object.entries(cursor.periodRows))rows[id]={...row,previous:cursor.priorRows[id]};
  // Отчёт фраз имеет отдельный лимит. Ошибка детализации не отменяет статистику карточек.
  const ids=Object.keys(rows);
  if(ids.length){
    const rotate=Math.floor(now/(6*3600000))%Math.ceil(ids.length/50);
    const chunk=ids.slice(rotate*50,rotate*50+50);
    for(const id of ids){
      const old=last?.rows[id]?.phrases;
      if(old && last?.period.end===cursor.period.end)rows[id]!.phrases=old;
    }
    try {
      const phrases=await fetchWbSearchTexts(token,chunk.map(Number),
        {dateFrom:cursor.period.start,dateTo:cursor.period.end},{dateFrom:cursor.prior.start,dateTo:cursor.prior.end});
      for(const id of chunk)rows[id]!.phrases=phrases.rows.filter(p=>p.nmId===id).slice(0,5);
    }catch{console.warn("[jam] детализация поиска временно недоступна");}
  }
  const date=cursor.period.end;
  const history=(last && Date.parse(last.expires)+7*DAY>now?last.history:[]).filter(h=>h.date<date).slice(-364);
  history.push({date,...searchSummary(rows)});
  const report:JamReport={period:cursor.period,prior:cursor.prior,rows,history,expires:sub?.till??new Date(now).toISOString(),updated:new Date(now).toISOString()};
  const changed=await store.publishSnapshot(key,"jam_search",report,{from:cursor.period.start,to:date});
  await store.writeCursor(key,"jam_search",{});
  return {status:"ok",changed,rows:Object.keys(rows).length};
};
