import { NextRequest, NextResponse } from "next/server";
import { requireSellerHubWbToken } from "@/lib/seller-hub/wb-token-http";
import { createServerClient } from "@/lib/supabase/server";
import { SyncStore } from "@/lib/seller-hub/sync/store";
import type { SellerJamSubscription } from "@/lib/seller-hub/types";
import { DAY,jamMode,searchPeriods,resolveJam,type JamReport } from "@/lib/seller-hub/jam";

const endpoint = "https://seller-analytics-api.wildberries.ru/api/v2/nm-report/downloads";
const pending = () => NextResponse.json({pending:true},{status:202});
const failure = (error:string,status=503) => NextResponse.json({error},{status});

// Создание отчёта только по запросу владельца. ID берём исключительно из его кабинета.
export async function POST(request:NextRequest){
  const access=await requireSellerHubWbToken(request);
  if(!access.ok)return access.response;
  const db=createServerClient();
  const key={userId:access.userId,marketplaceId:"wildberries"};
  const store=new SyncStore(db);
  const headers={Authorization:access.token.startsWith("Bearer ")?access.token:"Bearer "+access.token,"Content-Type":"application/json"};
  const opts={headers,cache:"no-store" as const,redirect:"error" as const};
  try{
    const sub=await store.readSnapshot<SellerJamSubscription>(key,"subscription");
    const proof=sub?.payload.httpStatus===403?await store.readSnapshot<JamReport>(key,"jam_search"):undefined;
    if(jamMode(resolveJam(sub?.payload,proof?.payload,Date.now()))!=="active")return failure("Для выгрузки нужна действующая подписка «Джем».",403);
    const now=Date.now();
    const end=searchPeriods(now).period.end;
    const from=new Date(Date.parse(end)-363*DAY).toISOString().slice(0,10);
    const table="seller_hub_snapshots";
    const scope={user_id:key.userId,marketplace_id:key.marketplaceId,source:"jam_export"};
    const {data:row,error}=await db.from(table).select("payload,data_to").match(scope).maybeSingle();
    if(error)throw error;
    if(row?.data_to!==end){
      const id=crypto.randomUUID();
      const values={payload:{id},data_to:end,loaded_at:new Date().toISOString()};
      const claim=row?await db.from(table).update(values).match(scope).eq("data_to",row.data_to).select("source"):
        await db.from(table).insert({...scope,...values}).select("source");
      if(claim.error?.code==="23505"||(!claim.error&&!claim.data?.length))return pending();
      if(claim.error)throw claim.error;
      const result=await fetch(endpoint,{...opts,method:"POST",signal:AbortSignal.timeout(20000),body:JSON.stringify({
        id,reportType:"DETAIL_HISTORY_REPORT",userReportName:"KARTO · Воронка продаж",
        params:{startDate:from,endDate:end,timezone:"Europe/Moscow",aggregationLevel:"day",skipDeletedNm:true}
      })});
      if(!result.ok){
        await db.from(table).delete().match(scope).eq("payload->>id",id);
        return failure("WB не принял запрос отчёта. Повторите позже.");
      }
      return pending();
    }
    const id=row.payload?.id;
    if(typeof id!=="string"||!/^[a-f0-9-]{36}$/i.test(id))throw Error();
    const check=await fetch(endpoint+"?filter%5BdownloadIds%5D="+id,{...opts,signal:AbortSignal.timeout(15000)});
    if(!check.ok)return failure("Не удалось проверить готовность отчёта. Попробуйте позже.");
    const list=await check.json();
    const status=list.data?.find((r:{id:string})=>r.id===id)?.status;
    if(status==="FAILED"){
      await db.from(table).delete().match(scope).eq("payload->>id",id);
      return failure("WB не смог собрать файл. Запросите его заново.");
    }
    if(status!=="SUCCESS")return pending();
    const file=await fetch(endpoint+"/file/"+id,{...opts,signal:AbortSignal.timeout(50000)});
    if(!file.ok||!file.body)throw Error();
    return new Response(file.body,{headers:{"Content-Type":"application/zip","Cache-Control":"private, no-store","Content-Disposition":"attachment; filename=karto-funnel-"+end+".zip"}});
  }catch{return failure("Отчёт временно недоступен. Повторите попытку позже.");}
}
