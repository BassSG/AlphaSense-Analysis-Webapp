const TAPRO_EXEC_VERSION='C2P-EXECUTION-20261112-v1';
function taproExecutionHealth_(params){
  const configured=PropertiesService.getScriptProperties().getProperty('EA_PULL_TOKEN');
  const legacy=/[?&]token=([^&]+)/.exec(ANALYTICS_ENDPOINT),expected=String(configured||(legacy?decodeURIComponent(legacy[1]):''));
  let result={ok:false,error:'UNAUTHORIZED'};
  if(expected&&String(params.token||'')===expected)try{
    const r=UrlFetchApp.fetch(taproExecutionUrl_(),{muteHttpExceptions:true,followRedirects:true}),d=JSON.parse(r.getContentText());
    result={ok:true,version:TAPRO_EXEC_VERSION,receiverReady:r.getResponseCode()===200&&d.ok===true&&d.version===TAPRO_EXEC_VERSION,
      reportedExecutions:Array.isArray(d.records)?d.records.length:0,gapRecovery:typeof TAPRO_PRICE_GAP_VERSION==='string'?TAPRO_PRICE_GAP_VERSION:null,maxRR:TAPRO_BALANCED_INPUTS.maxRR,minStopATR:TAPRO_BALANCED_INPUTS.minStopATR,entrySafetyVersion:TAPRO_ENTRY_SAFETY_VERSION,entrySafetyInputs:TAPRO_ENTRY_SAFETY_INPUTS,paidAiCalls:0,brokerOrders:0,sheetWrites:0};
  }catch(_){result={ok:false,error:'EXECUTION_RECEIVER_UNAVAILABLE'};}
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}
function taproExecutionUrl_(){return ANALYTICS_ENDPOINT.replace(/([?&]mode=)[^&]*/,'$1execution_feed')+'&username='+encodeURIComponent(Username);}
function taproExecutionChoice_(records,primary){
  const chosen=primary?records.filter(x=>x.consumer===primary):records;
  if(!chosen.length)return null;
  if(new Set(chosen.map(x=>x.consumer+'|'+x.orderTicket)).size!==1)return {conflict:true};
  return chosen[0];
}
function taproCancelTiming_(request,x,status){
  const signal=request?.evidence?.confirmedTs||request?.evidence?.asOf||x.cancelEvidence?.asOf||x.pendingGuard?.asOf;
  const requested=request?.requestedTs||x.cancelEvidence?.requestedAt||x.pendingGuard?.requestedAt;
  const fill=x.timeQuality==='CAPTURED_SERVER_OFFSET'&&x.entryUtc>0?x.entryUtc:null;
  const delta=(a,b)=>a>0&&b>0?Number((a-b).toFixed(3)):null;
  return {status,signalTs:signal||null,requestedTs:requested||null,entryTs:fill,
    signalToRequestSec:delta(requested,signal),requestAfterEntrySec:delta(requested,fill)};
}
function taproBrokerCancelledBeforeEntry_(state){
  const execution=state?.brokerExecution;
  return execution?.state==='CANCELLED' && execution.entryVolume===0 && execution.exitVolume===0 &&
    execution.entryUtc===0 && String(execution.positionId)==='0' && String(execution.lastDeal)==='0';
}
function taproExecutionState_(state,x){
  if(!state?.plan||state.signature!==[x.entry,x.sl,x.tp1].join('|'))return null;
  if(state.phase==='CLOSED'&&x.state==='PENDING')return null;
  if(state.brokerExecution?.eventId===x.eventId&&state.synced===true)return null;
  const s=JSON.parse(JSON.stringify(state));s.brokerExecution=x;s.synced=true;
  // Continue measuring the chart after a safety cancellation. The signal row
  // projects the confirmed MT5 cancellation separately from this chart state.
  const strategySafetyCancel=['PENDING_ADVERSE_APPROACH','PENDING_NEW_SUPPORT_BEFORE_TP','PENDING_NEW_RESISTANCE_BEFORE_TP','PENDING_CHART_END_BEFORE_ENTRY'].includes(x.cancelReason);
  if(state.phase==='WAITING'&&x.state==='CANCELLED'&&strategySafetyCancel)s.strategyTracking=true;
  else if(state.phase==='WAITING'&&x.state==='CANCELLED'){
    s.phase='CLOSED';s.exitType='EXPIRED';s.reason='EA_CONFIRMED_CANCELLED';s.strategyTracking=false;
  }
  else if(['WAITING','OPEN'].includes(state.phase))s.strategyTracking=true;
  if(x.state!=='PENDING'&&s.pendingCancellation)s.pendingCancellation.resolved=true;
  if(x.state!=='PENDING'&&(s.pendingCancellation||x.cancelEvidence||x.pendingGuard)){
    s.cancelAudit=taproCancelTiming_(s.pendingCancellation,x,x.entryVolume>0?'FILL_AND_CANCEL_RACE':'CANCEL_CONFIRMED');
  }
  return s;
}
function taproExecutionConstrainProjection_(previous,next,events){
  // Execution state never projects over the independent chart strategy replay.
}
function taproExecutionReconcile_(sheet,rows,columns){
  try{
    const r=UrlFetchApp.fetch(taproExecutionUrl_(),{muteHttpExceptions:true,followRedirects:true});
    const data=JSON.parse(r.getContentText());
    if(r.getResponseCode()!==200||data.ok!==true||data.version!==TAPRO_EXEC_VERSION||data.username!==Username||
      Math.abs(Date.now()/1000-data.generatedAt)>300||!Array.isArray(data.records))return;
    const primary=PropertiesService.getScriptProperties().getProperty('EA_PRIMARY_CONSUMER')||'',signals=taproLifecycleReadSignals_();
    const groups={};for(const x of data.records){if(x.version===TAPRO_EXEC_VERSION&&x.username===Username){groups[x.runId]=groups[x.runId]||[];groups[x.runId].push(x);}}
    for(const [runId,records]of Object.entries(groups)){
      if(typeof taproPlanRemoved_==='function'&&taproPlanRemoved_(runId,Username))continue;
      const group=rows.slice(1).map((row,i)=>({row,index:i+2})).filter(x=>x.row[7]===runId&&x.row[9]===Username);
      const entry=group.find(x=>x.row[8]==='Entry');if(!entry||!signals.byRun[runId])continue;
      const x=taproExecutionChoice_(records,primary);
      if(!x||x.conflict){if(x?.conflict)sheet.getRange(entry.index,columns['Status Reason']+1).setValue('EA_ACCOUNT_CONFLICT');continue;}
      let state;try{state=JSON.parse(entry.row[columns['Lifecycle JSON']]);}catch(_){continue;}
      const next=taproExecutionState_(state,x);if(!next)continue;
      next.synced=false;
      const raw=JSON.stringify(next);sheet.getRange(entry.index,columns['Lifecycle JSON']+1).setValue(raw);entry.row[columns['Lifecycle JSON']]=raw;
      taproLifecycleApplyRows_(sheet,columns,group,next);taproLifecycleSyncSignal_(signals,runId,next,next.plan);
      if(state.pendingCancellation&&x.state!=='PENDING'){
        taproCancelEvidenceStored_(runId,Username);
        if(x.state==='CANCELLED')taproQueueReanalysis_(runId);
      }
      if(!state.pendingCancellation&&x.state==='CANCELLED'&&x.cancelReason==='PENDING_ADVERSE_APPROACH')taproQueueReanalysis_(runId);
      const book=sheet.getParent(),log=book.getSheetByName('EAExecutionLog')||book.insertSheet('EAExecutionLog');
      if(!log.getLastRow())log.appendRow(['Event ID','Received UTC','Run ID','Username','Consumer','State','Order Ticket','Position ID','Last Deal','Entry Price','Exit Price','Net PnL','Initial Risk Cash','Realized R','Evidence JSON']);
      const last=log.getLastRow(),known=last>1?log.getRange(Math.max(2,last-999),1,Math.min(1000,last-1),1).getValues().some(r=>r[0]===x.eventId+'|'+x.consumer):false;
      if(!known)log.appendRow([x.eventId+'|'+x.consumer,new Date().toISOString(),runId,Username,x.consumer,x.state,x.orderTicket,x.positionId||'',x.lastDeal||'',x.entryPrice,x.exitPrice,x.netPnl,x.riskCash,x.state==='CLOSED'&&x.riskCash>0?x.netPnl/x.riskCash:'',JSON.stringify(next.cancelAudit?{...x,cancelAudit:next.cancelAudit}:x)]);
      next.synced=true;const committed=JSON.stringify(next);sheet.getRange(entry.index,columns['Lifecycle JSON']+1).setValue(committed);entry.row[columns['Lifecycle JSON']]=committed;
    }
  }catch(_){Logger.log('EA_EXECUTION_SYNC_DEFERRED');}
}
