import { it } from "node:test";
import assert from "node:assert/strict";
import { demoSnapshot } from "./demo-snapshot";
import { withDemoJam, demoMode, demoSearchDays } from "./demo-jam";
import { jamReport, jamMode, jamEvents, DAY, searchSummary } from "./jam";

const now=Date.parse("2026-12-20T10:00:00Z");
it("демо показывает те же цифры по товарам, фразам и дням",()=>{
  const s=withDemoJam(demoSnapshot,"active",now);
  const report=jamReport(s,now,true)!;
  const rows=Object.values(report.rows);
  assert.equal(rows.length,15);
  assert.equal(rows.filter(r=>r.position!<=10).length,3);
  assert.equal(rows.filter(r=>r.position!<=100).length,12);
  assert.deepEqual(report.history.at(-1),{date:report.period.end,...searchSummary(report.rows)});
  assert.ok(jamEvents(s,now).length>0);
  for(const row of rows){
    const phrases=row.phrases!;
    demoSearchDays(phrases,report.period.end).forEach(({days},i)=>{
      assert.equal(days[0]!.dt,report.period.start);
      assert.equal(days.reduce((a,d)=>a+d.orders,0),phrases[i]!.orders);
      assert.equal(days.reduce((a,d)=>a+d.avgPosition,0)/7,phrases[i]!.avgPosition);
    });
  }
});
it("архив не создаёт события и не даёт агенту устаревший отчёт",()=>{
  const s=withDemoJam(demoSnapshot,"archive",now);
  assert.equal(jamMode(s.jam,now),"archive");
  assert.ok(jamReport(s,now));
  assert.equal(jamReport(s,now,true),undefined);
  assert.deepEqual(jamEvents(s,now),[]);
  assert.equal(jamReport(s,now+4*DAY),undefined);
  assert.equal(withDemoJam(s,demoMode("unknown"),now).jamReport,undefined);
  assert.equal(demoSnapshot.jamReport,undefined);
});
