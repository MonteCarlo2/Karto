"use client";
import {useSellerHubDemo} from "./demo-context";
import {demoSearchDays} from "@/lib/seller-hub/demo-jam";
import {autoRepliesAuthorizedFetch} from "@/lib/auto-replies/auto-replies-fetch";
import {useState,useMemo,useRef,useEffect} from "react";
import {ChevronDown, ChevronRight, Search} from "lucide-react";
import {LineChart,Line,XAxis,YAxis,Tooltip,ResponsiveContainer,CartesianGrid} from "recharts";
import type {SellerCatalogSnapshot} from "@/lib/seller-hub/types";
import {DAY,jamMode,jamReport,searchSummary,searchSignals,type SearchRow} from "@/lib/seller-hub/jam";
import {ANALYTICS_TAB_HINT_KEY} from "@/lib/seller-hub/events-actions";
import {hub,hubSans,HubButton,formatRub} from "./hub-ui";
import {Card,EmptyNote} from "./hub-analytics-ui";
import {HubSeo} from "./hub-seo";

type Props={snapshot?:SellerCatalogSnapshot};
const date=(value:string)=>new Date(value).toLocaleDateString("ru-RU",{timeZone:"Europe/Moscow"});
const fmt=(n?:number|null,s="")=>n==null?"—":n.toLocaleString("ru-RU")+s;

export function JamStatus({snapshot}:Props){
  if(!snapshot)return null;
  const mode=jamMode(snapshot.jam);
  const report=jamReport(snapshot);
  const till=snapshot.jam?.till;
  const status=mode==="active"?"Подключён":mode==="archive"?"Архив":mode==="off"?"Не подключён":"Статус не подтверждён";
  return <div style={{...hubSans,color:hub.text,borderColor:hub.border}} className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white px-5 py-4">
    <div><div className="font-semibold">Wildberries · Джем</div>
    <div className="mt-1 text-sm" style={{color:hub.textMuted}}>{mode==="active"?
      (till?"Расширенная аналитика доступна до "+date(till):"Доступ к поисковой аналитике подтверждён WB") + (report?" · Отчёт от "+date(report.updated):" · Ждём первый отчёт поиска WB."):
      mode==="archive"?"Подписка закончилась. Сохранённые отчёты доступны до "+date(new Date(Date.parse(till!)+7*DAY).toISOString())+". Для обновления продлите подписку на WB.":
      mode==="off"?"Базовая аналитика. После подключения «Джема» на WB появятся поисковые позиции и видимость.":"WB пока не подтвердил подписку. Базовая аналитика доступна."}</div></div>
    <span className="rounded-full px-3 py-1 text-sm font-semibold" style={{color:hub.greenDark,backgroundColor:mode==="active"?hub.greenSoft:hub.surfaceMuted}}>{status}</span>
  </div>
}

export function JamOverview({snapshot,open}:Props & {open:()=>void}){
  const demo=useSellerHubDemo();
  const report=jamReport(snapshot);
  if(!report)return null;
  const rows=Object.values(report.rows);
  const ranked=rows.filter(r=>r.position!=null && r.position>0);
  const sum=searchSummary(report.rows);
  const top=ranked.filter(r=>r.position!<=10).length;
  const hundred=ranked.filter(r=>r.position!<=100).length;
  const lost=ranked.filter(r=>r.previous?.position && r.position!-r.previous.position>=10).length;
  const best=snapshot?.items.filter(i=>(report.rows[i.externalId]?.position??Infinity)<=10).sort((a,b)=>report.rows[a.externalId]!.position!-report.rows[b.externalId]!.position!)[0];
  const metrics=[
    ["В топ-10",ranked.length?fmt(top):"—"],
    ["В топ-100",ranked.length?fmt(hundred):"—"],
    ["Видимость",fmt(sum.visibility,"%")],
    ["Заказы из поиска",fmt(sum.orders)],
  ];
  return <button type="button" onClick={()=>{try{if(!demo)sessionStorage.setItem(ANALYTICS_TAB_HINT_KEY,"search")}catch{}open()}}
    className="group w-full border-b px-5 py-4 text-left transition-colors hover:bg-black/[.025] motion-reduce:transition-none xl:px-8" style={{borderColor:hub.border}}>
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-lg font-semibold tracking-tight">Поиск WB</span>
      <span className="text-xs" style={{color:hub.textMuted}}>{jamMode(snapshot?.jam)==="archive"?"Архив":"Джем"} · {date(report.period.start).slice(0,5)} – {date(report.period.end).slice(0,5)}</span>
      <span className="ml-auto inline-flex items-center text-sm font-medium group-hover:underline" style={{color:hub.greenDark}}>Подробнее<ChevronRight size={16}/></span>
    </span>
    <span className="my-3 grid grid-cols-2 gap-y-3 sm:grid-cols-4">
      {metrics.map(([label,value])=><span key={label} className="flex flex-col gap-1">
        <span className="text-xs" style={{color:hub.textMuted}}>{label}</span>
        <strong className="text-2xl font-semibold leading-none tabular-nums">{value}</strong>
      </span>)}
    </span>
    <span className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {best&&<span className="min-w-0 truncate" style={{color:hub.greenDark}}>№ {report.rows[best.externalId]!.position} · {best.title}</span>}
      {lost>0&&<span style={{color:hub.textMuted}}>Потеряли 10 позиций и больше · {lost}</span>}
    </span>
  </button>
}

export function Position({row}:{row?:SearchRow}){
  const diff=row?.position && row.previous?.position? row.previous.position-row.position:0;
  return <span className="inline-flex gap-2 whitespace-nowrap tabular-nums">{fmt(row?.position)}{diff!==0&&<span style={{color:diff>0?hub.greenDark:hub.danger}}>{diff>0?"↑":"↓"}{fmt(Math.abs(diff))}</span>}</span>;
}

type PhraseDays = {
  text: string;
  days: Array<{ dt: string; avgPosition: number | null; orders: number | null }>;
};

function SearchDays({ nmId, snapshot }: { nmId: string; snapshot: SellerCatalogSnapshot }) {
  const demo=useSellerHubDemo();
  const [items, setItems] = useState<PhraseDays[]>([]);
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");

  async function loadDays() {
    if (demo) {
      const report=snapshot.jamReport;
      if (report) setItems(demoSearchDays(report.rows[nmId]?.phrases??[],report.period.end));
      return;
    }
    setPending(true);
    setNote("");
    try {
      const response = await autoRepliesAuthorizedFetch("/api/seller-hub/wildberries/jam/orders", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ nmId }), timeoutMs: 23000,
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!data.items?.length) {
        setNote("За эту неделю WB пока не передал данные по дням.");
        return;
      }
      setItems(data.items);
      if (data.stale) setNote("Показан сохранённый отчёт. WB пока не обновил данные.");
    } catch {
      setNote("Не удалось получить разбивку по дням. Попробуйте позже.");
    } finally {
      setPending(false);
    }
  }

  const current = items[index];
  return <div className="my-4 text-sm">
    {!current ? <HubButton variant="secondary" size="sm" loading={pending} disabled={pending} onClick={()=>void loadDays()}>
      Позиции и заказы по дням
    </HubButton> : <>
      <select aria-label="Поисковая фраза" value={index} onChange={e=>setIndex(Number(e.target.value))}
        className="mb-2 w-full max-w-sm rounded-xl border bg-white px-3 py-2" style={{borderColor:hub.border}}>
        {items.map((item,i)=><option key={item.text} value={i}>{item.text}</option>)}
      </select>
      {current.days.length ? <table className="w-full max-w-lg text-right tabular-nums">
        <thead style={{color:hub.textMuted}}><tr><th className="text-left">Дата</th><th>Позиция</th><th>Заказы</th></tr></thead>
        <tbody>{current.days.map(day=><tr key={day.dt} className="border-t" style={{borderColor:hub.border}}>
          <td className="py-1.5 text-left">{date(day.dt)}</td><td>{fmt(day.avgPosition || null)}</td><td>{fmt(day.orders)}</td>
        </tr>)}</tbody>
      </table> : <p>За выбранный период нет данных по этой фразе.</p>}
    </>}
    <p className="mt-1" role="status" style={{color:hub.textMuted}}>{note}</p>
  </div>;
}

function FunnelExport(){
  const demo=useSellerHubDemo();
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState("");
  async function download(){
    if(demo){setNote("В демо выгрузка отключена. В рабочем кабинете WB подготовит ZIP с данными за 52 недели.");return}
    setBusy(true);
    try{
      const response=await autoRepliesAuthorizedFetch("/api/seller-hub/wildberries/jam/export",{method:"POST",timeoutMs:60000});
      if(response.status===202){setNote("WB готовит архив. Через минуту нажмите «Проверить готовность».");return}
      if(!response.ok){setNote((await response.json()).error||"Попробуйте позже.");return}
      const link=document.createElement("a");
      link.href=URL.createObjectURL(await response.blob());
      link.download="KARTO-воронка.zip";
      link.click();
      window.setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      setNote("");
    }catch{setNote("Не удалось получить файл. Попробуйте ещё раз.")}
    finally{setBusy(false)}
  }
  return <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
    <HubButton variant="secondary" size="sm" loading={busy} disabled={busy} onClick={()=>void download()}>{note.startsWith("WB готовит")?"Проверить готовность":"Воронка за 52 недели · CSV"}</HubButton>
    <span role="status">{note||"Отчёт WB по дням и артикулам в ZIP-архиве"}</span>
  </div>
}

export function JamSearch({snapshot,ads}:Props & {ads?:Map<string,{spend:number;orders:number}>}){
  const [query,setQuery]=useState("");
  const [limit,setLimit]=useState(20);
  const [selected,setSelected]=useState("");
  const details=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(selected)details.current?.scrollIntoView({block:"start",behavior:"instant"})},[selected]);
  const [filter,setFilter]=useState("all");
  const [metric,setMetric]=useState<"position"|"visibility"|"opens"|"orders">("position");
  const report=jamReport(snapshot);
  const archive=jamMode(snapshot?.jam)==="archive";
  const rows=useMemo(()=>snapshot?.items.flatMap(i=>{
    const r=report?.rows[i.externalId];
    if(!r||!([i.title,i.vendorCode,i.externalId].join(" ").toLowerCase().includes(query.trim().toLowerCase())))return [];
    if(filter==="10"||filter==="100"){if(!r.position||r.position>Number(filter))return []}
    if(filter==="risk"&&!searchSignals(r).some(x=>!x.good))return [];

    return [{i,r}];
  }).sort((a,b)=>(a.r.position??Infinity)-(b.r.position??Infinity))??[],[report,snapshot,query,filter,ads]);
  if(!report || !snapshot)return <JamStatus snapshot={snapshot}/>;
  const summary=searchSummary(report.rows);
  const stale=Date.now()-Date.parse(report.updated)>36*3600000;
  const chosen=rows.find(x=>x.i.externalId===selected);
  return <div className="w-full min-w-0 space-y-4" style={{...hubSans,color:hub.text}}>
    {archive&&<JamStatus snapshot={snapshot}/>}
    <Card title={ads?"Поиск и реклама":archive?"Поиск и позиции · архив":"Поиск и позиции"}>
      <p className="mb-4 text-sm" style={{color:hub.textMuted}}>{date(report.period.start)} – {date(report.period.end)} · сравнение с {date(report.prior.start)} – {date(report.prior.end)}. {ads?"Рекламные показатели относятся к выбранному периоду продвижения. Заказы могут пересекаться.":"Средние позиции карточек за неделю. Чем меньше число, тем выше товар."}</p>
      {stale&&!archive&&<p role="status" className="mb-3 text-sm">WB пока не обновил отчёт. Показаны данные от {date(report.updated)}.</p>}
      {!ads && summary.count>0 && <>
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{([["position","Средняя позиция"],["visibility","Видимость"],["opens","Переходы"],["orders","Заказы"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={metric===key} onClick={()=>setMetric(key)} className="rounded-xl border p-3 text-left" style={{background:metric===key?hub.greenSoft:"white",borderColor:metric===key?hub.greenDark:hub.border}}>
          <div className="text-sm">{label}</div><strong className="text-2xl tabular-nums">{fmt(summary[key],key==="visibility"?"%":"")}</strong>
        </button>)}</div>
        {report.history.length>1?<div className="mb-5 h-48"><ResponsiveContainer width="100%" height="100%"><LineChart data={report.history}>
          <CartesianGrid vertical={false} stroke={hub.border}/><XAxis dataKey="date" tickFormatter={d=>date(d).slice(0,5)} tick={{fontSize:12}}/><YAxis domain={metric==="position"?[(min:number)=>Math.max(1,Math.floor(min)-1),(max:number)=>Math.ceil(max)+1]:[0,"auto"]} reversed={metric==="position"} width={50} tick={{fontSize:12}}/><Tooltip labelFormatter={d=>date(String(d))}/><Line name={{position:"Позиция",visibility:"Видимость, %",opens:"Переходы",orders:"Заказы"}[metric]} dataKey={metric} stroke={hub.greenDark} strokeWidth={2} dot={report.history.length<12} isAnimationActive={false}/>
        </LineChart></ResponsiveContainer></div>:<p className="mb-4 text-sm">График появится после следующего дня наблюдений. Каждая точка показывает предыдущие семь дней.</p>}
      </>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="flex w-full min-w-0 basis-full items-center gap-2 rounded-xl border px-3 py-2 sm:flex-1"><Search size={16}/><input aria-label="Поиск по товару или артикулу" className="w-full min-w-0 bg-transparent text-sm" placeholder="Товар или артикул" value={query} onChange={e=>{setQuery(e.target.value);setLimit(20)}}/></label>
        <select aria-label="Группа товаров" value={filter} onChange={e=>{setFilter(e.target.value);setLimit(20)}} className="w-full rounded-xl border bg-white px-3 py-2 text-sm sm:w-auto"><option value="all">Все товары</option><option value="10">Топ-10</option><option value="100">Топ-100</option><option value="risk">Требуют внимания</option></select>
      </div>
      {!rows.length?<EmptyNote title="Нет товаров">{query||filter!=="all"?"Измените запрос или фильтр.":"За выбранный период WB не передал данные по товарам."}</EmptyNote>:<>
      <div className="divide-y sm:hidden">{rows.slice(0,limit).map(({i,r})=><button key={i.externalId} type="button" aria-expanded={selected===i.externalId} className="block w-full py-4 text-left text-sm" onClick={()=>setSelected(i.externalId===selected?"":i.externalId)}>
        <span className="flex items-center justify-between gap-3 font-semibold"><span className="min-w-0 break-words">{i.title}</span><ChevronDown size={16} className="shrink-0"/></span>
        <span className="text-xs text-stone-500">арт. {i.externalId}</span>
        <span className="mt-2 grid grid-cols-2 gap-2"><span>Позиция <Position row={r}/></span><span>Видимость {fmt(r.visibility,"%")}</span></span>
        <span className="mt-2 block text-xs">Переходы {fmt(r.opens)} · В корзину {fmt(r.carts)} · Заказы {fmt(r.orders)}</span>
        {ads&&<span className="mt-2 block text-xs">Реклама · {ads.has(i.externalId)?formatRub(ads.get(i.externalId)!.spend):"—"} · Заказы {fmt(ads.get(i.externalId)?.orders)}</span>}
      </button>)}</div>
      <div className="hidden overflow-x-auto sm:block"><table className="w-full text-right text-sm tabular-nums"><thead><tr>{["Товар · "+rows.length,"Позиция","Видимость","Переходы","В корзину","Заказы",...(ads?["Расход","Заказы рекламы"]:[])].map(t=><th key={t} className="whitespace-nowrap px-3 py-3 text-xs font-medium first:text-left" style={{color:hub.textMuted,background:hub.surfaceMuted}}>{t}</th>)}</tr></thead>
      <tbody>{rows.slice(0,limit).map(({i,r})=><tr key={i.externalId} className="border-b last:border-0" style={{borderColor:hub.border,background:i.externalId===selected?hub.greenSoft:undefined}}>
        <td className="min-w-44 max-w-72 break-words p-3 text-left"><button type="button" className="flex w-full items-center gap-1 text-left font-medium hover:underline" onClick={()=>setSelected(i.externalId===selected?"":i.externalId)} aria-expanded={i.externalId===selected}>{i.title}<ChevronDown size={15} className="shrink-0"/></button><span className="text-xs" style={{color:hub.textMuted}}>арт. {i.externalId}</span></td>
        <td className="p-3"><Position row={r}/></td>{[fmt(r.visibility,"%"),fmt(r.opens),fmt(r.carts),fmt(r.orders),...(ads?[ads.has(i.externalId)?formatRub(ads.get(i.externalId)!.spend):"—",fmt(ads.get(i.externalId)?.orders)]:[])].map((v,j)=><td key={j} className="whitespace-nowrap p-3">{v}</td>)}
      </tr>)}</tbody></table></div>
      {rows.length>limit&&<HubButton size="sm" variant="secondary" onClick={()=>setLimit(n=>n+20)}>Показать ещё</HubButton>}</>}
    </Card>
    {!ads&&!archive&&<FunnelExport/>}
    {chosen&&<div ref={details} className="scroll-mt-4"><Card title={chosen.i.title}>
      <button type="button" className="mb-3 text-sm underline underline-offset-4" onClick={()=>setSelected("")}>Закрыть детализацию</button>
      <p>Позиция {fmt(chosen.r.previous?.position)} → {fmt(chosen.r.position)} · Переходы {fmt(chosen.r.previous?.opens)} → {fmt(chosen.r.opens)} · Заказы {fmt(chosen.r.previous?.orders)} → {fmt(chosen.r.orders)}</p>
      {searchSignals(chosen.r).map(s=><p key={s.title} className="mt-2 text-sm"><strong>{s.title}.</strong> {s.detail}</p>)}
      {!!chosen.r.phrases?.length&&<div className="my-4 divide-y text-sm">{chosen.r.phrases.map(p=><div key={p.text} className="flex flex-wrap justify-between gap-2 py-2"><span className="break-all">{p.text}</span><span>Позиция {fmt(p.avgPosition)} · Заказы {fmt(p.orders)}</span></div>)}</div>}
      {!archive&&!stale&&!!chosen.r.phrases?.length&&<SearchDays key={selected+report.period.end} nmId={selected} snapshot={snapshot}/>}
      {!archive&&!stale&&<HubSeo key={selected} initialNm={selected} snapshot={snapshot} connected/>}
    </Card></div>}
  </div>
}
