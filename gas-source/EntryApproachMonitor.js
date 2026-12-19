const TAPRO_APPROACH_MONITOR_VERSION='ENTRY-APPROACH-MONITOR-20261212-v3';
const TAPRO_APPROACH_MONITOR_START=1794388500;
const TAPRO_APPROACH_CANCEL_ENABLED=true;
const TAPRO_APPROACH_CANCEL_START=1794389520;
function taproApproachCancelCandidate_(plan,state,observed){
  if(!TAPRO_APPROACH_CANCEL_ENABLED||!plan||plan.publishedTs<TAPRO_APPROACH_CANCEL_START||
    !state||state.phase!=='WAITING'||state.entryKnown||state.dataIssue||!observed||
    observed.version!==TAPRO_APPROACH_MONITOR_VERSION||observed.available!==true||observed.blocked!==true)return null;
  return {...observed,reason:'PENDING_ADVERSE_APPROACH',confirmedTs:observed.asOf,
    action:'REQUEST_CANCEL_PENDING',notice:'Cancellation request; wait for broker execution evidence.'};
}
function taproObservePendingApproach_(plan,state,inputBars,nowSec){
  if(!plan||!state||plan.publishedTs<TAPRO_APPROACH_MONITOR_START||plan.marketDataSource!=='MT5'||
    state.phase!=='WAITING'||state.entryKnown||state.dataIssue||!Number.isFinite(nowSec)||!Number.isFinite(state.cursorTs))return null;
  const end=Math.floor(nowSec/60)*60;
  if(state.cursorTs<end||nowSec-state.cursorTs>120||state.cursorTs>nowSec||state.approachMonitor?.lastEnd===end)return null;
  const last=(inputBars||[]).find(b=>b.t===end-60);if(!last)return null;
  const quote=last.c+(plan.side==='buy'?last.s:0);
  const p=taproPendingPressure_(plan.side,plan.entry,plan.atr,quote,inputBars,nowSec,plan.guardRevision===14);
  if(!p.available)return null;
  return {...p,version:TAPRO_APPROACH_MONITOR_VERSION,policyVersion:TAPRO_ENTRY_SAFETY_VERSION,
    orderStatus:'CHART_WAITING_NOT_BROKER_CONFIRMED',action:p.blocked?'REQUEST_CANCEL_PENDING':'OBSERVE_ONLY'};
}
