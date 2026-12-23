import {NextRequest,NextResponse} from "next/server";
import {createServerClient} from "@/lib/supabase/server";
import {requireSellerHubWbToken} from "@/lib/seller-hub/wb-token-http";
import {SyncStore} from "@/lib/seller-hub/sync/store";
import {cachedFetch,supabaseCacheStore} from "@/lib/seller-hub/data-cache";
import {jamReport,resolveJam,type JamReport} from "@/lib/seller-hub/jam";
import type {SellerCatalogSnapshot,SellerJamSubscription} from "@/lib/seller-hub/types";

const error=(message:string,status=503)=>NextResponse.json({error:message},{status});
export async function POST(request:NextRequest){
  const auth=await requireSellerHubWbToken(request);
  if(!auth.ok)return auth.response;
  const body=await request.json().catch(()=>null);
  const id=String(body?.nmId??"");
  if(!/^\d{1,12}$/.test(id))return error("Уточните артикул.",400);
  const db=createServerClient(),store=new SyncStore(db);
  const key={userId:auth.userId,marketplaceId:"wildberries"};
  try{
    const [subscription,snapshot]=await Promise.all([store.readSnapshot<SellerJamSubscription>(key,"subscription"),store.readSnapshot<JamReport>(key,"jam_search")]);
    const jam=resolveJam(subscription?.payload,snapshot?.payload,Date.now());
    const report=jamReport({jam,jamReport:snapshot?.payload} as SellerCatalogSnapshot,Date.now(),true);
    const terms=report?.rows[id]?.phrases?.map(p=>p.text);
    if(!report||!terms?.length)return error("Динамика запросов пока недоступна.",403);
    const result=await cachedFetch({
      store:supabaseCacheStore(db,auth.userId),key:"jam-orders:"+id+"|"+report.period.end,ttlMs:7200000,
      fetcher:async()=>{
        const res=await fetch("https://seller-analytics-api.wildberries.ru/api/v2/search-report/product/orders",{
          method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(18000),
          headers:{"Content-Type":"application/json",Authorization:auth.token.startsWith("Bearer ")?auth.token:"Bearer "+auth.token},
          body:JSON.stringify({nmId:Number(id),period:report.period,searchTexts:terms})
        });
        if(!res.ok)throw Error();
        const items=(await res.json()).data?.items;
        if(!Array.isArray(items))throw Error();
        return items.filter(i=>terms.includes(i.text)&&Array.isArray(i.dateItems)).map(i=>({text:i.text,days:i.dateItems.slice(0,7)}));
      }
    });
    return NextResponse.json({items:result.value,stale:result.stale});
  }catch{return error("WB пока не вернул историю. Повторите позже.");}
}
