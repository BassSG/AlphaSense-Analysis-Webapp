// Model-independent, deterministic monitoring. All decisions use closed 1m bars.
// Source prices are touch evidence, not broker fill confirmations.
const TAPRO_LIFECYCLE_VERSION = 'LIFECYCLE-20260924-v2';
const TAPRO_LIFECYCLE_QUEUE = { events: [], finals: [] };
const TAPRO_REVIEW_RESOLUTION_VERSION = 'MT5-REVIEW-RECOVERY-20261028-v1';

// Replay supported price ambiguities; invalid plans/source data remain blocked.
function taproLifecycleReviewRecoverable_(state) {
  if(typeof taproPublicationRecoverable_==='function'&&taproPublicationRecoverable_(state))return true;
  return state?.phase==='REVIEW' && state.plan?.marketDataSource==='MT5' && state.entryKnown===true &&
    Number.isFinite(state.entryTs) && state.entryTs>=state.publishedTs &&
    Number.isFinite(state.cursorTs) && state.cursorTs%60===0 && state.entryTs<=state.cursorTs &&
    ['ENTRY_EXIT_SAME_CANDLE','SL_TP_SAME_CANDLE'].includes(state.reason);
}

function taproLifecycleTs_(value) {
  if (value === '' || value === null || value === undefined) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) && ms > 0 ? ms / 1000 : null;
}

function taproLifecycleTimeout_(atr, spot, tradeType) {
  if (!(atr > 0 && spot > 0)) return 90 * 60;
  const tf = tradeType === 'scalping' ? 5 : tradeType === 'swingtrade' ? 60 : 15;
  let bars = tradeType === 'scalping' ? 10 : tradeType === 'swingtrade' ? 12 : 8;
  if (atr / spot < 0.0015) bars += 4;
  if (atr / spot > 0.004) bars -= 2;
  return Math.max(45, Math.min(180, bars * tf)) * 60;
}

function taproLifecycleInitial_(plan) {
  const published = plan.publishedTs;
  let expires=published+taproLifecycleTimeout_(plan.atr,plan.spot,plan.tradeType);
  if(plan.newsPendingDeadlineTs!==null&&plan.newsPendingDeadlineTs!==undefined){
    if(!Number.isFinite(plan.newsPendingDeadlineTs)||plan.newsPendingDeadlineTs<=published)throw Error('NEWS_PLAN_DEADLINE_PASSED');
    expires=Math.min(expires,plan.newsPendingDeadlineTs);
  }
  return { version:TAPRO_LIFECYCLE_VERSION, phase:plan.entryTs ? 'OPEN' : 'WAITING',
    publishedTs:published, cursorTs:plan.entryTs ? Math.floor(plan.entryTs / 60) * 60 + 60 : Math.ceil(published / 60) * 60,
    expiresTs:expires,
    entryTs:plan.entryTs || null, entryKnown:!!plan.entryTs, exitTs:null,
    reason:'', exitType:null, signature:[plan.entry,plan.sl,plan.tp1].join('|'), boundaryChecked:!!plan.entryTs };
}

// Pure reducer: no Sheets, network, notifications, or clock calls.
function taproLifecycleReduce_(plan, previous, inputBars, nowTs, closeSession = false) {
  if(typeof taproPublicationRecoverable_==='function'&&taproPublicationRecoverable_({...previous,plan}))
    return taproPublicationReduce_(plan,previous,inputBars,nowTs,closeSession);
  if(taproLifecycleReviewRecoverable_({...previous,plan})) {
    // Re-read the original ambiguous minute, not today's quote. Never turn a
    // missing/revised review candle into a fresh WAITING placement.
    const seed=JSON.parse(JSON.stringify(previous)),sameEntry=seed.entryTs===seed.cursorTs;
    seed.phase=sameEntry?'WAITING':'OPEN';seed.reason='';seed.dataIssue='';
    if(sameEntry){seed.entryKnown=false;seed.entryTs=null;}
    const result=taproLifecycleReduceCore_(plan,seed,inputBars,nowTs,closeSession);
    const originVerified=result.state.reviewResolution?.fromTs===previous.cursorTs||
      result.state.exitUncertainty?.fromTs===previous.cursorTs;
    if(result.state.phase==='WAITING' || !result.state.entryKnown || result.state.entryTs!==previous.entryTs ||
      !originVerified || (result.state.phase==='OPEN' && result.state.cursorTs===previous.cursorTs)) {
      const state=JSON.parse(JSON.stringify(previous));
      state.dataIssue=result.state.dataIssue || result.state.reason || 'REVIEW_CANDLE_EVIDENCE_UNAVAILABLE';
      return {state,events:[]};
    }
    result.events=result.events.filter(e=>e.type!=='Entry'); // Entry was already persisted.
    return result;
  }
  const result=taproLifecycleReduceCore_(plan,previous,inputBars,nowTs,closeSession);
  if(typeof taproPublicationRecoverable_==='function'&&taproPublicationRecoverable_({...result.state,plan}))
    return taproPublicationReduce_(plan,result.state,inputBars,nowTs,closeSession);
  return typeof taproGapFinalize_==='function'?taproGapFinalize_(result):result;
}

function taproLifecycleReduceCore_(plan, previous, inputBars, nowTs, closeSession = false) {
  const state = JSON.parse(JSON.stringify(previous));
  const events = [];
  if (['CLOSED','REVIEW'].includes(state.phase)) return {state,events};
  const review = reason => { state.phase='REVIEW';state.reason=reason;events.push({type:'REVIEW',reason,t:state.cursorTs}); };
  if (!['buy','sell'].includes(plan.side) || ![plan.entry,plan.sl,plan.tp1,plan.publishedTs].every(x=>Number.isFinite(x)&&x>0) ||
      (plan.side==='buy' ? !(plan.sl<plan.entry && plan.entry<plan.tp1) : !(plan.tp1<plan.entry && plan.entry<plan.sl))) {
    review('INVALID_PLAN_LEVELS');return {state,events};
  }
  if (state.signature !== [plan.entry,plan.sl,plan.tp1].join('|')) {
    review('PLAN_LEVELS_CHANGED');return {state,events};
  }
  const buy=plan.side==='buy', tol=Math.max(0, Number(plan.spread)||0),mt5=plan.marketDataSource==='MT5';
  if(state.exitUncertainty && (state.phase!=='OPEN'||!state.entryKnown||
    state.exitUncertainty.version!==TAPRO_REVIEW_RESOLUTION_VERSION||
    !Number.isFinite(state.exitUncertainty.fromTs)||state.exitUncertainty.fromTs!==state.entryTs||
    !Array.isArray(state.exitUncertainty.possibleOutcomes)||!state.exitUncertainty.possibleOutcomes.length||
    state.exitUncertainty.possibleOutcomes.some(x=>!['SL','TP1'].includes(x)))) {
    review('INVALID_REVIEW_TRACKING_STATE');return {state,events};
  }
  const expiryReason=Number.isFinite(plan.newsPendingDeadlineTs)&&state.expiresTs===plan.newsPendingDeadlineTs
    ?'NEWS_PENDING_DEADLINE':'WAIT_TIMEOUT';
  if(mt5 && (plan.sourceId!=='Eightcap-MT5-Live'||plan.priceBasis!=='Bid'||plan.point!==0.01)) {
    state.dataIssue='MT5_FROZEN_SOURCE_INVALID';return {state,events};
  }
  if(mt5 && (inputBars||[]).some(b=>!Number.isFinite(b.s)||b.s<0)) {
    state.dataIssue='MT5_BAR_SPREAD_MISSING';return {state,events};
  }
  // MT5 OHLC is Bid. Buy entry and Sell exits need Ask evidence, not the
  // conservative analysis spread floor. Minute spread is chart evidence,
  // never a confirmation that a broker order was filled.
  const touched=(bar,kind)=>mt5 ? (kind==='Entry' ? (buy?bar.l+bar.s<=plan.entry:bar.h>=plan.entry)
    : kind==='SL' ? (buy?bar.l<=plan.sl:bar.h+bar.s>=plan.sl)
      : (buy?bar.h>=plan.tp1:bar.l+bar.s<=plan.tp1))
    : kind==='Entry' ? (buy?bar.l<=plan.entry+tol:bar.h>=plan.entry-tol)
    : kind==='SL' ? (buy?bar.l<=plan.sl+tol:bar.h>=plan.sl-tol)
      : (buy?bar.h>=plan.tp1-tol:bar.l<=plan.tp1+tol);
  const end=(type,reason,t)=>{state.phase='CLOSED';state.exitType=type;state.reason=reason;state.exitTs=t;events.push({type,reason,t});};
  const resolveReview=(possible,t,closeReason,basis)=>{
    const outcomes=Array.from(new Set(possible)),start=state.exitUncertainty?.fromTs??t;
    state.reviewResolution={version:TAPRO_REVIEW_RESOLUTION_VERSION,fromTs:start,confirmedByTs:t,
      possibleOutcomes:outcomes,chartFlatConfirmed:true,closeCommandReason:closeReason,basis,
      exitMinuteExact:start===t,brokerFillConfirmed:false};
    delete state.exitUncertainty;
    end(outcomes.length===1?outcomes[0]:'UNRESOLVED',outcomes.length===1?'REVIEW_CONFIRMED_'+outcomes[0]:'EXIT_ORDER_UNRESOLVED',t);
  };
  const raw = (inputBars||[]).map(b=>({t:normalizeTsSec(b.t),o:Number(b.o),h:Number(b.h),l:Number(b.l),c:Number(b.c),s:b.s})).filter(b=>b.t &&
    b.t%60===0 && ['o','h','l','c'].every(k=>Number.isFinite(b[k])&&b[k]>0) &&
    b.h>=Math.max(b.o,b.c,b.l) && b.l<=Math.min(b.o,b.c,b.h) && b.t+60<=nowTs &&
    b.t>=Math.floor(state.publishedTs/60)*60).sort((a,b)=>a.t-b.t);
  const bars=[];
  for (const b of raw) {
    if (bars.length && bars[bars.length-1].t===b.t) {
      const old=bars[bars.length-1];
      if ((mt5?['o','h','l','c','s']:['o','h','l','c']).some(k=>Number(old[k])!==Number(b[k]))) {
        review('CONFLICTING_PRICE_BARS');return {state,events};
      }
    } else bars.push(b);
  }
  const advanceClosed = limit => {
    const closedUntil=mt5 ? (typeof taproMt5ClosedUntil_==='function'?taproMt5ClosedUntil_:null)
      : (typeof taproLifecycleClosedUntil_==='function'?taproLifecycleClosedUntil_:null);
    if (!closedUntil) return;
    const endTs=closedUntil(plan.symbol,state.cursorTs,limit);
    if(endTs<=state.cursorTs) return;
    // Real provider bars inside the proposed closure contradict the schedule.
    // Keep the gap visible rather than discarding observed trading evidence.
    const scheduledEnd=closedUntil(plan.symbol,state.cursorTs,nowTs);
    // A later date's latest quote is not proof of this old session reopening.
    // Require its actual CLOSED reopening minute before moving the old cursor.
    if(!bars.some(b=>b.t===scheduledEnd))return;
    if(bars.some(b=>b.t>=state.cursorTs && b.t<scheduledEnd)) return;
    const from=state.cursorTs;state.cursorTs=endTs;
    state.sessionGaps=(state.sessionGaps||[]).concat({from,to:endTs,reason:mt5?'XAU_MT5_NY_MARKET_CLOSED':'XAU_FMP_NY_MARKET_CLOSED'}).slice(-8);
    if(state.phase==='WAITING' && state.expiresTs<=endTs) end('EXPIRED',expiryReason,state.expiresTs);
  };
  // The candle spanning publication contains prices from before publication.
  // A touch in it cannot establish whether the order was already available.
  if (!state.boundaryChecked && state.publishedTs % 60 !== 0) {
    const boundary=bars.find(b=>b.t===Math.floor(state.publishedTs/60)*60);
    if (!boundary && nowTs>=state.cursorTs) {
      state.dataIssue='PUBLICATION_CANDLE_MISSING';return {state,events};
    }
    if (boundary && touched(boundary,'Entry')) {
      review('PUBLICATION_CANDLE_ENTRY_TIME_UNKNOWN');return {state,events};
    }
    if (boundary) state.boundaryChecked=true;
  } else state.boundaryChecked=true;
  state.dataIssue='';
  for (const b of bars.filter(b=>b.t>=state.cursorTs)) {
    if (b.t!==state.cursorTs) advanceClosed(b.t);
    if(state.phase==='CLOSED')break;
    if (b.t!==state.cursorTs) { state.dataIssue='PRICE_HISTORY_GAP';break; }
    if (state.phase==='WAITING' && b.t>=state.expiresTs) {
      end('EXPIRED',expiryReason,state.expiresTs);break;
    }
    // An expiry inside a candle must not make the whole candle tradable.
    if (state.phase==='WAITING' && b.t<state.expiresTs && b.t+60>state.expiresTs && touched(b,'Entry')) {
      review('EXPIRY_CANDLE_ENTRY_TIME_UNKNOWN');break;
    }
    let enteredNow=false, enteredAtOpen=false;
    if (state.phase==='WAITING' && touched(b,'Entry')) {
      enteredAtOpen=mt5 ? (buy?b.o+b.s<=plan.entry:b.o>=plan.entry) : (buy?b.o<=plan.entry+tol:b.o>=plan.entry-tol);
      state.phase='OPEN';state.entryTs=b.t;state.entryKnown=true;
      events.push({type:'Entry',t:b.t,bar:b});enteredNow=true;
    }
    if (state.phase==='OPEN') {
      const sl=touched(b,'SL'),tp=touched(b,'TP1');
      if(mt5 && state.exitUncertainty && (sl||tp)) {
        // The remaining OPEN possibility must now have exited. Preserve any
        // earlier possible exit; a later SL must never erase a possible TP.
        resolveReview([...state.exitUncertainty.possibleOutcomes,...(sl?['SL']:[]),...(tp?['TP1']:[])],
          b.t,sl?'SL':'TP1','LATER_EXIT_TOUCH_CONFIRMS_FLAT');break;
      }
      if(mt5 && (sl||tp) && (sl&&tp || enteredNow&&!enteredAtOpen)) {
        // Close is after every intrabar entry touch. For SL also require the
        // entry-side close quote to be beyond Entry (important with wide spread).
        const closeSl=sl&&(buy?b.c<=plan.sl&&b.c+b.s<=plan.entry:b.c+b.s>=plan.sl&&b.c>=plan.entry);
        const closeTp=tp&&(buy?b.c>=plan.tp1:b.c+b.s<=plan.tp1);
        const possible=[...(sl?['SL']:[]),...(tp?['TP1']:[])];
        if(!enteredNow||enteredAtOpen||closeSl||closeTp) {
          resolveReview(possible,b.t,sl?'SL':'TP1',sl&&tp?'BOTH_EXIT_LEVELS_TOUCHED':'CLOSE_AFTER_ENTRY_CONFIRMS_EXIT');break;
        }
        state.exitUncertainty={version:TAPRO_REVIEW_RESOLUTION_VERSION,fromTs:b.t,possibleOutcomes:possible};
        state.reason='SAME_CANDLE_EXIT_TRACKING';
        events.push({type:'REVIEW_TRACKING',reason:state.reason,t:b.t});
      }
      else {
        if (sl && tp || enteredNow && !enteredAtOpen && (sl || tp)) {
          review(sl&&tp?'SL_TP_SAME_CANDLE':'ENTRY_EXIT_SAME_CANDLE');break;
        }
        if (sl || tp) {end(sl?'SL':'TP1',sl?'STOP_REACHED':'TARGET_REACHED',b.t);break;}
      }
    }
    state.cursorTs=b.t+60;
    if (state.phase==='WAITING') {
      if(typeof taproTargetGuardStep_==='function')taproTargetGuardStep_(plan,state,b);
      if (state.cursorTs>=state.expiresTs) {end('EXPIRED',expiryReason,state.expiresTs);break;}
      if(typeof taproPendingGuardStep_==='function') {
        const invalidation=taproPendingGuardStep_(plan,state,b);
        if(invalidation) {end('EXPIRED',invalidation.reason,invalidation.t);break;}
      }
      // A wick at TP does not invalidate a limit-retest plan. Require a full
      // post-publication 15m close beyond TP by an ATR/spread-sized buffer.
      const buffer=Math.max(tol*2,Math.max(0,Number(plan.atr)||0)*0.20);
      const beyond=buy?b.c>=plan.tp1+buffer:(mt5?b.c+b.s:b.c)<=plan.tp1-buffer;
      if (state.cursorTs%900===0 && b.t-840>=state.publishedTs && beyond) {
        end('MISSED','TARGET_CONFIRMED_BEFORE_ENTRY',state.cursorTs);break;
      }
    }
  }
  if(!['CLOSED','REVIEW'].includes(state.phase)) advanceClosed(Math.floor(nowTs/60)*60);
  const covered=state.cursorTs>=Math.floor(nowTs/60)*60;
  if (!state.dataIssue && !covered && !['CLOSED','REVIEW'].includes(state.phase)) state.dataIssue='PRICE_DATA_NOT_CURRENT';
  if (closeSession && state.phase==='WAITING' && covered && !state.dataIssue) {
    end('EXPIRED','SESSION_CLOSED',state.cursorTs);
  }
  return {state,events};
}

function taproLifecycleColumns_(sheet) {
  const headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0];
  const map={};
  ['ActivatedAt','EventAt','Status Reason','Lifecycle JSON'].forEach(name=>{
    let index=headers.indexOf(name);
    if (index<0) {index=headers.length;headers.push(name);sheet.getRange(1,index+1).setValue(name);}
    map[name]=index;
  });
  return map;
}

function taproLifecycleReadSignals_() {
  const sheet=getSignalLogSheet(), schema=taproSignalHeaderMap_(sheet);
  const rows=sheet.getDataRange().getValues(), byRun={};
  rows.slice(1).forEach((row,i)=>{const id=taproSignalGet_(row,schema.map,'Run ID');if(id)byRun[String(id)]={row,index:i+2};});
  return {sheet,schema,byRun};
}

function taproLifecyclePublish_(runId, symbol, username, plan) {
  const sheet=getSheet(),columns=taproLifecycleColumns_(sheet),rows=sheet.getDataRange().getValues();
  const index=rows.findIndex((row,i)=>i>0 && String(row[7])===String(runId) && row[2]===symbol && row[9]===username && row[8]==='Entry');
  if(index<1)throw new Error('Lifecycle publication missing Entry row');
  plan={...plan,symbol,publishedTs:Date.now()/1000,
    ...(typeof taproMt5PlanMeta_==='function'?taproMt5PlanMeta_(symbol):{})};
  let publicationNews=null;
  if(typeof NEWS_GUARD_ENABLED!=='undefined'&&NEWS_GUARD_ENABLED){
    publicationNews=typeof taproNewsCheck_==='function'?taproNewsCheck_(symbol):{ok:false,canTrade:false,code:'NEWS_MODULE_UNAVAILABLE'};
    if(publicationNews.canTrade&&Number.isFinite(plan.newsPendingDeadlineTs)&&plan.newsPendingDeadlineTs<=plan.publishedTs)
      publicationNews={...publicationNews,canTrade:false,blocked:true,code:'NEWS_PLAN_DEADLINE_PASSED'};
  }
  const revoked=publicationNews&&!publicationNews.canTrade;
  const state=taproLifecycleInitial_(revoked?{...plan,newsPendingDeadlineTs:null}:plan);
  state.plan=plan;state.synced=!revoked;
  if(revoked){
    // A slow six-row save can straddle the boundary. Revoke this not-yet-published
    // plan instead of leaving Active orphan rows or sending a late placement.
    state.phase='CLOSED';state.exitType='EXPIRED';state.exitTs=plan.publishedTs;state.reason='NEWS_PUBLICATION_REVOKED';
    sheet.getRange(index+1,columns['Lifecycle JSON']+1).setValue(JSON.stringify(state));
    const group=rows.map((row,i)=>({row,index:i+1})).filter(x=>x.index>1&&String(x.row[7])===String(runId)&&x.row[2]===symbol&&x.row[9]===username);
    taproLifecycleApplyRows_(sheet,columns,group,state);state.synced=true;
  }
  sheet.getRange(index+1,columns['Lifecycle JSON']+1).setValue(JSON.stringify(state));
  if(typeof taproCommandObserveSafe_==='function'){
    taproCommandObserveSafe_(runId,symbol,username,state);
    taproCommandFlushSafe_();
  }
  return {published:!revoked,news:publicationNews};
}

function taproLifecycleNeedsBrokerClose_(state) {
  return false;
}

function taproLifecycleSyncSignal_(signals, runId, state, plan) {

  const found=signals.byRun[runId];if(!found)return;
  if(typeof taproPlanRemoved_==='function'&&taproPlanRemoved_(runId,found.row[signals.schema.map['Username']]||Username))return;
  const row=found.row.slice(), map=signals.schema.map;
  const put=(key,value)=>taproSignalPut_(row,map,key,value);
  const chartEntryStatus=state.entryKnown?'Triggered':state.phase==='REVIEW'||state.publicationTracking?'Unknown':state.phase==='CLOSED'?'Not Filled':'Active';
  put('Entry Status',chartEntryStatus);
  put('Entry TriggeredAt',state.entryTs?new Date(state.entryTs*1000):'');
  put('Exit TriggeredAt',state.exitTs?new Date(state.exitTs*1000):'');
  const unresolved=state.phase==='CLOSED'&&state.exitType==='UNRESOLVED';
  put('Exit Status',unresolved?'CLOSED_UNRESOLVED':state.phase==='REVIEW'||state.exitUncertainty?'REVIEW: '+state.reason:state.exitType || 'WAITING');
  const outcome=unresolved||state.phase==='REVIEW'||state.exitUncertainty?'REVIEW':state.exitType==='TP1'?'WIN':state.exitType==='SL'?'LOSS':
    state.exitType==='MISSED'?'NO_TRADE':state.exitType==='EXPIRED'?'CANCELLED':'OPEN';
  const bx=state.brokerExecution;
  const brokerCancelled=taproBrokerCancelledBeforeEntry_(state);
  const dataHold=typeof taproDataHold_==='function'&&taproDataHold_(state,Date.now()/1000);
  const actualOutcome=dataHold?'REVIEW':outcome;
  const chartR=outcome==='WIN'?Math.abs(plan.tp1-plan.entry)/Math.abs(plan.entry-plan.sl):outcome==='LOSS'?-1:'';
  put('Outcome',actualOutcome);
  put('Realized R',chartR);
  if(bx){
    put('Sync Status','EA_CONFIRMED_'+bx.state);
  }
  put('Trigger Source',TAPRO_LIFECYCLE_VERSION+' | '+(state.reason||state.dataIssue||'1m-ordered'));
  if(!bx&&state.reviewResolution?.basis==='M5-BOUNDED-GAP-20261113-v1'&&state.reviewResolution.exitMinuteExact===false){put('Exit TriggeredAt','');put('Sync Status','CHART_EXIT_TIME_UNCERTAIN');}
  if(dataHold){put('Exit Status','DATA_HOLD: '+(state.dataIssue||'PRICE_GAP_EXIT_UNCERTAIN'));put('Realized R','');put('Sync Status','WAITING_PRICE_OR_EA_EVIDENCE');}
  put('UpdatedAt',new Date());
  if(state.cancelSyncStatus)put('Sync Status',state.cancelSyncStatus);
  const waitingForBroker = taproLifecycleNeedsBrokerClose_(state);
  if (waitingForBroker) {
    if (!bx || bx.entryVolume <= 0) {
      put('Entry Status', 'Unknown');
      put('Entry TriggeredAt', '');
    }
    put('Exit TriggeredAt', '');
    put('Exit Status', 'REVIEW: EA_CLOSE_CONFIRMATION_REQUIRED');
    put('Sync Status', 'EA_CLOSE_CONFIRMATION_REQUIRED');
    put('Outcome', 'REVIEW');
    put('Realized R', '');
  }
  if(state.pendingCancellation&&!state.pendingCancellation.resolved){
    put('Outcome','OPEN');put('Realized R','');put('Exit Status',state.cancelSyncStatus||'CANCEL_REQUESTED');
  }
  if(brokerCancelled){
    const reason=bx.cancelReason||'EA_CONFIRMED_CANCELLED';
    put('Chart Entry Status',chartEntryStatus);
    put('Chart Exit Status',dataHold?'DATA_HOLD':unresolved?'CLOSED_UNRESOLVED':state.phase==='REVIEW'||state.exitUncertainty?'REVIEW':state.exitType||'WAITING');
    put('Chart Outcome',actualOutcome);
    put('Chart Realized R',dataHold?'':chartR);
    put('Broker Cancel Reason',reason);
    put('Entry Status','Not Filled');
    put('Exit Status','CANCELLED');
    put('Outcome','CANCELLED');
    put('Realized R','');
    put('Entry TriggeredAt','');
    put('Exit TriggeredAt','');
    put('Sync Status','EA_CONFIRMED_CANCELLED');
    put('Trigger Source',TAPRO_LIFECYCLE_VERSION+' | '+reason);
  }else{
    // A later execution receipt can supersede a prior cancellation.
    for(const field of ['Chart Entry Status','Chart Exit Status','Chart Outcome','Chart Realized R','Broker Cancel Reason'])put(field,'');
  }
  signals.sheet.getRange(found.index,1,1,row.length).setValues([row]);found.row=row;
  taproNativeObserveRowSafe_(signals.schema.headers,row);
  if (!brokerCancelled&&(!state.pendingCancellation||state.pendingCancellation.resolved)&&!waitingForBroker&&(actualOutcome==='WIN'||actualOutcome==='LOSS')) TAPRO_LIFECYCLE_QUEUE.finals.push(runId);
}

function taproLifecycleApplyRows_(sheet, columns, group, state) {
  if(group[0]&&typeof taproPlanRemoved_==='function'&&taproPlanRemoved_(group[0].row[7],group[0].row[9]))return;
  const brokerCancelled=taproBrokerCancelledBeforeEntry_(state);
  group.forEach(item=>{
    const row=item.row,type=row[8];let status=row[6],reason='';
    if(brokerCancelled){status='Cancelled';reason='EA_CONFIRMED_CANCELLED';}
    else if(state.pendingCancellation&&!state.pendingCancellation.resolved&&!state.entryKnown){status=type==='Entry'?'Active':'Pending';reason=state.cancelSyncStatus||'CANCEL_REQUESTED';}
    else if (taproLifecycleNeedsBrokerClose_(state) && (type !== 'Entry' || !state.brokerExecution?.entryVolume)) {
      status='Review';reason='EA_CLOSE_CONFIRMATION_REQUIRED';
    }
    else if (type==='Entry' && state.entryKnown) {status='Triggered';reason='ENTRY_CONFIRMED';}
    else if (state.phase==='REVIEW'||state.exitUncertainty) {status='Review';reason=state.reason;}
    else if (state.phase==='CLOSED') {
      status=state.exitType==='UNRESOLVED'?'Closed':type===state.exitType?'Triggered':'Cancelled';
      reason=state.exitType==='UNRESOLVED'?state.reason:status==='Triggered'?state.reason:state.entryKnown?'CLOSED_BY_'+state.exitType:state.reason;
    } else if (state.phase==='OPEN') {status=['SL','TP1'].includes(type)?'Active':'Pending';}
    else {status=type==='Entry'?'Active':'Pending';}
    if(!brokerCancelled&&typeof taproDataHold_==='function'&&taproDataHold_(state,Date.now()/1000)&&type!=='Entry'){
      status='Review';reason='DATA_HOLD: '+(state.dataIssue||'PRICE_GAP_EXIT_UNCERTAIN');
    }
    if (status!==row[6]) {sheet.getRange(item.index,7).setValue(status);row[6]=status;}
    sheet.getRange(item.index,columns['Status Reason']+1).setValue(reason || state.dataIssue || (state.phase==='OPEN'?'WAITING_TP1_OR_SL':'WAITING_ENTRY'));
    const eventTs=brokerCancelled?null:type==='Entry'?state.entryTs:type===state.exitType?state.exitTs:null;
    if (eventTs) sheet.getRange(item.index,columns.EventAt+1).setValue(new Date(eventTs*1000)).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    if (!brokerCancelled && state.entryTs && ['SL','TP1'].includes(type)) {
      sheet.getRange(item.index,columns.ActivatedAt+1).setValue(new Date(state.entryTs*1000)).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    }
  });
}

function taproMonitorLifecycle_(lockAlreadyHeld=false, closeSession=false) {
  const lock=lockAlreadyHeld?null:LockService.getScriptLock();
  if(lock && !lock.tryLock(3000))return {skipped:'LOCK_BUSY'};
  let processed=0;
  try {
    const started=Date.now();Logger.log('MONITOR_STAGE START');
    const sheet=getSheet(), columns=taproLifecycleColumns_(sheet), rows=sheet.getDataRange().getValues();
    if(typeof taproExecutionReconcile_==='function')taproExecutionReconcile_(sheet,rows,columns);
    if(typeof taproCommandReconcileRows_==='function')taproCommandReconcileRows_(rows);
    if(typeof taproNewsReconcileReviewRows_==='function')taproNewsReconcileReviewRows_(rows);
    Logger.log('MONITOR_STAGE ALERTS_READ '+JSON.stringify({rows:rows.length,elapsedMs:Date.now()-started}));
    const groups={};
    rows.slice(1).forEach((row,i)=>{
      if(typeof taproIsAllindyPaperRow_==='function'&&taproIsAllindyPaperRow_(row,rows[0]))return;
      if(!row[7]||!row[9])return;const key=String(row[7])+'|'+row[2]+'|'+row[9];
      if(!groups[key])groups[key]=[];groups[key].push({row,index:i+2});
    });
    const liveGroups=Object.values(groups).filter(group=>{
      const entry=group.find(x=>x.row[8]==='Entry');let state=null;
      try{state=JSON.parse(entry?.row[columns['Lifecycle JSON']]||'null');}catch(error){}
      if(['CLOSED','REVIEW'].includes(state?.phase)&&!taproLifecycleReviewRecoverable_(state))return false;
      if(state?.pendingCancellation&&!state.pendingCancellation.resolved)return true;
      if(state?.phase==='REVIEW' && state.synced===true&&!taproLifecycleReviewRecoverable_(state))return false;
      return group.some(x=>['Active','Review'].includes(x.row[6])) || state?.synced===false ||
        (state?.strategyTracking===true&&['WAITING','OPEN'].includes(state.phase));
    });
    if(!liveGroups.length)return {processed:0};
    const signals=taproLifecycleReadSignals_(),cache={};
    Logger.log('MONITOR_STAGE SIGNALS_READ '+JSON.stringify({activePlans:liveGroups.length,elapsedMs:Date.now()-started}));
    for(const group of liveGroups) {
      const entry=group.find(x=>x.row[8]==='Entry'),sl=group.find(x=>x.row[8]==='SL'),tp=group.find(x=>x.row[8]==='TP1');
      if(!entry||!sl||!tp)continue;
      let persisted;
      try{persisted=JSON.parse(entry.row[columns['Lifecycle JSON']]||'null');}catch(e){persisted=null;}
      // A cancellation awaiting broker evidence must continue even if its
      // alert rows already transitioned away from Active/Review.
      if(!group.some(x=>['Active','Review'].includes(x.row[6])) &&
        (!persisted || persisted.synced!==false) &&
        !(persisted?.strategyTracking===true&&['WAITING','OPEN'].includes(persisted.phase)) &&
        !(persisted?.pendingCancellation&&!persisted.pendingCancellation.resolved &&
          typeof TAPRO_DIAG_ACTIVATED_TS==='number' && persisted.publishedTs>=TAPRO_DIAG_ACTIVATED_TS))continue;
      if(persisted && persisted.phase==='REVIEW' && persisted.synced===true&&!taproLifecycleReviewRecoverable_(persisted)&&!(persisted.pendingCancellation&&!persisted.pendingCancellation.resolved))continue;
      const runId=String(entry.row[7]),symbol=entry.row[2],username=entry.row[9];
      const snap=signals.byRun[runId];
      // New runs have an explicit publication marker; legacy runs require a
      // complete snapshot. Partially saved rows are not a published plan.
      if(!snap && !persisted?.plan) {
        sheet.getRange(entry.index,columns['Status Reason']+1).setValue('AWAITING_COMPLETE_SIGNAL_SNAPSHOT');
        continue;
      }
      const field=name=>snap?taproSignalGet_(snap.row,signals.schema.map,name):'';
      const frozen=persisted?.plan;
      const publishedTs=frozen?.publishedTs || Math.max(taproLifecycleTs_(entry.row[10])||0,taproLifecycleTs_(field('CreatedAt'))||0);
      if(!publishedTs)continue;
      const plan={symbol,entry:Number(entry.row[3]),sl:Number(sl.row[3]),tp1:Number(tp.row[3]),side:/buy/i.test(entry.row[1])?'buy':'sell',
        publishedTs,atr:frozen?frozen.atr:Number(field('ATR'))||0,spot:frozen?frozen.spot:Number(field('Current Price'))||Number(entry.row[3]),
        spread:frozen?frozen.spread:Number(field('Spread'))||Number(getSymbolSpread(symbol))||0,tradeType:frozen?frozen.tradeType:String(field('Trade Type')||'daytrade'),
        entryTs:entry.row[6]==='Triggered'?taproLifecycleTs_(field('Entry TriggeredAt')):null,
        marketDataSource:frozen?.marketDataSource||'FMP',sourceId:frozen?.sourceId,priceBasis:frozen?.priceBasis,
        point:frozen?.point,sessionPolicy:frozen?.sessionPolicy,
        // Preserve the guard frozen with this exact plan. Reconstructing only
        // prices silently disabled structure invalidation on every monitor run.
        guardRevision:frozen?.guardRevision??null,
        pendingGuard:frozen?.pendingGuard??null,
        targetGuard:frozen?.targetGuard??null,
        newsPendingDeadlineTs:frozen?.newsPendingDeadlineTs??null,newsPolicy:frozen?.newsPolicy};
      if(frozen?.planReview)plan.planReview=frozen.planReview;
      if(frozen?.tpShadow)plan.tpShadow=frozen.tpShadow;
      let state=persisted;
      if(!state) {
        state=taproLifecycleInitial_(plan);
        if(entry.row[6]==='Triggered' && (!plan.entryTs||plan.entryTs<publishedTs)) {
          state.phase='REVIEW';state.reason='LEGACY_ENTRY_TIMESTAMP_INVALID';state.entryKnown=true;state.entryTs=null;
        }
      }
      if(state.version!==TAPRO_LIFECYCLE_VERSION)throw new Error('Unsupported lifecycle state version');
      const priceKey=plan.marketDataSource+'|'+symbol;
      if((!['CLOSED','REVIEW'].includes(state.phase)||taproLifecycleReviewRecoverable_(state)) && !cache[priceKey]) {
        Logger.log('MONITOR_STAGE PRICE_LATEST '+symbol);
        cache[priceKey]=(typeof taproLifecyclePriceData_==='function'?taproLifecyclePriceData_(symbol,plan):getForexDataCached(symbol,'1m'))||{candles:[]};
      }
      const nowTs=Date.now()/1000;
      const result=typeof taproLifecycleReplay_==='function'
        ? taproLifecycleReplay_(plan,state,cache[priceKey]?.candles || [],nowTs,closeSession,cache)
        : taproLifecycleReduce_(plan,state,cache[priceKey]?.candles || [],nowTs,closeSession);
      const next=result.state;
      if(next.phase==='CLOSED'||next.phase==='REVIEW')next.strategyTracking=false;
      // Never use an old approach observation to generate a new cancel.
      delete next.approachCancelCandidate;
      if(typeof taproObservePendingApproach_==='function'){
        const observed=taproObservePendingApproach_(plan,next,cache[priceKey]?.candles||[],nowTs);
        if(observed){next.approachMonitor={version:observed.version,lastEnd:observed.asOf};
          result.events.push({type:'PENDING_APPROACH_OBSERVED',reason:'CURRENT_M5_APPROACH',t:observed.asOf,evidence:observed});
          if(typeof taproApproachCancelCandidate_==='function')next.approachCancelCandidate=taproApproachCancelCandidate_(plan,next,observed);
        }
      }
      if(typeof taproPendingTargetApply_==='function')taproPendingTargetApply_(runId,symbol,username,next,plan,nowTs,result.events);
      // News only revokes pending entry; already-filled chart positions retain TP/SL tracking.
      if(typeof taproNewsApplyToState_==='function'){
        try{taproNewsApplyToState_(runId,symbol,username,next,plan);}
        catch(_){Logger.log('NEWS_CANCEL_WAIT: durable cancellation will retry');}
      }
      taproExecutionConstrainProjection_(state,next,result.events);
      // Persist first; repeated application reconciles status/SignalLog after an interrupted write.
      next.synced=false;
      sheet.getRange(entry.index,columns['Lifecycle JSON']+1).setValue(JSON.stringify(next));
      taproLifecycleApplyRows_(sheet,columns,group,next);
      taproLifecycleSyncSignal_(signals,runId,next,plan);
      next.synced=true;
      sheet.getRange(entry.index,columns['Lifecycle JSON']+1).setValue(JSON.stringify(next));
      // Diagnostics are best-effort and never decide placement or closing.
      try{if(typeof taproDiagEnqueue_==='function')taproDiagEnqueue_(runId,username,symbol,plan,next);}
      catch(_){Logger.log('TRADE_DIAGNOSTICS_QUEUE_WAIT');}
      if(typeof taproCommandObserveSafe_==='function')taproCommandObserveSafe_(runId,symbol,username,next);
      if(next.dataIssue!==state.dataIssue && next.dataIssue) taproRecordDecision_({runId,symbol,username,
        outcome:'MONITOR_WAIT_DATA',events:[{stage:'MONITOR',code:next.dataIssue,cursorTs:next.cursorTs}]});
      for(const event of result.events) {
        taproRecordDecision_({runId,symbol,username,outcome:['SL','TP1'].includes(event.type)&&taproLifecycleNeedsBrokerClose_(next)?'EA_CLOSE_CONFIRMATION_REQUIRED':['Entry','SL','TP1'].includes(event.type)?'TRIGGERED_'+event.type:event.type,
          events:[{stage:'MONITOR',code:event.reason||'ENTRY_CONFIRMED',triggerTs:event.t,source:TAPRO_LIFECYCLE_VERSION,
            ...(event.evidence?{evidence:event.evidence}: {}),
            ...(next.reviewResolution?{reviewResolution:next.reviewResolution}: {})}]});
        if(!taproBrokerCancelledBeforeEntry_(next) && ['Entry','SL','TP1'].includes(event.type) && (!taproLifecycleNeedsBrokerClose_(next)||(event.type==='Entry'&&next.brokerExecution?.entryVolume>0)) && (!next.pendingCancellation||next.pendingCancellation.resolved)&&next.phase!=='REVIEW'&&!next.exitUncertainty&&next.exitType!=='UNRESOLVED') {
          const alert=group.find(x=>x.row[8]===event.type);
          TAPRO_LIFECYCLE_QUEUE.events.push({id:alert.row[0],runId,symbol,username,alertType:event.type,type:alert.row[1],
            targetPrice:Number(alert.row[3]),condition:alert.row[5],triggerTs:event.t,triggerSource:'1m-ordered',
            priceHigh:event.bar?.h,priceLow:event.bar?.l,finalMessage:event.type==='Entry'?'ถึงจุด Entry แล้วครับ!':event.type==='SL'?'Stop Loss โดนแล้วครับ!':'ถึง TP1 แล้วครับ!'});
        }
      }
      processed++;
    }
  } finally {
    if(lock)lock.releaseLock();
    if(!lockAlreadyHeld)taproLifecycleFlush_();
  }
  return {processed};
}

function taproLifecycleFlush_() {
  try { taproNativeFlushSafe_(); } catch (nativePushError) {}
  if(typeof taproCommandFlushSafe_==='function')taproCommandFlushSafe_();
  const events=TAPRO_LIFECYCLE_QUEUE.events.splice(0),finals=TAPRO_LIFECYCLE_QUEUE.finals.splice(0);
  if(events.length) {
    try{sendTriggeredAlertsToSlack(events);}catch(e){Logger.log('Lifecycle notification deferred.');}
    events.forEach(e=>{try{logStat(e.username,e.type,e.symbol,e.alertType,e.targetPrice,e.condition,'Triggered',e.finalMessage+' [1m-ordered]');}
      catch(err){Logger.log('Lifecycle statistics write failed.');}});
  }
  if(finals.length) {try{taproRealtimePushSafe_(Array.from(new Set(finals)),'FINAL');}catch(e){Logger.log('Lifecycle push deferred.');}}
}
