import {it} from "node:test";
import assert from "node:assert/strict";
import {resolveJam,DAY,jamMode,jamEvents,jamReport,searchPage,searchPeriods,searchSignals,searchSummary,type JamReport} from "../jam";
import {jamJob} from "./jam-job";
import type {JobContext} from "./jobs";
import type {SellerCatalogSnapshot,SellerJamSubscription} from "../types";
import {itemFromEvent} from "../notify/compose";
import {eventKind,parseNotifyPrefs} from "../notify/prefs";

const now=Date.parse("2026-01-08T22:00:00Z");
const sub={active:true,state:"active",since:"2025-12-01",till:new Date(now+DAY).toISOString()} as SellerJamSubscription;
const old={position:32,opens:80,carts:10,orders:2,visibility:80};
const row={position:8,opens:140,carts:10,orders:1,visibility:66,previous:old};
const report:JamReport={...searchPeriods(now),history:[],updated:new Date(now).toISOString(),expires:sub.till!,rows:{"123":row}};
const snapshot={items:[{externalId:"123",title:"Плед",vendorCode:"А-1",id:"sku"}],jam:sub,jamReport:report} as SellerCatalogSnapshot;
it("семь суток архива, без событий, без свежих фактов для агента, затем обычный режим",()=>{
  assert.equal(jamMode(undefined,now),"unknown");
  assert.equal(jamMode({...sub,state:"never",active:false,till:null},now),"off");
  assert.equal(jamMode(sub,now),"active");
  assert.equal(jamMode(sub,now+DAY),"archive");
  assert.equal(jamReport(snapshot,now+8*DAY-1),report);
  assert.equal(jamReport(snapshot,now+DAY,true),undefined);
  assert.deepEqual(jamEvents(snapshot,now+DAY),[]);
  assert.equal(jamReport(snapshot,now+8*DAY),undefined);
  assert.equal(jamMode(sub,now+8*DAY),"off");
  assert.equal(jamReport({...snapshot,jam:{...sub,state:"unknown"}},now),undefined);
});
it("отсутствие доступа к датам не равно подписке, нужен успешный отчёт",()=>{
  const denied={...sub,state:"unknown",active:null,httpStatus:403,till:null} as SellerJamSubscription;
  assert.equal(jamMode(resolveJam(denied,undefined,now),now),"unknown");
  assert.equal(jamMode(resolveJam(denied,report,now),now),"active");
  assert.equal(jamMode(resolveJam(denied,report,now+DAY),now+DAY),"unknown");
  assert.equal(jamMode(resolveJam(denied,{...report,deniedAt:new Date(now).toISOString()},now),now),"archive");
});
it("периоды по Москве без сегодняшнего дня, пропуски не становятся первой позицией",()=>{
  assert.deepEqual(searchPeriods(now),{period:{start:"2026-01-02",end:"2026-01-08"},prior:{start:"2025-12-26",end:"2026-01-01"}});
  const page=searchPage({data:{products:[{nmId:123,avgPosition:{current:0},orders:{current:0}},{nmId:345,avgPosition:{current:14}}]}});
  assert.equal(page.rows["123"]?.position,null);
  assert.equal(page.rows["123"]?.orders,0);
  assert.equal(searchSummary(page.rows).position,14);
  assert.throws(()=>searchPage({error:true}));
});
it("переход между позициями, падение видимости, рост трафика и фразы",()=>{
  const events=jamEvents(snapshot,now);
  assert.equal(events.length,3);
  assert.equal(new Set(events.map(e=>e.id)).size,3);
  assert.equal(eventKind(itemFromEvent(events[0]!).dedupeKey),"search_change");
  assert.equal(events[0]?.productTitle,"Плед");
  assert.deepEqual(jamEvents(snapshot,now+1),events);
  assert.equal(searchSignals({...row,previous:undefined}).length,0);
  assert.match(searchSignals({...row,position:101})[0]!.title,/топ-100/);
  assert.ok(parseNotifyPrefs([{setting_key:"notify.tg.search",value:false}]).disabled.includes("search"));
});
it("отдельные проходы работника публикуют обе недели вместе и сохраняют предыдущий снимок при сбое",async t=>{
  let cursor={},published:JamReport[]=[];
  const ctx={key:{userId:"test",marketplaceId:"wildberries"},now,token:"fake",store:{
    readCursor:async()=>cursor,writeCursor:async(_:unknown,__:unknown,next:object)=>{cursor=next},
    readSnapshot:async(_:unknown,k:string)=>k==="subscription"?{payload:sub}:undefined,
    publishSnapshot:async(_:unknown,__:unknown,r:JamReport)=>{published.push(r);return true}
  }} as unknown as JobContext;
  let calls=0;
  t.mock.method(globalThis,"fetch",async (url:string,init:RequestInit)=>{
    const req=JSON.parse(String(init.body));
    assert.ok(url.startsWith("https://seller-analytics-api.wildberries.ru/"));
    if(url.endsWith("search-texts"))return Response.json({data:{items:[{nmId:123,text:"плед",avgPosition:{current:16},orders:{current:3}}]}});
    if(++calls===2)return new Response("",{status:429});
    return Response.json({data:{products:[{nmId:123,avgPosition:{current:req.currentPeriod.start==="2026-01-02"?8:32}}]}});
  });
  await jamJob(ctx);
  await assert.rejects(()=>jamJob(ctx));
  assert.equal(published.length,0);
  await jamJob(ctx);
  assert.equal(published[0]?.rows["123"]?.previous?.position,32);
  assert.equal(published[0]?.rows["123"]?.phrases?.[0]?.text,"плед");
  assert.equal(searchSignals(published[0]!.rows["123"]!)[0]?.title,"Перспективный поисковый запрос");
  assert.deepEqual(cursor,{});
});
