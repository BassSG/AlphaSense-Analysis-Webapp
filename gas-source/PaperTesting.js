// Forward paper observations only. NEVER writes Alert/SignalLog, calls AI,
// sends notifications, creates triggers, or calls the EA bridge.
const TAPRO_PAPER_VERSION = 'PAPER-FORWARD-20261004-v1';
const TAPRO_PAPER_SHEET = 'TAProPaperPlans';
const TAPRO_PAPER_HEADERS = ['AtUTC','PaperID','RunID','Username','Symbol','Model','Group','AIOutcome','MatchedAI',
  'SetupMode','QCScore','Entry','SL','TP1','Phase','Outcome','RealizedR','StateJSON','ReasonsJSON','UpdatedUTC'];
const TAPRO_PAPER_MAX_ACTIVE = 40;

function taproPaperEnabled_() {
  return PropertiesService.getScriptProperties().getProperty('TAPRO_PAPER_ENABLED') !== 'false';
}

// Public editor helpers must not be callable by anonymous google.script.run clients.
function taproPaperRequireOperator_() {
  const active=String(Session.getActiveUser().getEmail()||'').toLowerCase();
  const effective=String(Session.getEffectiveUser().getEmail()||'').toLowerCase();
  if (!active || active!==effective) throw new Error('Run this test function from the owner Apps Script editor.');
}

function taproPaperSheet_(create=false) {
  const ss=SpreadsheetApp.openById(SHEET_ID);
  let sheet=ss.getSheetByName(TAPRO_PAPER_SHEET);
  if (!sheet && create) {
    sheet=ss.insertSheet(TAPRO_PAPER_SHEET);
    sheet.appendRow(TAPRO_PAPER_HEADERS); sheet.setFrozenRows(1);
  }
  if (!sheet) return null;
  const header=sheet.getRange(1,1,1,TAPRO_PAPER_HEADERS.length).getValues()[0];
  if (JSON.stringify(header)!==JSON.stringify(TAPRO_PAPER_HEADERS)) throw new Error('PAPER_HEADER_MISMATCH');
  return sheet;
}

function taproPaperRead_(sheet) {
  if (!sheet || sheet.getLastRow()<2) return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,TAPRO_PAPER_HEADERS.length).getValues()
    .map((row,i)=>({row,index:i+2}));
}

function taproPaperOutcome_(state) {
  return state.phase==='REVIEW'||state.exitUncertainty||state.exitType==='UNRESOLVED' ? 'REVIEW' : state.exitType==='TP1' ? 'TP' : state.exitType==='SL' ? 'SL'
    : state.exitType==='EXPIRED' ? 'NOT_FILLED_EXPIRED' : state.exitType==='MISSED' ? 'NOT_FILLED_MISSED'
      : state.phase==='OPEN' ? 'OPEN' : 'WAITING';
}

function taproPaperRealizedR_(plan,state) {
  return state.phase!=='CLOSED' ? '' : state.exitType==='TP1' ? Math.abs(plan.tp1-plan.entry)/Math.abs(plan.entry-plan.sl)
    : state.exitType==='SL' ? -1 : '';
}

function taproPaperMatches_(candidate,alerts) {
  const entry=alerts?.find(a=>a.alertType==='Entry'),sl=alerts?.find(a=>a.alertType==='SL'),tp=alerts?.find(a=>a.alertType==='TP1');
  return !!entry && normalizeEntrySideFromType(entry.type)===candidate.side &&
    [[candidate.entry,entry.price],[candidate.sl,sl?.price],[candidate.tp1,tp?.price]].every(([a,b])=>Math.abs(Number(a)-Number(b))<1e-8);
}

// Pure market snapshot evaluation. Price/trend/context are frozen for every mode;
// evaluating 8 candidates must not fetch 32 additional live quotes.
function taproPaperEvaluate_(snapshot,qcMin=null,extraReasons=[]) {
  const results=[],s=snapshot;
  for (const candidate of s.book.candidates||[]) {
    const alerts=[{alertType:'Entry',type:candidate.type,price:candidate.entry},
      {alertType:'SL',price:candidate.sl},{alertType:'TP1',price:candidate.tp1}];
    const geometry=softGateCoreSetup(alerts,s.symbol,s.entryData,s.atr,s.tradeType,s);
    if (!geometry.ok) continue; // Never shadow an invalid geometry or invent prices.
    const modes=Object.keys(taproSetupRequirements_()).map(mode=>{
      const q=debugQualityCheck(alerts,s.symbol,s.structuralData,s.confirmationData,s.entryData,s.atr,s.tradeType,{},qcMin,mode,s);
      const reasons=Array.from(new Set([...(q.reasons||[]),...extraReasons]));
      return {mode,ok:q.ok && reasons.length===0,score:q.score,threshold:q.threshold,reasons,
        phase:q.metrics?.setupAdmission?.phase,variant:q.metrics?.setupAdmission?.variant};
    }).sort((a,b)=>Number(b.ok)-Number(a.ok)||b.score-a.score);
    const best=modes[0];
    results.push({...candidate,group:best.ok?'POLICY_PASS':'POLICY_REJECTED',mode:best.mode,score:best.score,
      phase:best.phase,variant:best.variant,reasons:best.reasons,modes});
  }
  return results;
}

// Two deterministic baseline plans per snapshot, at most one Buy and one Sell.
// Rejected-policy controls are distinctly labelled, never eligible live signals.
function taproPaperSelect_(evaluated,alerts=[]) {
  const selected=[];
  for (const side of ['buy','sell']) {
    const candidates=evaluated.filter(c=>c.side===side).sort((a,b)=>
      Number(b.group==='POLICY_PASS')-Number(a.group==='POLICY_PASS') || b.score-a.score ||
      (a.entryDistanceATR||0)-(b.entryDistanceATR||0) || String(a.id).localeCompare(String(b.id)));
    if (candidates.length) selected.push(candidates[0]);
  }
  // Include the actual AI-selected book plan if it differs from the baseline.
  const matched=evaluated.find(c=>taproPaperMatches_(c,alerts));
  if (matched && !selected.includes(matched)) selected.push(matched);
  return selected;
}

function taproPaperAppend_(snapshot,meta,evaluated) {
  const sheet=taproPaperSheet_(true),existing=taproPaperRead_(sheet);
  const seen=new Set(existing.map(r=>String(r.row[1])));
  const active=existing.filter(r=>['WAITING','OPEN'].includes(r.row[14]));
  const activeSignatures=new Set(active.map(r=>[r.row[3],r.row[4],r.row[11],r.row[12],r.row[13]].join('|')));
  const selected=taproPaperSelect_(evaluated,meta.alerts),appended=[];
  let capacity=Math.max(0,TAPRO_PAPER_MAX_ACTIVE-active.length),duplicate=0;
  const safe=value=>typeof value==='string' && /^[=+@-]/.test(value) ? "'"+value : value;
  for (const c of selected) {
    const id=[meta.runId,c.id,c.entry,c.sl,c.tp1].join('|');
    const signature=[meta.username,snapshot.symbol,c.entry,c.sl,c.tp1].join('|');
    if (seen.has(id)||activeSignatures.has(signature)) {duplicate++;continue;}
    if (!capacity) break;
    const plan={side:c.side,entry:Number(c.entry),sl:Number(c.sl),tp1:Number(c.tp1),publishedTs:snapshot.capturedTs,
      atr:Number(snapshot.atr),spot:Number(snapshot.spot),spread:Number(snapshot.spread),tradeType:snapshot.tradeType,symbol:snapshot.symbol,
      planQuality:c.planQuality||null,
      pendingGuard:typeof taproFreezePendingGuard_==='function'?taproFreezePendingGuard_(snapshot.context,c.mode,c.side,Number(snapshot.atr),Number(snapshot.spread)):null,
      ...(typeof taproMt5PlanMeta_==='function'?taproMt5PlanMeta_(snapshot.symbol):{})};
    const state=taproLifecycleInitial_(plan);state.plan=plan;state.paperVersion=TAPRO_PAPER_VERSION;
    const record=[new Date(snapshot.capturedTs*1000).toISOString(),id,meta.runId,meta.username,snapshot.symbol,meta.model||'NO_AI',
      c.group,meta.outcome,taproPaperMatches_(c,meta.alerts),c.mode,c.score,c.entry,c.sl,c.tp1,'WAITING','WAITING','',
      JSON.stringify(state),JSON.stringify({reasons:c.reasons,modes:c.modes,policyVersion:taproPolicy_().version,
        paperVersion:TAPRO_PAPER_VERSION,source:c.source,variant:c.variant,planQuality:c.planQuality||null}),new Date().toISOString()].map(safe);
    // A single-row append keeps plan/state atomic if execution is interrupted.
    sheet.appendRow(record);appended.push({id:c.id,side:c.side,group:c.group,mode:c.mode,score:c.score,reasons:c.reasons});
    seen.add(id);activeSignatures.add(signature);capacity--;
  }
  return {appended,duplicate,capacityRemaining:capacity,evaluated:evaluated.length,
    policyPass:evaluated.filter(c=>c.group==='POLICY_PASS').length,policyRejected:evaluated.filter(c=>c.group==='POLICY_REJECTED').length};
}

function taproPaperObserveSafe_(trace,meta) {
  if (!trace?.paperSnapshot) return;
  let acquired=false,lock;
  try {
    if (!taproPaperEnabled_()) return;
    lock=LockService.getScriptLock();
    if (!lock.hasLock()) {if(!lock.tryLock(3000)) {taproTrace_(trace,'PAPER',{code:'LOCK_BUSY'});return;}acquired=true;}
    const cache=trace.rejectedPreviewEvaluation;
    const evaluated=cache?.snapshot===trace.paperSnapshot && cache.qcMin===meta.qcMin
      ? cache.evaluated : taproPaperEvaluate_(trace.paperSnapshot,meta.qcMin);
    const result=taproPaperAppend_(trace.paperSnapshot,{...meta,runId:trace.runId},evaluated);
    taproTrace_(trace,'PAPER',{code:'PAPER_ONLY',...result});
    Logger.log('PAPER_ONLY '+JSON.stringify(result));
  } catch(error) {
    taproTrace_(trace,'PAPER',{code:'PAPER_WRITE_OR_EVALUATION_FAILED'});
    Logger.log('Paper observer failed; live result unchanged.');
  } finally {if(acquired)lock.releaseLock();}
}

function taproPaperMonitor_(lockAlreadyHeld=false,closeSession=false) {
  const lock=lockAlreadyHeld?null:LockService.getScriptLock();
  if (lock && !lock.tryLock(3000)) return {skipped:'LOCK_BUSY'};
  try {
    const sheet=taproPaperSheet_(false);if (!sheet) return {processed:0};
    const cache={},now=Date.now()/1000;let processed=0;
    for (const item of taproPaperRead_(sheet).filter(r=>['WAITING','OPEN'].includes(r.row[14]))) {
      const row=item.row.slice();let state;
      try {state=JSON.parse(row[17]);} catch(error) {state=null;}
      if (!state?.plan || state.paperVersion!==TAPRO_PAPER_VERSION) {
        // Preserve the original state for repair, quarantine only this paper row.
        row[14]='REVIEW';row[15]='REVIEW';row[16]='';row[19]=new Date().toISOString();
        sheet.getRange(item.index,1,1,TAPRO_PAPER_HEADERS.length).setValues([row]);processed++;continue;
      }
      if ([state.plan.entry,state.plan.sl,state.plan.tp1].some((price,i)=>Number(row[11+i])!==Number(price))) {
        state.phase='REVIEW';state.reason='PAPER_PLAN_COLUMNS_CHANGED';
        row[14]='REVIEW';row[15]='REVIEW';row[16]='';row[17]=JSON.stringify(state);row[19]=new Date().toISOString();
        sheet.getRange(item.index,1,1,TAPRO_PAPER_HEADERS.length).setValues([row]);processed++;continue;
      }
      const symbol=String(row[4]);
      const priceKey=(state.plan.marketDataSource||'FMP')+'|'+symbol;
      if (!cache[priceKey]) cache[priceKey]=(typeof taproLifecyclePriceData_==='function'
        ?taproLifecyclePriceData_(symbol,state.plan):getForexDataCached(symbol,'1m'))?.candles || [];
      const reduced=state.plan.marketDataSource==='MT5' && typeof taproMt5Replay_==='function'
        ?taproMt5Replay_({...state.plan,symbol},state,cache[priceKey],now,closeSession,cache)
        :taproLifecycleReduce_(state.plan,state,cache[priceKey],now,closeSession);
      const next=reduced.state;next.plan=state.plan;next.paperVersion=state.paperVersion;
      // Never guess an outcome when the needed minute has fallen out of provider history.
      const first=Math.min(...cache[priceKey].map(b=>normalizeTsSec(b.t)).filter(t=>t && t+60<=now));
      if (state.plan.marketDataSource!=='MT5' && !['CLOSED','REVIEW'].includes(next.phase) && Number.isFinite(first) && first>next.cursorTs && now-next.cursorTs>8*3600) {
        next.phase='REVIEW';next.reason='PAPER_HISTORY_GAP_NEEDS_BACKFILL';
      }
      if (JSON.stringify(next)===JSON.stringify(state)) continue;
      row[14]=next.phase;row[15]=taproPaperOutcome_(next);row[16]=taproPaperRealizedR_(next.plan,next);
      row[17]=JSON.stringify(next);row[19]=new Date().toISOString();
      sheet.getRange(item.index,1,1,TAPRO_PAPER_HEADERS.length).setValues([row]);processed++;
    }
    return {processed};
  } finally {if(lock)lock.releaseLock();}
}

function taproPaperMonitorSafe_(lockAlreadyHeld=false,closeSession=false) {
  try {return taproPaperMonitor_(lockAlreadyHeld,closeSession);} catch(error) {
    Logger.log('Paper monitor failed; live monitoring unchanged.');return {error:'PAPER_MONITOR_FAILED'};
  }
}

function taproPaperSummary_(items) {
  const groups={},blocks={},aiDecisions={};let admittedButNoTrade=0,matchedAIPlans=0;
  for (const {row} of items) {
    const key=String(row[6]),outcome=String(row[15]);
    aiDecisions[String(row[7])]=(aiDecisions[String(row[7])]||0)+1;
    if(key==='POLICY_PASS' && row[7]==='NO_TRADE')admittedButNoTrade++;
    if(row[8]===true)matchedAIPlans++;
    const g=groups[key] || (groups[key]={plans:0,entryTouches:0,tp:0,sl:0,notFilled:0,review:0,waiting:0,open:0,resolved:0,rSum:0});
    g.plans++;
    if (outcome==='TP') g.tp++;
    else if (outcome==='SL') g.sl++;
    else if (outcome.startsWith('NOT_FILLED_')) g.notFilled++;
    else if (outcome==='REVIEW') g.review++;
    else if (outcome==='OPEN') g.open++;
    else g.waiting++;
    try {
      const state=JSON.parse(row[17]);if (state.entryKnown) g.entryTouches++;
      const info=JSON.parse(row[18]);for(const reason of info.reasons||[])blocks[reason]=(blocks[reason]||0)+1;
    } catch(error) {g.invalidMetadata=(g.invalidMetadata||0)+1;}
    if (['TP','SL'].includes(outcome)) {g.resolved++;g.rSum+=Number(row[16])||0;}
  }
  for (const g of Object.values(groups)) {
    g.resolvedWinRate=g.resolved ? g.tp/g.resolved : null;
    g.meanR=g.resolved ? g.rSum/g.resolved : null;
  }
  return {paperVersion:TAPRO_PAPER_VERSION,plans:items.length,groups,blocks,aiDecisions,admittedButNoTrade,matchedAIPlans,
    note:'Forward chart-touch observations only; not broker fills, portfolio profit, or a historical market backtest. REVIEW/unfilled excluded from resolved win rate.'};
}

// Immediate, model-free forward test. Ignores AI cooldown; keeps live cooldown intact.
function manualPaperTestNow() {
  taproPaperRequireOperator_();
  const lock=LockService.getScriptLock();if(!lock.tryLock(3000))return {skipped:'LOCK_BUSY'};
  try {
    taproPaperMonitor_(true);
    RUN_CACHE.runId='PAPER-'+Date.now();RUN_CACHE.candles.clear();
    const summaries=[];
    for (const symbol of Analyze_Symbol) {
      const tradeType=autoDetectTradeType(symbol),tf=getAnalysisTfPack(tradeType,symbol);
      const structuralData=tf.s.map(t=>getAnalysisDataCached(symbol,t)),confirmationData=tf.c.map(t=>getAnalysisDataCached(symbol,t)),
        entryData=tf.e.map(t=>getAnalysisDataCached(symbol,t));
      const freshness=checkAnalysisFreshness([...structuralData,...confirmationData,...entryData],3,symbol);
      if (!freshness.ok) {summaries.push({symbol,status:'DATA_STALE',reasons:freshness.reasons});continue;}
      const atr=getAdaptiveATR(symbol,tradeType),spot=getCurrentPrice(symbol),spread=Number(getSymbolSpread(symbol)||0),trend=getPrimaryTrendBias(symbol);
      if (!(atr>0 && spot>0 && trend.dataReady)) {summaries.push({symbol,status:'DATA_INSUFFICIENT'});continue;}
      const context=taproInstitutionalContext_(symbol,structuralData,confirmationData,entryData,atr,spread,spot);
      const book=buildEntryCandidateBook_(symbol,entryData,atr,spot,spread,trend,context);
      const snapshot={symbol,tradeType,structuralData,confirmationData,entryData,atr,spot,spread,trend,context,book,capturedTs:Date.now()/1000};
      const extraReasons=[];
      if(!isWithinOperationalHours())extraReasons.push('OUTSIDE_OPERATIONAL_HOURS');
      const symU=String(symbol).toUpperCase(),newsWindow=(symU.includes('XAU')||symU.includes('USD'))?2:1;
      if(isHighImpactWindow(symbol,newsWindow))extraReasons.push('HIGH_IMPACT_NEWS_WINDOW');
      const result=taproPaperAppend_(snapshot,{runId:RUN_CACHE.runId,username:Username,model:'NO_AI',outcome:'MANUAL_PAPER',alerts:[]},
        taproPaperEvaluate_(snapshot,null,extraReasons));
      summaries.push({symbol,status:result.appended.length?'PAPER_CREATED':result.evaluated?'DUPLICATE_OR_CAPACITY':'NO_VALID_GEOMETRY',
        ...result,search:book.sides,geometryError:book.error||null});
    }
    Logger.log('MANUAL_PAPER_ONLY '+JSON.stringify(summaries));
    Logger.log('No AI charge, no live alerts, no EA orders. See TAProPaperPlans; masterScheduler updates outcomes.');
    return summaries;
  } finally {lock.releaseLock();}
}

// Owner/editor read-only report; does not call providers or change any sheets.
function paperTestReport() {
  taproPaperRequireOperator_();
  const sheet=taproPaperSheet_(false);
  const items=taproPaperRead_(sheet).filter(r=>String(r.row[3])===String(Username));
  const report=taproPaperSummary_(items);
  Logger.log('PAPER_REPORT '+JSON.stringify(report));return report;
}

// Read-only cadence/AI rejection diagnostics alongside the paper test report.
function diagnoseTestability() {
  taproPaperRequireOperator_();
  const runtime=taproInspectAnalysisRuntime_();
  const report=paperTestReport();
  const result={runtime,paperEnabled:taproPaperEnabled_(),paper:report,
    hasMasterScheduler:runtime.triggerHandlers.includes('masterScheduler')};
  Logger.log('TESTABILITY_DIAGNOSTIC '+JSON.stringify(result));return result;
}

// Positive controls on synthetic minute bars, including both winning and losing
// examples. No market APIs, model, Sheet writes, or notifications are used.
function testPaperEngine() {
  const base=1800000000,results=[];
  for(const side of ['buy','sell'])for(const expected of ['TP','SL','NOT_FILLED_EXPIRED','REVIEW']) {
    const sign=side==='buy'?1:-1;
    const plan={side,entry:100,sl:100-sign*4,tp1:100+sign*6,spot:100+sign*3,atr:4,spread:.1,publishedTs:base,tradeType:'daytrade'};
    const bs=Array.from({length:190},(_,i)=>({t:base+i*60,o:plan.spot,h:plan.spot+.2,l:plan.spot-.2,c:plan.spot}));
    if(expected!=='NOT_FILLED_EXPIRED')bs[1]={...bs[1],o:100,h:100.2,l:99.8,c:100};
    if(expected==='TP')bs[2]={...bs[2],o:plan.tp1,h:plan.tp1+.2,l:plan.tp1-.2,c:plan.tp1};
    if(expected==='SL')bs[2]={...bs[2],o:plan.sl,h:plan.sl+.2,l:plan.sl-.2,c:plan.sl};
    if(expected==='REVIEW')bs[1]={...bs[1],h:107,l:93};
    const state=taproLifecycleReduce_(plan,taproLifecycleInitial_(plan),bs,base+190*60).state;
    const actual=taproPaperOutcome_(state);if(actual!==expected)throw new Error('PAPER_CONTROL_FAILED: '+side+' '+expected+' '+actual);
    results.push({side,expected,actual});
  }
  Logger.log('PAPER_SYNTHETIC_CONTROLS '+JSON.stringify({passed:results.length,results,marketBacktest:false}));
  return {passed:results.length,results,marketBacktest:false};
}
