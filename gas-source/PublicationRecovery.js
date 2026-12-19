// A publication minute cannot prove fill timing. Track BOTH possibilities:
// already filled in that minute, and still pending at the next minute.
// Branch timestamps are hypothetical internal state, never reported as fills.
const TAPRO_PUBLICATION_RECOVERY_VERSION='PUBLICATION-RECOVERY-20261030-v1';
function taproPublicationRecoverable_(s) {
  return s?.phase==='REVIEW' && s.plan?.marketDataSource==='MT5' && s.entryKnown===false &&
    s.entryTs===null && Number.isFinite(s.publishedTs) && s.publishedTs%60!==0 &&
    Number.isFinite(s.cursorTs) && s.cursorTs%60===0 &&
    (s.reason==='PUBLICATION_CANDLE_ENTRY_TIME_UNKNOWN' && s.cursorTs===Math.ceil(s.publishedTs/60)*60 ||
     s.reason==='PUBLICATION_ENTRY_TRACKING' && s.publicationTracking?.version===TAPRO_PUBLICATION_RECOVERY_VERSION);
}
function taproPublicationReduce_(plan,previous,inputBars,nowTs,closeSession) {
  const state=JSON.parse(JSON.stringify(previous)),events=[];
  const wait=code=>{state.dataIssue=code;return {state,events:[]};};
  if(state.signature!==[plan.entry,plan.sl,plan.tp1].join('|') || state.publishedTs!==plan.publishedTs)
    return wait('PUBLICATION_PLAN_CHANGED');
  let tracking=state.publicationTracking;
  if(!tracking) {
    // Revalidate original immutable source/geometry and the CLOSED boundary.
    const seed=taproLifecycleInitial_(plan);
    const checked=taproLifecycleReduceCore_(plan,seed,inputBars,nowTs,false);
    if(checked.state.reason!=='PUBLICATION_CANDLE_ENTRY_TIME_UNKNOWN')
      return wait(checked.state.dataIssue||checked.state.reason||'PUBLICATION_EVIDENCE_CHANGED');
    const t=Math.floor(plan.publishedTs/60)*60;
    const b=(inputBars||[]).find(b=>normalizeTsSec(b.t)===t);
    if(!b)return wait('PUBLICATION_CANDLE_MISSING');
    const pending={...seed,boundaryChecked:true};
    const open={...pending,phase:'OPEN',entryKnown:true,entryTs:plan.publishedTs};
    const buy=plan.side==='buy',possible=[];
    if(buy?b.l<=plan.sl:b.h+b.s>=plan.sl)possible.push('SL');
    if(buy?b.h>=plan.tp1:b.l+b.s<=plan.tp1)possible.push('TP1');
    tracking={version:TAPRO_PUBLICATION_RECOVERY_VERSION,fromTs:t,pending,open,possibleOutcomes:possible};
    events.push({type:'REVIEW_TRACKING',reason:'PUBLICATION_ENTRY_TRACKING',t:state.cursorTs});
  }
  if(tracking.version!==TAPRO_PUBLICATION_RECOVERY_VERSION || tracking.fromTs!==Math.floor(plan.publishedTs/60)*60 ||
    !Array.isArray(tracking.possibleOutcomes) || tracking.possibleOutcomes.some(x=>!['TP1','SL'].includes(x)) ||
    !['pending','open'].every(k=>tracking[k]?.signature===state.signature && tracking[k].publishedTs===state.publishedTs &&
      Number.isFinite(tracking[k].cursorTs) && tracking[k].cursorTs>=Math.ceil(state.publishedTs/60)*60))
    return wait('PUBLICATION_TRACKING_INVALID');
  for(const k of ['pending','open']) {
    tracking[k]=taproLifecycleReduceCore_(plan,tracking[k],inputBars,nowTs,closeSession).state;
  }
  state.publicationTracking=tracking;state.boundaryChecked=true;
  state.reason='PUBLICATION_ENTRY_TRACKING';state.entryKnown=false;state.entryTs=null;
  const branches=[tracking.pending,tracking.open],active=branches.filter(s=>s.phase!=='CLOSED');
  state.cursorTs=active.length?Math.min(...active.map(s=>s.cursorTs)):Math.max(...branches.map(s=>s.cursorTs));
  state.dataIssue=active.map(s=>s.dataIssue||(s.phase==='REVIEW'?s.reason:'')).find(Boolean)||'';
  if(!active.length) {
    // Both the unfilled and possibly-filled paths are terminal. Do not assign
    // a WIN/LOSS, even if every filled possibility appears to have the same exit.
    const outcomes=new Set(tracking.possibleOutcomes);
    for(const s of branches) {
      if(s.exitType==='UNRESOLVED')for(const x of s.reviewResolution?.possibleOutcomes||[])outcomes.add(x);
      else outcomes.add(['SL','TP1'].includes(s.exitType)?s.exitType:'NOT_FILLED');
    }
    const last=branches.filter(s=>['SL','TP1'].includes(s.exitType)||s.reviewResolution?.chartFlatConfirmed)
      .sort((a,b)=>b.exitTs-a.exitTs)[0];
    const reason=last?.reviewResolution?.closeCommandReason||last?.exitType;
    if(!['TP1','SL'].includes(reason))return wait('PUBLICATION_EXIT_EVIDENCE_MISSING');
    state.phase='CLOSED';state.exitType='UNRESOLVED';state.reason='PUBLICATION_ENTRY_OUTCOME_UNRESOLVED';
    state.exitTs=Math.max(...branches.map(s=>s.exitTs));state.dataIssue='';
    state.reviewResolution={version:TAPRO_REVIEW_RESOLUTION_VERSION,fromTs:tracking.fromTs,confirmedByTs:state.exitTs,
      possibleOutcomes:Array.from(outcomes),chartFlatConfirmed:true,closeCommandReason:reason,
      basis:TAPRO_PUBLICATION_RECOVERY_VERSION,exitMinuteExact:false,brokerFillConfirmed:false};
    events.push({type:'UNRESOLVED',reason:state.reason,t:state.exitTs});
  }
  return {state,events};
}
