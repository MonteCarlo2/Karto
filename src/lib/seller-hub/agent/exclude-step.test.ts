import assert from "node:assert/strict";
import {it} from "node:test";
import {exclusionError,removeRequest} from "./exclude-step";
import {programSteps,stepProgress,type Strategy,type StrategyState} from "./strategy";
const st = {steps:[{by:"program",action:{},day:0},{by:"program",action:{},after:{step:0,days:1},day:2},{by:"human",day:3}]} as unknown as Strategy;
it("не исключает выполненный или необходимый шаг",()=>{
  assert.match(exclusionError(st,{} as StrategyState,0)!,/зависимый/);
  assert.match(exclusionError(st,{doneSteps:[1]} as StrategyState,1)!,/выполнен/);
  assert.equal(exclusionError(st,{} as StrategyState,1),null);
});
it("не предлагает исключённые шаги и сохраняет номера",()=>{
  const plan={...st,steps:st.steps.map((s,i)=>({...s,excluded:i===1}))};
  assert.deepEqual(programSteps(plan).map(r=>r.index),[0]);
  assert.equal(stepProgress(plan,{} as StrategyState,0)[1]?.status,"skipped");
  assert.equal(removeRequest("Убери шаг №2"),1);
  assert.equal(removeRequest("не делай 3-й шаг"),2);
  assert.equal(removeRequest("как убрать шаг 2?"),null);
});