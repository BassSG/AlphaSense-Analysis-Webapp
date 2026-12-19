// Price gaps are uncertainty, never synthetic candles or broker execution proof.
const TAPRO_PRICE_GAP_VERSION='M5-BOUNDED-GAP-20261113-v1';
function taproGapEvidence_(plan,state,nextTs,m5,now,m1=[]){
  const from=state.cursorTs;
  if(plan.marketDataSource!=='MT5'||plan.sourceId!=='Eightcap-MT5-Live'||plan.priceBasis!=='Bid'||plan.point!==.01||
    state.phase!=='OPEN'||!state.entryKnown||!Number.isFinite(state.entryTs)||state.entryTs>=from||state.exitUncertainty||
    !Number.isSafeInteger(from)||!Number.isSafeInteger(nextTs)||from%60||nextTs%60||nextTs<=from||nextTs-from>240)return null;
  const start=Math.floor(from/300)*300,end=Math.ceil(nextTs/300)*300,selected=[];
  for(let t=start;t<end;t+=300){
    const found=(m5||[]).filter(b=>b.t===t);
    if(found.length!==1||t+300>now)return null;
    const b=found[0];if(!['o','h','l','c','s'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k]))||b.s<0||b.l<=0||
      b.h<Math.max(b.o,b.c,b.l)||b.l>Math.min(b.o,b.c,b.h))return null;
    if(m1.some(x=>x.t>=t&&x.t<t+300&&(x.h>b.h+.010001||x.l<b.l-.010001)))return null;
    selected.push(b);
  }
  if(!selected.length)return null;
  const possible=new Set();
  for(const b of selected){
    if(plan.side==='buy'){
      if(b.l<=plan.sl)possible.add('SL');if(b.h>=plan.tp1)possible.add('TP1');
    }else if(plan.side==='sell'){
      // M5 spread is not a maximum tick spread. An unseen Ask spike could hit SL.
      possible.add('SL');
      // Ask >= Bid: a Bid low above TP rules out a Sell TP in this entire M5 bar.
      if(b.l<=plan.tp1)possible.add('TP1');
    }else return null;
  }
  return {version:TAPRO_PRICE_GAP_VERSION,fromTs:from,toTs:nextTs,missingMinutes:(nextTs-from)/60,
    possibleOutcomes:Array.from(possible),bars:selected.map(b=>({...b})),basis:'CLOSED_M5_BID_BOUNDS_WITH_UNKNOWN_MISSING_SPREAD',brokerFillConfirmed:false};
}
function taproGapFinalize_(result){
  const s=result.state,u=s.priceGapUncertainty;
  if(!u||u.version!==TAPRO_PRICE_GAP_VERSION||s.phase!=='CLOSED'||!['SL','TP1'].includes(s.exitType))return result;
  const observed=s.exitType,possible=Array.from(new Set([...(u.possibleOutcomes||[]),observed]));
  s.reviewResolution={version:TAPRO_REVIEW_RESOLUTION_VERSION,fromTs:u.fromTs,confirmedByTs:s.exitTs,
    possibleOutcomes:possible,chartFlatConfirmed:true,closeCommandReason:observed,basis:TAPRO_PRICE_GAP_VERSION,
    exitMinuteExact:false,brokerFillConfirmed:false};
  s.exitType=possible.length===1?observed:'UNRESOLVED';
  s.reason=possible.length===1?'GAP_SAME_OUTCOME_CONFIRMED':'GAP_EXIT_ORDER_UNRESOLVED';s.dataIssue='';
  delete s.priceGapUncertainty;
  result.events=result.events.filter(e=>!['SL','TP1','UNRESOLVED'].includes(e.type));
  result.events.push({type:s.exitType,reason:s.reason,t:s.exitTs,evidence:s.reviewResolution});
  return result;
}
function taproGapReplay_(plan,result,bars,m5,now,closeSession){
  let events=result.events.slice();
  for(let i=0;i<8&&result.state.phase==='OPEN'&&result.state.dataIssue==='PRICE_HISTORY_GAP';i++){
    const s=result.state,next=bars.filter(b=>b.t>s.cursorTs&&b.t+60<=now).sort((a,b)=>a.t-b.t)[0];
    if(!next)break;
    const proof=taproGapEvidence_(plan,s,next.t,m5,now,bars);if(!proof)break;
    const seed=JSON.parse(JSON.stringify(s)),old=seed.priceGapUncertainty;
    seed.priceGapBridges=(seed.priceGapBridges||[]).concat(proof).slice(-8);
    const possible=Array.from(new Set([...(old?.possibleOutcomes||[]),...proof.possibleOutcomes]));
    if(possible.length)seed.priceGapUncertainty={version:TAPRO_PRICE_GAP_VERSION,fromTs:old?.fromTs||proof.fromTs,possibleOutcomes:possible};
    seed.cursorTs=next.t;seed.dataIssue='';
    // Move the cursor with explicit M5 evidence; never insert/rewrite a missing M1.
    result=taproLifecycleReduce_(plan,seed,bars,now,closeSession);
    events.push({type:'PRICE_GAP_BOUNDED',reason:TAPRO_PRICE_GAP_VERSION,t:proof.toTs,evidence:proof},...result.events);
    result.events=events;
  }
  return taproGapFinalize_(result);
}
function taproDataHold_(state,now){
  if(state.phase==='CLOSED')return false;
  if(state.brokerExecution?.state==='OPEN')return false;
  return !!state.priceGapUncertainty||(['PRICE_HISTORY_GAP','MT5_HISTORY_UNAVAILABLE','PRICE_DATA_NOT_CURRENT'].includes(state.dataIssue)&&
    Number.isFinite(state.cursorTs)&&now-state.cursorTs>=600);
}

// The PWA reads SignalLog independently of alert rows. Delete only the same run/user.
function taproRemoveSignalHistory_(runId,username){
  if(!/^RUN-[A-Za-z0-9-]{1,60}$/.test(String(runId))||!username)throw Error('DELETE_PLAN_ID_REQUIRED');
  taproRememberRemoval_(runId,username);
  const sheet=getSignalLogSheet(),rows=sheet.getDataRange().getValues(),head=rows[0]||[];
  const run=head.indexOf('Run ID'),user=head.indexOf('Username');
  if(run<0||user<0)throw Error('SIGNAL_HISTORY_SCHEMA_MISSING');
  for(let i=rows.length-1;i>0;i--)if(String(rows[i][run])===String(runId)&&String(rows[i][user]).toLowerCase()===String(username).toLowerCase())sheet.deleteRow(i+1);
}
