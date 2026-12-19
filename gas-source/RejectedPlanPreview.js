// Display-only review metadata. Never publishes alerts, calls a provider or fetches prices.
const TAPRO_REJECTED_PREVIEW_VERSION = 'REJECTED-PLAN-20261006-v1';

function taproRejectedPreviewUnavailable_(reasonCode) {
  return {version:TAPRO_REJECTED_PREVIEW_VERSION,status:'UNAVAILABLE',displayOnly:true,
    liveEligible:false,reasonCode};
}

function taproRejectedPreviewNumber_(value) {
  if (value===null || value===undefined || value==='' || typeof value==='boolean') return null;
  const n=Number(value);return Number.isFinite(n)?n:null;
}

function taproRejectedPreviewLevelsValid_(candidate, snapshot) {
  if (!candidate || !snapshot) return false;
  const entry=taproRejectedPreviewNumber_(candidate.entry),sl=taproRejectedPreviewNumber_(candidate.sl);
  const tp1=taproRejectedPreviewNumber_(candidate.tp1),spot=taproRejectedPreviewNumber_(snapshot.spot);
  if ([entry,sl,tp1,spot].some(n=>n===null || n<=0)) return false;
  return candidate.side==='buy' && candidate.type==='Buy Limit' && sl<entry && entry<spot && tp1>entry
    || candidate.side==='sell' && candidate.type==='Sell Limit' && sl>entry && entry>spot && tp1<entry;
}

function taproRejectedPreviewBuild_(trace, result, qcMin=null) {
  const status=String(result?.status || '');
  // A partial save may already have live rows. Never present it as an unexecuted review plan.
  if (result?.success===true || status==='SAVE_FAILED_OR_PARTIAL') return null;
  if (/^DATA_/.test(status)) return taproRejectedPreviewUnavailable_('MARKET_DATA_UNAVAILABLE');
  if (status==='SKIP_NEWS') return taproRejectedPreviewUnavailable_('NEWS_FILTER_NO_ANALYSIS');
  // A moving market/pre-save gate needs a new safety decision; do not reuse old geometry.
  if (status==='PRE_SAVE_REJECTED') return taproRejectedPreviewUnavailable_('PRE_SAVE_SAFETY_REJECTION');
  if (!['NO_TRADE','ANALYSIS_REJECTED'].includes(status)) return null;
  const events=trace?.events || [];
  const hasDecision=events.some(e=>e.stage==='AI' && e.code==='NO_TRADE'
    || e.stage==='PARSE' && e.code==='VALID');
  if (!hasDecision) return taproRejectedPreviewUnavailable_('MODEL_DECISION_UNAVAILABLE');
  const snapshot=trace?.paperSnapshot;
  if (!snapshot || !Array.isArray(snapshot.book?.candidates)) return taproRejectedPreviewUnavailable_('NO_FROZEN_SNAPSHOT');
  const captured=taproRejectedPreviewNumber_(snapshot.capturedTs);
  if (captured===null || captured<=0 || !(Number(snapshot.atr)>0)
      || snapshot.context?.dataReady!==true || snapshot.trend?.dataReady!==true) return taproRejectedPreviewUnavailable_('MARKET_DATA_UNAVAILABLE');
  // Same frozen snapshot / QC evaluator already used by the paper observer. No extra quote/API call.
  const evaluated=taproPaperEvaluate_(snapshot,qcMin);
  trace.rejectedPreviewEvaluation={snapshot,qcMin,evaluated};
  const eligible=evaluated.filter(c=>taproRejectedPreviewLevelsValid_(c,snapshot)).map(c=>{
    const mode=(c.modes || []).find(m=>m.mode===c.mode);
    const score=taproRejectedPreviewNumber_(mode?.score),threshold=taproRejectedPreviewNumber_(mode?.threshold);
    return {candidate:c,mode,score,threshold};
  }).filter(p=>p.mode && p.score!==null && p.threshold!==null);
  eligible.sort((a,b)=>Number(b.mode.ok)-Number(a.mode.ok)
    || (b.score-b.threshold)-(a.score-a.threshold) || b.score-a.score
    || Number(a.candidate.entryDistanceATR||0)-Number(b.candidate.entryDistanceATR||0)
    || String(a.candidate.id).localeCompare(String(b.candidate.id)));
  if (!eligible.length) return taproRejectedPreviewUnavailable_('NO_GEOMETRY_VALID_CANDIDATE');
  const chosen=eligible[0],c=chosen.candidate;
  const text=(v,max=400)=>String(v==null?'':v).slice(0,max);
  const reasons=Array.from(new Set((chosen.mode.reasons || []).map(r=>text(r)).filter(Boolean))).slice(0,12);
  const aiReason=events.filter(e=>e.stage==='AI' && e.code==='NO_TRADE').slice(-1)[0]?.reason || '';
  return {version:TAPRO_REJECTED_PREVIEW_VERSION,status:'AVAILABLE',displayOnly:true,liveEligible:false,
    decisionStatus:status,runId:text(trace.runId,100),
    selectionBasis:'POLICY_ELIGIBILITY_THEN_QC_MARGIN',evaluatedCount:eligible.length,
    capturedAt:new Date(captured*1000).toISOString(),referencePrice:Number(snapshot.spot),
    decisionReason:text(aiReason,1800),
    plan:{candidateId:text(c.id,40),symbol:text(snapshot.symbol,30),tradeType:text(snapshot.tradeType,30),
      type:c.type,side:c.side,entry:Number(c.entry),sl:Number(c.sl),
      targets:[{label:'TP1',price:Number(c.tp1),rr:Math.abs(Number(c.tp1)-Number(c.entry))/Math.abs(Number(c.entry)-Number(c.sl))}],
      setupMode:text(c.mode,60),source:text(c.source,80),
      qc:{score:chosen.score,percentage:chosen.score,threshold:chosen.threshold,policyPassed:chosen.mode.ok===true,reasons}}};
}

function taproAttachRejectedPlanPreview_(trace, result, qcMin=null) {
  if (!result || typeof result!=='object' || result.success===true) return result;
  try {
    const preview=taproRejectedPreviewBuild_(trace,result,qcMin);
    if (preview) result.rejectedPlanPreview=preview; // Not result.alerts and not a trading message.
  } catch (_) {
    result.rejectedPlanPreview=taproRejectedPreviewUnavailable_('PREVIEW_EVALUATION_FAILED');
    Logger.log('Rejected plan display unavailable; original analysis decision unchanged.');
  }
  return result;
}
