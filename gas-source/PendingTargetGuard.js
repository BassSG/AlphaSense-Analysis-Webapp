// Inputs: cancel-only revalidation. Frozen per publication; no AI calls.
const PENDING_TARGET_GUARD_ENABLED = true;
// User selected live cancellation followed by one fresh analysis on 2 Nov.
const PENDING_TARGET_GUARD_MODE = 'CANCEL';
const PENDING_TARGET_REACTION_ATR = 0.50;
const PENDING_TARGET_CLEARANCE_ATR = 0.10;
const PENDING_TARGET_MAX_DATA_AGE_SECONDS = 120;
const TAPRO_TARGET_GUARD_VERSION = 'PENDING-TARGET-20261102-v1';
function taproFreezeTargetGuard_() {
  return PENDING_TARGET_GUARD_ENABLED ? {version:TAPRO_TARGET_GUARD_VERSION,
    mode:PENDING_TARGET_GUARD_MODE,reactionATR:PENDING_TARGET_REACTION_ATR,clearanceATR:PENDING_TARGET_CLEARANCE_ATR} : null;
}
// Streaming closed 1m -> complete M5 bars. Two closed bars on each side of a
// pivot are required. Detection never ends a replay: a later fill takes priority.
function taproTargetGuardStep_(plan,state,b) {
  const p=plan.targetGuard;
  if(!p||p.version!==TAPRO_TARGET_GUARD_VERSION||state.phase!=='WAITING'||state.entryKnown||
    plan.marketDataSource!=='MT5'||!(plan.atr>0)||![p.reactionATR,p.clearanceATR].every(x=>Number.isFinite(x)&&x>0))return;
  const bucket=Math.floor(b.t/300)*300;
  if(bucket<plan.publishedTs)return;
  let q=state.targetGuardState;
  if(!q||q.version!==p.version)q={version:p.version,bars:[],nextTs:bucket};
  if(q.nextTs!==b.t){q.bars=[];q.partial=null;q.candidate=null;}
  if(!q.partial){
    if(b.t!==bucket){q.nextTs=b.t+60;state.targetGuardState=q;return;}
    q.partial={t:bucket,h:b.h,l:b.l,c:b.c,n:0};
  }
  const z=q.partial;z.h=Math.max(z.h,b.h);z.l=Math.min(z.l,b.l);z.c=b.c;z.n++;
  q.nextTs=b.t+60;state.targetGuardState=q;
  if(q.nextTs%300!==0)return;
  q.partial=null;
  if(z.n!==5){q.bars=[];q.candidate=null;return;}
  const buy=plan.side==='buy',buffer=Math.max(plan.spread*2,plan.atr*p.clearanceATR);
  if(q.candidate&&(buy?z.c>q.candidate.level+buffer:z.c<q.candidate.level-buffer))q.candidate=null;
  q.bars.push(z);q.bars=q.bars.slice(-5);
  if(q.bars.length!==5||q.bars.some((x,i)=>i&&x.t-q.bars[i-1].t!==300))return;
  const pivot=q.bars[2],others=q.bars.filter((_,i)=>i!==2),right=q.bars.slice(3);
  const level=buy?pivot.h:pivot.l;
  const extremum=others.every(x=>buy?level>x.h:level<x.l);
  const reaction=buy?level-Math.min(...right.map(x=>x.l)):Math.max(...right.map(x=>x.h))-level;
  const between=buy?level>plan.entry+buffer&&level<plan.tp1-buffer:level<plan.entry-buffer&&level>plan.tp1+buffer;
  if(extremum&&between&&reaction>=Math.max(plan.atr*p.reactionATR,plan.spread*2)){
    const candidate={level,pivotTs:pivot.t,confirmedTs:q.nextTs,reaction,buffer,
      reason:buy?'PENDING_NEW_RESISTANCE_BEFORE_TP':'PENDING_NEW_SUPPORT_BEFORE_TP'};
    // Keep the nearest unbroken obstacle; never tune target/stop to rescue a plan.
    if(!q.candidate||(buy?level<q.candidate.level:level>q.candidate.level))q.candidate=candidate;
  }
}

function taproPendingReceipt_(runId,username){
  let url=ANALYTICS_ENDPOINT.replace(/([?&]mode=)[^&]*/,'$1command_status');
  if(!/[?&]mode=/.test(url))url+=(url.includes('?')?'&':'?')+'mode=command_status';
  url+='&username='+encodeURIComponent(username)+'&runId='+encodeURIComponent(runId);
  try{
    const r=UrlFetchApp.fetch(url,{method:'get',muteHttpExceptions:true,validateHttpsCertificates:true});
    const x=JSON.parse(r.getContentText());
    if(r.getResponseCode()!==200||x.ok!==true||x.protocol!==TAPRO_CMD_PROTOCOL||x.runId!==runId||x.username!==username)return null;
    return x;
  }catch(_){return null;}
}

function taproPendingTargetApply_(runId,symbol,username,state,plan,nowTs,events){
  const requested=state.pendingCancellation;
  const candidate=state.targetGuardState?.candidate||state.approachCancelCandidate;
  if(!requested&&(!plan.targetGuard||!candidate||state.phase!=='WAITING'||state.entryKnown||state.dataIssue||
    nowTs-state.cursorTs>PENDING_TARGET_MAX_DATA_AGE_SECONDS||state.cursorTs>nowTs))return;
  if(requested?.resolved)return;
  const broker=state.brokerExecution;
  if(!requested&&broker&&(broker.state!=='PENDING'||broker.entryVolume>0)){
    // The chart can lag a receipt. Never revoke an order already filled at the broker.
    if(!state.cancelAudit&&broker.entryVolume>0){
      state.cancelAudit=taproCancelTiming_({evidence:candidate},broker,'CANCEL_SUPPRESSED_BROKER_FILL');
      events.push({type:'CANCEL_SUPPRESSED_BROKER_FILL',reason:candidate.reason,t:nowTs,evidence:state.cancelAudit});
    }
    return;
  }
  if(!requested&&plan.targetGuard.mode!=='CANCEL'){
    const key=candidate.pivotTs+'|'+candidate.level;
    if(state.targetGuardShadowKey!==key){
      state.targetGuardShadowKey=key;
      state.cancelSyncStatus='TARGET_RECHECK_SHADOW';
      events.push({type:'TARGET_RECHECK_SHADOW',reason:candidate.reason,t:nowTs,
        evidence:{...candidate,mode:'SHADOW',wouldCancel:true,brokerCommandSent:false,
          entry:plan.entry,sl:plan.sl,tp1:plan.tp1,version:TAPRO_TARGET_GUARD_VERSION}});
    }
    return;
  }
  const receipt=taproPendingReceipt_(runId,username);
  const record=(code,evidence)=>{events.push({type:code,reason:code,t:nowTs,evidence});};
  if(!requested){
    // Legacy EA ACK only means APPLIED; it cannot certify no position was filled.
    if(!receipt?.cancelEvidenceReady){
      if(state.cancelSyncStatus!=='EA_RECEIPT_UPGRADE_REQUIRED')record('EA_RECEIPT_UPGRADE_REQUIRED',candidate);
      state.cancelSyncStatus='EA_RECEIPT_UPGRADE_REQUIRED';return;
    }
    state.pendingCancellation={version:TAPRO_TARGET_GUARD_VERSION,requestedTs:nowTs,evidence:candidate};
    state.cancelSyncStatus='CANCEL_REQUESTED';state.reason='CANCEL_REQUESTED';
    record('CANCEL_REQUESTED',candidate);return;
  }
  if(!receipt||receipt.action!=='CANCEL_PENDING'||receipt.reason!==requested.evidence.reason||!receipt.cancelEvidenceReady){
    state.cancelSyncStatus='CANCEL_REQUESTED';return;
  }
  const results=receipt.consumers||[];
  if(!results.length||results.some(x=>x.eventId!==receipt.eventId||x.evidenceVersion!==TAPRO_TARGET_GUARD_VERSION))return;
  if(results.every(x=>x.brokerState==='PENDING_CANCELLED')){
    state.phase='CLOSED';state.entryKnown=false;state.entryTs=null;state.exitType='EXPIRED';state.exitTs=nowTs;
    state.reason=requested.evidence.reason;state.cancelSyncStatus='EA_CANCEL_CONFIRMED';state.dataIssue='';
    state.pendingCancellation.receipt={at:nowTs,consumers:results};
    state.pendingCancellation.resolved=true;taproCancelEvidenceStored_(runId,username);taproQueueReanalysis_(runId);
    events.splice(0,events.length);record('EA_CANCEL_CONFIRMED',requested.evidence);
  }else if(results.every(x=>x.brokerState==='POSITION_OPEN')){
    state.cancelSyncStatus='FILLED_BEFORE_CANCEL';
    if(state.entryKnown){requested.resolved=true;taproCancelEvidenceStored_(runId,username);}
    if(!state.entryKnown){state.dataIssue='BROKER_FILL_WAITING_PRICE_EVIDENCE';}
    if(!requested.fillReported){record('FILLED_BEFORE_CANCEL',requested.evidence);requested.fillReported=true;}
  }else if(results.some(x=>['POSITION_OPEN','HISTORY_FILLED'].includes(x.brokerState))){
    state.phase='REVIEW';state.reason='BROKER_CANCEL_OUTCOME_REVIEW';state.cancelSyncStatus='BROKER_CANCEL_OUTCOME_REVIEW';
    if(!requested.reviewReported){record(state.reason,results);requested.reviewReported=true;}
  }
}
function taproCancelEvidenceStored_(runId,username){
  const props=PropertiesService.getScriptProperties(),key=TAPRO_CMD_PREFIX+taproCommandHash_(TAPRO_CMD_ISSUER+'|'+username+'|'+runId);
  const d=JSON.parse(props.getProperty(key)||'null');
  if(d?.command.action==='CANCEL_PENDING'){d.cancelEvidenceConfirmed=Date.now()/1000;props.setProperty(key,JSON.stringify(d));}
}
function diagnosePendingTargetGuard(){
  const result={version:TAPRO_TARGET_GUARD_VERSION,policy:taproFreezeTargetGuard_(),
    paidAiCalls:0,brokerOrders:0,sheetWrites:0};
  Logger.log('PENDING_TARGET_GUARD '+JSON.stringify(result));return result;
}
function taproQueueReanalysis_(runId){
  const p=PropertiesService.getScriptProperties();
  if(p.getProperty('TAPRO_RECHECK_RELEASED_RUN')===runId)return;
  p.setProperties({TAPRO_RECHECK_RELEASED_RUN:runId,TAPRO_RECHECK_SCAN_ONCE:String(Date.now())});
}
