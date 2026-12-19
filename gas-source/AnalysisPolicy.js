// Analysis cadence and observable decisions. No order execution in these helpers.
// Keep AI analysis intentionally slow to control model cost. The 5-minute
// master scheduler still handles lifecycle / TP / SL / cancellation checks.
const TAPRO_ANALYSIS_INTERVAL_MINUTES = 60;
const TAPRO_MARKET_SCAN_INTERVAL_MINUTES = 15;

// Caller holds the script lock. Scanning is independent of the AI reservation.
function taproClaimMarketScan_(props, now) {
  const restart=Number(props.getProperty('TAPRO_RECHECK_SCAN_ONCE')||0);
  if(restart>0&&now>=restart&&now-restart<30*60000){
    props.setProperty('TAPRO_RECHECK_SCAN_ONCE','0');props.setProperty('TAPRO_LAST_MARKET_SCAN_AT',String(now));return true;
  }
  const last=Number(props.getProperty('TAPRO_LAST_MARKET_SCAN_AT')||0);
  if(last>0 && now<last+TAPRO_MARKET_SCAN_INTERVAL_MINUTES*60000)return false;
  props.setProperty('TAPRO_LAST_MARKET_SCAN_AT',String(now));
  return true;
}

function taproPolicy_() {
  return { version: 'BALANCED-LIMIT-20261212-v6-60M', intervalMs: TAPRO_ANALYSIS_INTERVAL_MINUTES * 60 * 1000,
    preferredSidePenalty: 5, counterTrendPenalty: 5, opposingBreakPenalty: 4 };
}

function taproIsXauUsd_(symbol) {
  return /^XAU\/?USD$/i.test(String(symbol||'').trim());
}

function taproAnalysisSlot_(now) {
  return Math.floor(Number(now) / taproPolicy_().intervalMs);
}

// Must be called while holding the script lock. Shared by both scheduler entry points.
// Use elapsed time instead of a wall-clock bucket so two analyses can never
// happen back-to-back at the cooldown boundary.
function taproClaimAnalysisSlot_(props, now) {
  const currentMs = Number(now);
  const previousMs = Number(
    props.getProperty('TAPRO_LAST_ANALYSIS_AT') ||
    props.getProperty('autoAnalyzeLastRun') ||
    0
  );
  const intervalMs = taproPolicy_().intervalMs;
  // A cancellation can release one free chart scan, never a second paid slot.
  if (previousMs > 0 && currentMs < previousMs + intervalMs) return false;
  props.setProperty('TAPRO_LAST_ANALYSIS_AT', String(currentMs));
  // Keep the slot property for diagnostics/backward compatibility.
  props.setProperty('TAPRO_LAST_ANALYSIS_SLOT', String(taproAnalysisSlot_(currentMs)));
  return true;
}

// One model-independent policy, also sent to the model in JSON_DATA.
function taproSetupRequirements_() {
  // Scores encode observed events: 18 = held pullback; 20 = sweep or
  // accepted breakout + retest. Structure 12 = aligned M15, plus 8 for M5.
  // A reversal displacement contributes 8, matching the original strict rule.
  return {
    REVERSAL: { liquidity:20, structure:8, context:0 },
    PULLBACK_CONTINUATION: { liquidity:18, structure:12, context:10 },
    BREAKOUT_RETEST: { liquidity:20, structure:12, context:10 },
    RANGE_REVERSION: { pendingOnly:true }
  };
}

// A range is evidence only after distinct closed-bar swing tests at BOTH edges.
// Never call an arbitrary recent high/low rectangle a range.
function taproRangeEvidence_(ctx, candles, atr, spread) {
  const c=(candles||[]).slice(0,40), a=Number(atr), sp=Number(spread), st=ctx.structure?.m15;
  const fail=reason=>({ok:false,reason});
  if (c.length<40 || !(a>0) || !(sp>=0) || st?.trend!=='Sideways' ||
      ['Bullish','Bearish'].includes(st?.bos) || ['Bullish','Bearish'].includes(st?.choch) ||
      ctx.breakout?.acceptedUp || ctx.breakout?.acceptedDown) return fail('RANGE_NOT_ESTABLISHED');
  const pivots=(st.pivots||[]).filter(p=>p.index>=2&&p.index<=36&&Number.isFinite(p.price));
  const lows=pivots.filter(p=>p.kind==='low'), highs=pivots.filter(p=>p.kind==='high');
  if(lows.length<2||highs.length<2)return fail('RANGE_EDGE_TESTS_MISSING');
  const low=Math.min(...lows.map(p=>p.price)), high=Math.max(...highs.map(p=>p.price));
  const width=high-low,tol=Math.max(sp*2,a*.20);
  if(width<a*2.2||width>a*8)return fail('RANGE_WIDTH_INVALID');
  const tests=list=>{
    const distinct=[];
    list.sort((x,y)=>x.index-y.index).forEach(p=>{if(!distinct.some(x=>Math.abs(x.index-p.index)<3))distinct.push(p);});
    return distinct.length;
  };
  const lowTests=tests(lows.filter(p=>p.price<=low+tol)),highTests=tests(highs.filter(p=>p.price>=high-tol));
  if(lowTests<2||highTests<2)return fail('RANGE_EDGE_TESTS_MISSING');
  if(c.some(k=>Number(k.c)<low-tol*.25||Number(k.c)>high+tol*.25) ||
      ctx.spot<low-tol*.25||ctx.spot>high+tol*.25)return fail('RANGE_ALREADY_BROKEN');
  return {ok:true,low,high,width,lowTests,highTests,edgeDepth:Math.min(a*.80,width*.22),tf:'15m'};
}

// Build zones from already CLOSED M15 candles. These are locations to wait at,
// not a claim that a future pullback/retest will hold. No I/O or model-generated levels.
function taproPlanningZones_(ctx, candles, atr, spread, counts) {
  const a=Number(atr), sp=Number(spread), c=Array.isArray(candles)?candles:[];
  const out={version:'PENDING-LIMIT-v2',ready:false,counts,atr:a,spread:sp,zones:{buy:[],sell:[]}};
  if (!(a>0) || !(sp>=0) || !Number.isFinite(a) || !Number.isFinite(sp) ||
      !['m15','h1','h4'].every(tf=>Number(counts?.[tf])>=40) || c.length<40 ||
      c.slice(0,80).some(k=>!k || !['o','h','l','c'].every(v=>k[v]!==null && k[v]!=='' && Number.isFinite(Number(k[v]))) ||
        Number(k.l)>Number(k.h) || Number(k.c)<Number(k.l) || Number(k.c)>Number(k.h))) return out;
  out.ready=true;
  out.range=taproRangeEvidence_(ctx,c,a,sp);
  const tol=Math.max(sp*2,a*.12);
  ['buy','sell'].forEach(side=>{
    const buy=side==='buy', sign=buy?1:-1, st=ctx.structure?.m15;
    const add=(mode,source,low,high,anchor,index)=>{
      if(!out.zones[side].some(z=>z.mode===mode&&z.source===source&&Math.abs(z.low-low)<1e-8&&Math.abs(z.high-high)<1e-8))
        out.zones[side].push({mode,source,low,high,anchor,index,tf:'15m'});
    };
    // An unbroken recent swing is a defensible pullback location without requiring
    // price to have returned to it already. Wide arbitrary offsets are not zones.
    (st?.pivots||[]).filter(p=>p.kind===(buy?'low':'high') && p.index>=2 && p.index<=32 &&
      Number.isFinite(p.price) && !c.slice(0,p.index).some(k=>buy?Number(k.c)<p.price:Number(k.c)>p.price))
      .forEach(p=>{
        const near=p.price+sign*a*.15, far=p.price+sign*a*.80;
        add('PULLBACK_CONTINUATION','unbroken-15m-swing',Math.min(near,far),Math.max(near,far),p.price,p.index);
      });
    // FVG midpoint must still be unfilled; old/mitigated gaps are not future evidence.
    (ctx.m15Fvgs||[]).filter(z=>z.type===(buy?'Bullish':'Bearish') && z.index>=0 && z.index<=16 &&
      Number.isFinite(z.low) && Number.isFinite(z.high) && z.high>z.low &&
      !c.slice(0,z.index).some(k=>buy?Number(k.l)<=(z.low+z.high)/2:Number(k.h)>=(z.low+z.high)/2))
      .forEach(z=>add('PULLBACK_CONTINUATION','unfilled-15m-fvg',z.low,z.high,buy?z.low:z.high,z.index));
    const b=ctx.breakout||{}, level=buy?b.priorHigh:b.priorLow;
    if ((buy?b.acceptedUp:b.acceptedDown) && Number.isFinite(level)) {
      add('BREAKOUT_RETEST','accepted-15m-break',level-tol,level+tol,level,null);
    }
    if(out.range.ok){
      const r=out.range;
      add('RANGE_REVERSION','tested-15m-range-edge',buy?r.low+a*.15:r.high-r.edgeDepth,
        buy?r.low+r.edgeDepth:r.high-a*.15,buy?r.low:r.high,null);
    }
  });
  return out;
}

// A distinct scorecard for an order placed BEFORE the return to its zone.
// Liquidity remains zero for a future pullback, or 12 for an observed breakout;
// no points are awarded for a sweep/retest/M5 confirmation that has not happened.
function taproPendingAdmission_(ctx, side, symbol, mode, plan) {
  const no=reason=>({ok:false,phase:'PENDING_LIMIT',mode,score:0,strongComponents:0,reason});
  if (!['PULLBACK_CONTINUATION','BREAKOUT_RETEST','RANGE_REVERSION'].includes(mode) || !plan ||
      !taproAnalysisRules_(symbol).isXAU) return no('PENDING_NOT_APPLICABLE');
  const p=ctx?.planning, e=Number(plan.entry), spot=Number(ctx?.spot), a=p?.atr, sp=p?.spread;
  if (ctx?.dataReady!==true || p?.ready!==true || !['buy','sell'].includes(side) ||
      plan.entry===null || plan.entry==='' || ![e,spot,a,sp].every(Number.isFinite) || e<=0 || spot<=0 || a<=0 || sp<0)
    return no('PENDING_DATA_INSUFFICIENT');
  const buy=side==='buy', sign=buy?1:-1, dir=buy?'Bullish':'Bearish', opposite=buy?'Bearish':'Bullish';
  const s=ctx.structure||{}, aligned=x=>(x?.trend===dir || x?.bos===dir) &&
    x?.bos!==opposite && x?.choch!==opposite;
  const consolidation=s.m15?.trend==='Sideways' &&
    !['Bullish','Bearish'].includes(s.m15?.bos) && !['Bullish','Bearish'].includes(s.m15?.choch);
  const resting=mode==='PULLBACK_CONTINUATION'&&consolidation;
  if(mode!=='RANGE_REVERSION'){
    const direction=taproContinuationDirection_(ctx,side);
    if(!direction.ok)return no(direction.reason);
    if(!(aligned(s.m15)||resting))return no('PENDING_DIRECTION_OR_STRUCTURE_CONFLICT');
  }
  if(mode==='RANGE_REVERSION' && (!p.range?.ok || !consolidation))return no('PENDING_RANGE_NOT_ESTABLISHED');
  const rules=taproAnalysisRules_(symbol), distance=sign*(spot-e);
  if (distance<Math.max(sp*rules.entrySpreadMult,a*rules.entryAtrMult) || distance>a*3.5)
    return no('PENDING_ENTRY_DISTANCE_INVALID');
  const matchingZones=(p.zones?.[side]||[]).filter(z=>z.mode===mode && e>=z.low-1e-9 && e<=z.high+1e-9);
  if(typeof taproPlanQualityPolicy_==='function'&&taproPlanQualityPolicy_().enabled)
    matchingZones.sort((a,b)=>Math.abs(taproQualityZoneEdge_(a,side)-e)-Math.abs(taproQualityZoneEdge_(b,side)-e));
  const zone=matchingZones[0];
  if (!zone) return no('PENDING_ENTRY_NOT_AT_SUPPORTED_ZONE');
  if (mode==='BREAKOUT_RETEST' && !(buy?ctx.breakout?.acceptedUp:ctx.breakout?.acceptedDown))
    return no('PENDING_BREAK_NOT_ACCEPTED');
  const original=ctx.setups?.[side]?.[mode==='BREAKOUT_RETEST'?'breakout':'continuation'];
  const range=mode==='RANGE_REVERSION';
  const parts={context:range?12:Math.min(20,Number(original?.context)||0),location:20,
    liquidity:range?8:mode==='BREAKOUT_RETEST'?12:0,structure:resting?8:12,execution:10};
  const score=Object.values(parts).reduce((sum,v)=>sum+v,0);
  const strongComponents=Object.values(parts).filter(v=>v>=8).length;
  if (parts.context<10 || score<rules.minSetupScore) return no('PENDING_CONTEXT_TOO_WEAK');
  return {ok:true,hard:false,phase:'PENDING_LIMIT',mode,score,strongComponents,reason:'SUPPORTED_PENDING_LIMIT',zone,
    variant:range?'TESTED_RANGE_EDGE':resting?'H1_TREND_M15_CONSOLIDATION':'ALIGNED_CONTINUATION',
    awaiting:range?'RETURN_TO_TESTED_RANGE_EDGE':mode==='BREAKOUT_RETEST'?'RETURN_TO_BROKEN_LEVEL':'RETURN_TO_PULLBACK_ZONE',
    setup:{...parts,mode,side,score,eligible:false},
    scoreBasis:range?'Established range context 12; edge location 20; repeated edge tests 8; bounded M15 structure 12; limit execution 10. No future bounce points.':
      'Observed H1/H4 context; proposed-entry location; observed liquidity only; M15 aligned structure 12 or unbroken consolidation 8; limit-to-zone execution 10. No future-hold or M5 points.',
    executionNotice:'Limit fills on touch; it does not wait for a reversal candle. SL/TP, spread, target room and QC remain mandatory.'};
}

// A range order is invalid only beyond its tested edge; a nearer interior
// pivot must not shorten SL into the range merely to manufacture attractive RR.
function taproPlannedRiskReasons_(admission, alerts, symbol, atr, spread,ctx=null,entryData=[]) {
  if(typeof taproQualityPendingRisk_==='function') {
    const qualityReasons=taproQualityPendingRisk_(admission,alerts||[],symbol,atr,spread,ctx,entryData);
    if(qualityReasons.length)return qualityReasons;
  }
  if(!admission?.ok || admission.mode!=='RANGE_REVERSION')return [];
  const entry=(alerts||[]).find(a=>a.alertType==='Entry'),sl=(alerts||[]).find(a=>a.alertType==='SL');
  const buy=normalizeEntrySideFromType(entry?.type)==='buy',rules=taproAnalysisRules_(symbol);
  const buffer=Math.max(Number(atr)*rules.stopBufferAtr,Number(spread)*rules.stopBufferSpread);
  const anchor=Number(admission.zone?.anchor),price=Number(sl?.price);
  return !Number.isFinite(anchor)||!Number.isFinite(price)||!Number.isFinite(buffer)||
    (buy?price>anchor-buffer+1e-9:price<anchor+buffer-1e-9)?['RANGE_SL_MUST_INVALIDATE_TESTED_EDGE']:[];
}

function taproSetupAdmission_(ctx, side, symbol, modeOverride = null, plan = null) {
  if (!modeOverride) {
    const modes = Object.keys(taproSetupRequirements_());
    const choices = modes.map(mode => taproSetupAdmission_(ctx, side, symbol, mode, plan));
    // Do not let a high-scoring but incomplete mode hide a complete alternative.
    choices.sort((a,b) => Number(b.ok)-Number(a.ok) || b.score-a.score);
    return Object.assign({}, choices[0], { alternatives: choices.map(a =>
      ({mode:a.mode,ok:a.ok,phase:a.phase,score:a.score,reason:a.reason,missing:a.missing})) });
  }
  const rules = taproAnalysisRules_(symbol);
  const ss = ctx && ctx[side];
  const mode = String(modeOverride).trim().toUpperCase();
  if(mode==='RANGE_REVERSION')return taproPendingAdmission_(ctx,side,symbol,mode,plan);
  const key = { REVERSAL: 'reversal', PULLBACK_CONTINUATION: 'continuation', BREAKOUT_RETEST: 'breakout' }[mode] || mode;
  const setup = ctx?.setups?.[side]?.[key] || (ss?.bestMode === mode ? ss.bestSetup : null);
  if (!ctx || !ss || ctx.dataReady !== true || !setup) {
    return { ok:false, hard:false, mode, score:0, strongComponents:0, reason:'SETUP_DATA_INSUFFICIENT' };
  }
  if(rules.isXAU&&['PULLBACK_CONTINUATION','BREAKOUT_RETEST'].includes(mode)){
    const direction=taproContinuationDirection_(ctx,side);
    if(!direction.ok)return {ok:false,hard:false,phase:'OBSERVED_SETUP',mode,score:0,strongComponents:0,
      reason:direction.reason,missing:['directional-structure']};
  }
  const components = {};
  ['context','location','liquidity','structure','execution'].forEach(k => {
    const value = setup[k] ?? (ss?.bestMode === mode ? ss[k] : 0) ?? 0;
    components[k] = Number.isFinite(Number(value)) ? Number(value) : 0;
  });
  const values = Object.values(components);
  const strongComponents = values.filter(v => v >= 8).length;
  const score = values.reduce((sum,v) => sum+v, 0);
  const evaluatedSetup = Object.assign({}, setup, components, {score,mode});
  const hasModeSetup = Boolean(ctx?.setups?.[side]?.[key]);
  if (setup.eligible === true || (!hasModeSetup && ss.eligible === true)) {
    return { ok:true, hard:true, phase:'OBSERVED_SETUP', mode, score, strongComponents, setup:evaluatedSetup, reason:'ELIGIBLE_SETUP' };
  }
  const requirements = taproSetupRequirements_()[mode];
  const missing = requirements ? Object.keys(requirements).filter(k => components[k] < requirements[k]) : ['known-mode'];
  const essential = missing.length === 0;
  const ok = rules.isXAU && essential && score >= rules.minSetupScore &&
    strongComponents >= rules.minEvidenceComponents &&
    components.structure >= rules.minSetupStructure &&
    components.execution >= rules.minSetupExecution &&
    Math.max(components.location, components.liquidity) >= rules.minSetupLocationOrLiquidity;
  const pending=!ok ? taproPendingAdmission_(ctx,side,symbol,mode,plan) : null;
  if (pending?.ok) return pending;
  return { ok, hard:false, phase:'OBSERVED_SETUP', mode, score, strongComponents, essential, missing, setup:evaluatedSetup,
    pendingReason:pending?.reason,
    reason: ok ? 'SOFT_ADMITTED_SETUP' :
      (!essential ? `SETUP_ESSENTIAL_EVIDENCE_MISSING:${mode}` : `SETUP_EVIDENCE_TOO_WEAK:${score}/${rules.minSetupScore}`) };
}

// When no mode was supplied, choose a mode allowed by BOTH evidence and direction.
function taproResolveSetup_(ctx, side, symbol, modeOverride = null, trend = null, plan = null) {
  const counter = isCounterTrendType(side === 'buy' ? 'Buy Limit' : 'Sell Limit', trend);
  const needsReversal = taproAnalysisRules_(symbol).isXAU && counter &&
    Number(trend?.strength) >= PRIMARY_TREND_MODERATE;
  return taproSetupAdmission_(ctx, side, symbol, modeOverride || (needsReversal ? 'REVERSAL' : null), plan);
}

// Enrich the same geometric candidates used by every provider. Side-level
// observed admissions can be false while a specific pending candidate qualifies.
function taproAnnotateCandidateAdmissions_(book, ctx, symbol, trend,entryData=[]) {
  (book.candidates||[]).forEach(c=>{
    c.setupAdmissions=Object.fromEntries(Object.keys(taproSetupRequirements_()).map(mode=>{
      const admission=taproSetupAdmission_(ctx,c.side,symbol,mode,{entry:c.entry});
      const direction=taproDirectionDecision_(c.type,trend,ctx,symbol,mode);
      const qcScore=admission.score+10-direction.penaltyPoints;
      const riskReasons=taproPlannedRiskReasons_(admission,[{alertType:'Entry',type:c.type,price:c.entry},
        {alertType:'SL',price:c.sl}],symbol,ctx.planning?.atr,ctx.planning?.spread,ctx,entryData);
      return [mode,{ok:admission.ok&&direction.ok&&riskReasons.length===0&&qcScore>=taproAnalysisRules_(symbol).qcThreshold,
        phase:admission.phase,score:admission.score,qcScore,reason:admission.reason,pendingReason:admission.pendingReason,
        direction,riskReasons,zone:admission.zone,awaiting:admission.awaiting,variant:admission.variant}];
    }));
  });
  book.admissibleCount=(book.candidates||[]).filter(c=>Object.values(c.setupAdmissions).some(a=>a.ok)).length;
  book.admissionBlocks={};
  (book.candidates||[]).forEach(c=>Object.values(c.setupAdmissions||{}).filter(a=>!a.ok).forEach(a=>{
    const key=a.direction?.reasons?.[0]||a.riskReasons?.[0]||a.pendingReason||
      (a.reason==='SUPPORTED_PENDING_LIMIT'||a.reason==='ELIGIBLE_SETUP'||a.reason==='SOFT_ADMITTED_SETUP'?'QC_SCORE_BELOW_THRESHOLD':a.reason);
    book.admissionBlocks[key]=(book.admissionBlocks[key]||0)+1;
  }));
  return book;
}

// Legacy text and JSON providers use the same mode field as the structured profile.
function taproReadSetupMode_(content) {
  let obj = content;
  if (typeof content === 'string') {
    try { obj = JSON.parse(content.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,'')); }
    catch (_) { obj = null; }
  }
  const visit = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 4) return null;
    for (const key of Object.keys(node)) {
      if (key.replace(/[_\s]/g,'').toLowerCase() === 'setupmode') return String(node[key]).trim().toUpperCase();
    }
    for (const value of Object.values(node)) { const mode = visit(value, depth+1); if (mode) return mode; }
    return null;
  };
  const text = String(content || '').replace(/\*\*|__/g,'');
  const match = /^\s*Setup[_ ]?Mode\s*:\s*([^\n\r]+)/im.exec(text);
  return visit(obj,0) || (match ? match[1].trim().toUpperCase() : null);
}

// XAU: an admissible reversal can oppose HTF. Continuations still obey their setup rules.
// The same decision is consumed by enforcement and QC, never by geometry generation.
function taproDirectionDecision_(type, trend, ctx, symbol, modeOverride = null) {
  const side = normalizeEntrySideFromType(type);
  const reasons = [], penalties = [];
  const counter = isCounterTrendType(type, trend);
  const significant = Number(trend && trend.strength) >= PRIMARY_TREND_MODERATE;
  const isXAU = taproAnalysisRules_(symbol).isXAU;
  if (isXAU && counter && significant) {
    const admission = taproResolveSetup_(ctx, side, symbol, modeOverride, trend);
    if (!admission.ok || admission.mode !== 'REVERSAL') {
      reasons.push('COUNTER_TREND_REQUIRES_CONFIRMED_REVERSAL');
    } else penalties.push({ code: 'counter-trend', points: taproPolicy_().counterTrendPenalty });
  }
  if (isXAU && ctx && ctx.preferredSide !== 'none' && side !== 'none' && side !== ctx.preferredSide) {
    penalties.push({ code: 'non-preferred-side', points: taproPolicy_().preferredSidePenalty });
  }
  // A closed break against the old swing trend is one risk, even when
  // M5 and M15 report it together. Keep the new direction unpenalized.
  if (taproIsXauUsd_(symbol) && (side==='buy'||side==='sell')) {
    const prior=side==='buy'?'Bullish':'Bearish', opposite=side==='buy'?'Bearish':'Bullish';
    const frames=['m5','m15'].filter(tf=>{
      const s=ctx?.structure?.[tf];
      return s?.trend===prior && (s.bos===opposite || s.choch===opposite);
    });
    if (frames.length) penalties.push({code:'opposing-structure-break',points:taproPolicy_().opposingBreakPenalty,frames});
  }
  return { ok: reasons.length === 0, reasons, penalties,
    penaltyPoints: penalties.reduce((sum, p) => sum + p.points, 0) };
}

function taproTrace_(trace, stage, data) {
  if (trace) trace.events.push(Object.assign({ stage }, data || {}));
}

// Deliberately exclude prompts, provider responses and credentials from the new log.
function taproRecordDecision_(record) {
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    let sheet = ss.getSheetByName('TAProDecisionLog');
    if (!sheet) {
      sheet = ss.insertSheet('TAProDecisionLog');
      sheet.appendRow(['AtUTC', 'PolicyVersion', 'RunID', 'Symbol', 'Username',
        'Outcome', 'DurationMs', 'EventsJSON']);
      sheet.setFrozenRows(1);
    }
    sheet.appendRow([new Date().toISOString(), taproPolicy_().version,
      record.runId || '', record.symbol || '', record.username || '', record.outcome,
      record.durationMs || 0, JSON.stringify(record.events || []).slice(0, 45000)]);
  } catch (error) {
    Logger.log('TAProDecisionLog write failed; inspect execution logs.');
  }
  try {if(typeof taproAuditRecord_==='function')taproAuditRecord_(record);}
  catch(_) {Logger.log('ANALYSIS_AUDIT_WRITE_FAILED');}
}

function taproLogAutoSkip_(symbol, username, outcome, details) {
  taproRecordDecision_({ symbol, username, outcome,
    events: [Object.assign({ stage: 'SCHEDULER' }, details || {})] });
}

function processAnalysisWithDetailedLog(tradeType, symbol, username, model = DEFAULT_AI_MODEL, qcMin = null, options = null) {
  const started = Date.now(), trace = { events: [], automaticAiReservation: options?.automaticAiReservation === true };
  let result;
  try {
    result = taproProcessAnalysis_(tradeType, symbol, username, model, qcMin, trace);
    if(!['AI_COOLDOWN','DATA_STALE'].includes(result?.status)) result = taproAttachRejectedPlanPreview_(trace, result, qcMin);
    return result;
  } catch (error) {
    taproTrace_(trace, 'ERROR', { code: 'UNHANDLED_ANALYSIS_ERROR' });
    throw error;
  } finally {
    // Separate paper ledger; failure here must never block or change a live signal.
    if(result?.status!=='DATA_STALE') taproPaperObserveSafe_(trace, {symbol,username,model,qcMin,
      outcome:result ? (result.status || (result.success ? 'SAVED' : 'REJECTED')) : 'ERROR',
      alerts:result?.success ? result.alerts : []});
    taproRecordDecision_({ symbol, username, runId: trace.runId,
      outcome: result ? (result.status || (result.success ? 'SAVED' : 'REJECTED')) : 'ERROR',
      durationMs: Date.now() - started, events: trace.events, snapshot:trace.paperSnapshot,
      model,source:options?.source||'web-or-direct',
      result:result?{success:result.success,status:result.status,message:result.message,cost:result.cost,
        alerts:(result.alerts||[]).map(a=>({type:a.type,alertType:a.alertType,price:a.price})),
        rejectedPlanPreview:result.rejectedPlanPreview||null}:null });
  }
}

function autoAnalyzeSymbols() {
  return taproAutoAnalyzeSymbols_(false);
}

// Editor Run button: real analysis/publication, bypassing only the AI cooldown.
// Does not reset/claim the automatic slot or create a recurring trigger.
function manualAnalyzeNow() {
  return taproAutoAnalyzeSymbols_(false, true);
}

// Read-only operator diagnostic. Private suffix prevents google.script.run exposure.
function taproInspectAnalysisRuntime_() {
  const props = PropertiesService.getScriptProperties();
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName('TAProDecisionLog');
  const rows = sheet && sheet.getLastRow() > 1
    ? sheet.getRange(Math.max(2, sheet.getLastRow() - 199), 1, Math.min(200, sheet.getLastRow() - 1), 8).getValues() : [];
  const counts = {};
  rows.forEach(row => { counts[row[5]] = (counts[row[5]] || 0) + 1; });
  return { version: taproPolicy_().version, intervalMinutes: taproPolicy_().intervalMs / 60000,
    lastSlot: props.getProperty('TAPRO_LAST_ANALYSIS_SLOT'),
    triggerHandlers: ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()),
    recentDecisionCount: rows.length, outcomes: counts };
}
