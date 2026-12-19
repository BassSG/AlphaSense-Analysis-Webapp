// Transactional intent + durable delivery retries. Never instructs broker Entry/Fill.
const TAPRO_CMD_PROTOCOL='C2P-COMMANDS-20261019-v1';
const TAPRO_CMD_ISSUER='1X9dfOmNNcGzEj2ZBve-egETaBT6Vvl5m2CODgxPQ9P-n6kk7aRFocJPw';
const TAPRO_CMD_PREFIX='C2P_OUT_';
const TAPRO_CMD_PLACEMENT_CAPACITY=200,TAPRO_CMD_CONTROL_RESERVE=20;
function taproCommandHash_(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('').slice(0,32);}
function taproCommandLock_(fn){
  const lock=LockService.getScriptLock(),owned=lock.hasLock();
  if(!owned&&!lock.tryLock(5000))throw Error('COMMAND_OUTBOX_BUSY');
  try{return fn();}finally{if(!owned)lock.releaseLock();}
}
function taproCommandBuild_(runId,symbol,username,state,manualReason){
  if(!manualReason&&typeof taproBrokerCancelledBeforeEntry_==='function'&&taproBrokerCancelledBeforeEntry_(state))return null;
  const p=state?.plan;if(!p||!['buy','sell'].includes(p.side)||state.signature!==[p.entry,p.sl,p.tp1].join('|')||
    !/^RUN-[A-Za-z0-9-]{1,60}$/.test(runId)||!username||username.length>120||/["\\\x00-\x1f]/.test(username)||
    state.version!==TAPRO_LIFECYCLE_VERSION||(state.synced===false&&!manualReason)||
    ![p.entry,p.sl,p.tp1,state.publishedTs,state.expiresTs].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0))return null;
  let action,revision,reason;
  if(state.pendingCancellation&&!state.pendingCancellation.resolved){action='CANCEL_PENDING';revision=3;reason=state.pendingCancellation.evidence.reason;}
  else if(manualReason){action='CANCEL_PENDING';revision=3;reason=manualReason;}
  else if(state.phase==='CLOSED'){
    // The v10/v11 wire reason denotes a touched closing boundary, not P&L.
    // Both levels may have been touched without knowing which closed first.
    const publicationFlat=state.entryKnown===false && state.publicationTracking?.version==='PUBLICATION-RECOVERY-20261030-v1' &&
      state.reviewResolution?.basis==='PUBLICATION-RECOVERY-20261030-v1' &&
      ['pending','open'].every(k=>state.publicationTracking[k]?.phase==='CLOSED');
    const uncertain=state.exitType==='UNRESOLVED'&&(state.entryKnown===true||publicationFlat)&&state.reviewResolution?.version===TAPRO_REVIEW_RESOLUTION_VERSION&&
      state.reviewResolution.chartFlatConfirmed===true&&['SL','TP1'].includes(state.reviewResolution.closeCommandReason);
    const close=['TP1','SL'].includes(state.exitType)||uncertain;action=close?'CLOSE_PLAN':'CANCEL_PENDING';revision=close?4:3;
    reason=uncertain?state.reviewResolution.closeCommandReason:close?state.exitType:state.reason||state.exitType||'PLAN_ENDED';
  }else if(['OPEN','REVIEW'].includes(state.phase)){action='HOLD';revision=2;reason='NO_NEW_ENTRY';}
  else if(state.phase==='WAITING'&&state.brokerExecution&&state.brokerExecution.state!=='PENDING')return null;
  else if(state.phase==='WAITING'){action='PLACE_LIMIT';revision=1;reason='PUBLISHED_LIMIT';}
  else return null;
  return {event:'trade_command',protocol:TAPRO_CMD_PROTOCOL,issuer:TAPRO_CMD_ISSUER,
    eventId:'C2P-'+taproCommandHash_([TAPRO_CMD_ISSUER,username,runId,action].join('|')),
    ...(action==='PLACE_LIMIT'&&p.guardRevision===14&&p.atr>0&&Number.isFinite(p.atr)?
      {guardRevision:14,guardAtr:Number(p.atr.toFixed(8))}:{}),
    revision,action,runId,username,symbol,type:p.side==='buy'?'Buy Limit':'Sell Limit',
    entry:p.entry,sl:p.sl,tp1:p.tp1,publishedAt:Math.floor(state.publishedTs),expiresAt:Math.floor(state.expiresTs),reason:String(reason).slice(0,120),
    ...(state.exitType==='UNRESOLVED'?{outcome:'UNRESOLVED',closeEvidence:state.reviewResolution?.basis}: {})};
}
// Receiver acknowledgement is delivery evidence, not broker-fill confirmation.
// Never create a new plan while a preceding close command is still undelivered.
function taproCommandPendingClose_(username){
  return Object.entries(PropertiesService.getScriptProperties().getProperties())
    .filter(([key])=>key.startsWith(TAPRO_CMD_PREFIX)).some(([,raw])=>{
      const d=JSON.parse(raw);return d.command?.username===username&&((d.command.action==='CLOSE_PLAN'&&!d.deliveredAt)||
        (d.command.action==='CANCEL_PENDING'&&(/^PENDING_NEW_(SUPPORT|RESISTANCE)_BEFORE_TP$/.test(d.command.reason)||['PENDING_ADVERSE_APPROACH','PENDING_CHART_END_BEFORE_ENTRY'].includes(d.command.reason))&&!d.cancelEvidenceConfirmed));
    });
}
function taproCommandObserve_(runId,symbol,username,state,manualReason){
  if(!manualReason&&state?.phase==='WAITING'&&typeof taproPlanRemoved_==='function'&&taproPlanRemoved_(runId,username))return false;
  const x=taproCommandBuild_(String(runId),String(symbol),String(username),state,manualReason);if(!x)return false;
  return taproCommandLock_(()=>{
    const props=PropertiesService.getScriptProperties(),key=TAPRO_CMD_PREFIX+taproCommandHash_(x.issuer+'|'+x.username+'|'+x.runId),all=props.getProperties();
    const now=Math.floor(Date.now()/1000);
    for(const [k,v]of Object.entries(all))if(k.startsWith(TAPRO_CMD_PREFIX)){
      const d=JSON.parse(v);if(d.deliveredAt&&d.command.revision>=3&&now-d.deliveredAt>14*86400){props.deleteProperty(k);delete all[k];}
    }
    const old=all[key]?JSON.parse(all[key]):null;
    if(old&&old.command.revision>=x.revision)return false; // Never resurrect a revoked/ended plan.
    const limit=TAPRO_CMD_PLACEMENT_CAPACITY+(x.action==='PLACE_LIMIT'?0:TAPRO_CMD_CONTROL_RESERVE);
    if(!old&&Object.keys(all).filter(k=>k.startsWith(TAPRO_CMD_PREFIX)).length>=limit)throw Error('COMMAND_OUTBOX_CAPACITY');
    props.setProperty(key,JSON.stringify({command:x,deliveredAt:null,attempts:0}));return true;
  });
}
function taproCommandObserveSafe_(runId,symbol,username,state,manualReason){
  try{return taproCommandObserve_(runId,symbol,username,state,manualReason);}
  catch(error){
    const reason=error.message==='COMMAND_OUTBOX_CAPACITY'?'COMMAND_OUTBOX_CAPACITY':'COMMAND_OUTBOX_WRITE_FAILED';
    Logger.log('COMMAND_SYNC_WAIT '+runId+' '+reason);return false;
  }
}
function taproCommandReconcileRows_(rows){
  const col=(rows[0]||[]).indexOf('Lifecycle JSON');if(col<0)return;
  const now=Date.now()/1000;
  for(const row of rows.slice(1)){
    if(typeof taproIsAllindyPaperRow_==='function'&&taproIsAllindyPaperRow_(row,rows[0]))continue;
    if(row[8]!=='Entry'||!row[7]||!row[9])continue;
    let s;try{s=JSON.parse(row[col]||'null');}catch(_){continue;}
    // Bound bootstrap to recent plans; never turn an expired historical WAIT into a new order.
    if(!s||s.publishedTs<now-7*86400||s.publishedTs>now)continue;
    if(typeof taproBrokerCancelledBeforeEntry_==='function'&&taproBrokerCancelledBeforeEntry_(s))continue;
    const cancelled=row[6]==='Cancelled'&&!s.entryKnown;
    const expired=s.phase==='WAITING'&&s.expiresTs<=now;
    taproCommandObserveSafe_(row[7],row[2],row[9],s,cancelled?'USER_CANCELLED':expired?'WAIT_TIMEOUT':null);
  }
}
function taproCommandCancelRows_(rows,runId,symbol,username,reason){
  const col=(rows[0]||[]).indexOf('Lifecycle JSON');
  const owned=rows.slice(1).filter(r=>String(r[7])===String(runId)&&(!symbol||r[2]===symbol)&&(!username||String(r[9]).toLowerCase()===String(username).toLowerCase()));
  const row=owned.find(r=>r[8]==='Entry')||owned[0];if(!row)return;
  if(typeof taproIsAllindyPaperRow_==='function'&&taproIsAllindyPaperRow_(row,rows[0]))return;
  let state;try{state=col>=0?JSON.parse(row[col]||'null'):null;}catch(_){state=null;}
  if(!taproCommandBuild_(String(row[7]),String(row[2]),String(row[9]),state,reason||'USER_CANCELLED')){
    // Recover immutable levels from the durable publication if the source row was interrupted/corrupted.
    const key=TAPRO_CMD_PREFIX+taproCommandHash_(TAPRO_CMD_ISSUER+'|'+row[9]+'|'+row[7]);
    let prior;try{prior=JSON.parse(PropertiesService.getScriptProperties().getProperty(key)||'null')?.command;}catch(_){prior=null;}
    if(!prior)throw Error('COMMAND_CANCEL_STATE_UNAVAILABLE');
    state={version:TAPRO_LIFECYCLE_VERSION,synced:true,signature:[prior.entry,prior.sl,prior.tp1].join('|'),
      publishedTs:prior.publishedAt,expiresTs:prior.expiresAt,
      plan:{entry:prior.entry,sl:prior.sl,tp1:prior.tp1,side:prior.type==='Buy Limit'?'buy':'sell'}};
  }
  // Persist cancellation BEFORE deleting the only source row. Failure blocks deletion.
  taproCommandObserve_(row[7],row[2],row[9],state,reason||'USER_CANCELLED');
}
function taproCommandSend_(command){
  let response;
  try{
    response=UrlFetchApp.fetch(ANALYTICS_ENDPOINT,{method:'post',contentType:'application/json',payload:JSON.stringify(command),
      muteHttpExceptions:true,followRedirects:true,validateHttpsCertificates:true});
  }catch(_){return {ok:false,error:'RECEIVER_TRANSPORT_UNAVAILABLE'};}
  const http=response.getResponseCode();
  let body;
  try{body=JSON.parse(response.getContentText());}
  catch(_){return {ok:false,error:'RECEIVER_INVALID_RESPONSE',http};}
  if(http===200&&body?.ok===true&&body.eventId===command.eventId)return {ok:true,http};
  const code=body?.error;
  const error=typeof code==='string'&&/^[A-Z][A-Z0-9_]{1,62}$/.test(code)
    ?code:body?.ok===true?'RECEIVER_ACK_MISMATCH':'RECEIVER_REJECTED';
  return {ok:false,error,http};
}
function taproCommandFlush_(){
  return taproCommandLock_(()=>{
    const props=PropertiesService.getScriptProperties(),now=Math.floor(Date.now()/1000);
    const queued=Object.entries(props.getProperties()).filter(([k])=>k.startsWith(TAPRO_CMD_PREFIX))
      .map(([key,raw])=>({key,data:JSON.parse(raw)})).filter(x=>!x.data.deliveredAt)
      .sort((a,b)=>b.data.command.revision-a.data.command.revision||a.data.command.publishedAt-b.data.command.publishedAt).slice(0,4);
    let delivered=0;
    for(const {key,data}of queued){
      if(data.command.action==='PLACE_LIMIT'&&typeof NEWS_GUARD_ENABLED!=='undefined'&&NEWS_GUARD_ENABLED){
        const guard=typeof taproNewsFilterCommand_==='function'?taproNewsFilterCommand_(data.command):{allow:false};
        if(!guard.allow){Logger.log('COMMAND_NEWS_WAIT: placement deferred; cancellation/close retries remain enabled');continue;}
        if(guard.command.eventId!==data.command.eventId){
          data.command=guard.command;data.attempts=0;
          props.setProperty(key,JSON.stringify(data)); // Revoke durably before transmitting the new revision.
        }
      }
      data.attempts++;
      const reply=taproCommandSend_(data.command);
      if(reply.ok){
        data.deliveredAt=now;
        delete data.lastError;
        delivered++;
      }else{
        data.lastError=reply.error;
        Logger.log('COMMAND_SYNC_WAIT '+data.command.runId+' '+data.command.action+' '+reply.error+
          (reply.http?' HTTP '+reply.http:''));
      }
      props.setProperty(key,JSON.stringify(data));
    }
    return {attempted:queued.length,delivered};
  });
}
function taproCommandFlushSafe_(){try{return taproCommandFlush_();}catch(_){Logger.log('COMMAND_SYNC_WAIT: flush deferred');return {attempted:0,delivered:0};}}

// Read-only operator check. No queue reconciliation, AI, Sheet writes or orders.
function diagnoseTradeCommandBridge(){
  taproPaperRequireOperator_();
  const url=ANALYTICS_ENDPOINT.replace(/([?&]mode=)[^&]*/,'$1command_health');
  const r=UrlFetchApp.fetch(url,{method:'get',muteHttpExceptions:true,followRedirects:true,validateHttpsCertificates:true});
  let data;try{data=JSON.parse(r.getContentText());}catch(_){data={};}
  const result={protocol:TAPRO_CMD_PROTOCOL,receiverReady:r.getResponseCode()===200&&data.ok===true&&data.protocol===TAPRO_CMD_PROTOCOL,
    receiverCapacity:data.capacity||null,paidAiCalls:0,brokerOrders:0,sheetWrites:0};
  Logger.log('TRADE_COMMAND_BRIDGE '+JSON.stringify(result));return result;
}
