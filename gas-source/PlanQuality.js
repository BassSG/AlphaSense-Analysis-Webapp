// Deterministic plan alternatives. All inputs are frozen CLOSED-bar evidence.
// Ranking is not QC or a probability. No network, broker operations or I/O.
const TAPRO_PLAN_QUALITY_VERSION='PLAN-QUALITY-20261026-v1';
// Keep the lifecycle version above stable: previously frozen pending guards
// must continue working. Price-selection metadata has its own version.
const TAPRO_PRICE_QUALITY_VERSION='STRUCTURAL-QUALITY-20261212-v8-TP';

function taproPlanQualityPolicy_() {
  const p=typeof PLAN_QUALITY==='object'?PLAN_QUALITY:{};
  return {enabled:p.enabled===true,stopAlternatives:Math.max(1,Math.min(3,Number(p.stopAlternatives)||3)),
    targetAlternatives:Math.max(1,Math.min(3,Number(p.targetAlternatives)||3)),
    stopNoiseLookback:Math.max(8,Math.min(40,Math.floor(Number(p.stopNoiseLookback)||20))),
    stopNoiseAtrCap:Math.max(0,Math.min(.75,Number.isFinite(p.stopNoiseAtrCap)?p.stopNoiseAtrCap:.35)),
    stopClusterAtr:Math.max(0,Math.min(.5,Number.isFinite(p.stopClusterAtr)?p.stopClusterAtr:.20)),
    daytradeHorizonMinutes:Math.max(15,Math.min(720,Number(p.daytradeHorizonMinutes)||180)),
    pendingStructureGuard:p.pendingStructureGuard===true,
    pendingConfirmBars:Math.max(2,Math.min(4,Math.floor(Number(p.pendingConfirmBars)||2))),
    skipAiWithoutCandidate:p.skipAiWithoutCandidate===true};
}

function taproStructuralQualityInstruction_() {
  return 'Continuation/breakout modes must pass the same H1/H4 directional-structure check on every admission path; scores never override a conflict. H1 BOS can supersede a lagging trend label, but contrary BOS/CHoCH remains a conflict. Reversals retain their separate evidence requirements. '+
    'When planQualityPolicy is enabled: evaluate the proposed Entry zone, not just the trend at spot. '+
    'Compare entryEvidence (closed-bar reaction, previous visits, invalidation and current M5 approach) as relative quality only; '+
    'a future M5 turn/hold is not required. Candidate approach contains two completed current M5 bars, nearby-entry distance and opposing M5 structure when available; it is relative ranking context only, not a prediction of conditions when the limit fills. Never invent missing M5 evidence or require future confirmation. Stops protect the actual zone anchor and nearby M15 level cluster, plus '+
    'the supplied max(structural/spread buffer, bounded median adverse M15 wick). When a confirmed H1 alternative is provided, compare it with the M15 stop at the same entry: explain the invalidation, added risk distance and resulting RR. H1 is optional and not automatically superior. Wider SL at unchanged lot increases cash risk; position sizing is not assured by this analysis. Compare the observed upper-quartile wick and sample count as context, never a stop-out probability. Never prefer a stop simply because it is narrower, '+
    'or widen it to an unrelated level. TP stays before the first supported opposing obstacle, including an untouched opposing M15 FVG '+
    'when nearer than a swing. For equal Entry and SL, compare TP alternatives first: target ATR distance, historical directional travel, opposing candle body on the path and remaining room. Explain the selected target using supplied evidence. Historical travel starts at the window open, not an actual fill. Compare with recent and same-UTC-hour closed-bar ranges when available; a few past windows are context, not a prediction or probability. The target comparison is conditional on entry, not a deadline. RR is the result, not the objective. '+
    'Copy a chosen candidate unchanged. Custom prices undergo the same geometry, zone and buffer checks and receive the same review. '+
    'Respect configured RR ceiling and live adverse-approach guard. No invented future confirmation or win probability.';
}

function taproQualityM15_(entryData) {
  return (entryData||[]).find(d=>String(d?.timeframe).toLowerCase()==='15m')?.candles||[];
}

function taproQualityStopNoise_(entryData,side,atr,spread,symbol) {
  const p=taproPlanQualityPolicy_(),r=taproAnalysisRules_(symbol);
  const base=Math.max(atr*r.stopBufferAtr,spread*r.stopBufferSpread);
  const c=taproQualityM15_(entryData).slice(0,p.stopNoiseLookback);
  const wicks=c.filter(b=>['o','h','l','c'].every(k=>b[k]!==null&&b[k]!==''&&Number.isFinite(Number(b[k])))&&
    Number(b.h)>=Math.max(Number(b.o),Number(b.c))&&Number(b.l)<=Math.min(Number(b.o),Number(b.c)))
    .map(b=>side==='buy'?Math.min(Number(b.o),Number(b.c))-Number(b.l):Number(b.h)-Math.max(Number(b.o),Number(b.c)));
  const median=wicks.length>=8?taproMedian_(wicks):null;
  const allowance=p.enabled&&r.isXAU&&median!==null?Math.min(median,atr*p.stopNoiseAtrCap):0;
  const buffer=Math.max(base,allowance),sorted=wicks.slice().sort((a,b)=>a-b);
  const wickP75=median===null?null:sorted[Math.floor((sorted.length-1)*.75)];
  return {base,medianWick:median,upperQuartileWick:wickP75,sampleCount:wicks.length,noiseAllowance:allowance,
    wicksExceedingBuffer:median===null?null:wicks.filter(w=>w>buffer).length,
    buffer,capATR:p.stopNoiseAtrCap,basis:'CLOSED_M15_ADVERSE_WICK_MEDIAN',
    evidenceNote:'Historical single-candle wick sizes, not a stop-out rate or forecast.'};
}

// Compare recent range with non-overlapping historical windows ending in the
// same UTC hour. All bars must be contiguous, closed M15 input; never combine
// a market closure with a normal window or manufacture missing prices.
function taproQualitySessionRanges_(candles,horizonMinutes,side) {
  const count=Math.max(2,Math.ceil(horizonMinutes/15)),latest=Number(candles?.[0]?.t);
  const empty={utcHour:null,windows:0,medianRange:null,usable:false,basis:'PRIOR_SAME_UTC_HOUR_CLOSED_M15'};
  if(!Number.isSafeInteger(latest)||latest<=0||latest%900!==0)return empty;
  const asOf=latest+900,hour=new Date(asOf*1000).getUTCHours(),days=new Set(),ranges=[],travel=[];
  for(let i=count;i+count<=candles.length;i++) {
    const end=Number(candles[i]?.t)+900;
    if(!Number.isSafeInteger(end)||end>asOf-count*900||new Date(end*1000).getUTCHours()!==hour)continue;
    const day=Math.floor(end/86400);if(days.has(day))continue;
    const window=candles.slice(i,i+count);
    const valid=window.every((b,j)=>Number.isSafeInteger(Number(b.t))&&Number(b.t)===Number(candles[i].t)-j*900&&
      ['o','h','l','c'].every(k=>b[k]!==null&&b[k]!==''&&Number.isFinite(Number(b[k]))&&Number(b[k])>0)&&
      Number(b.h)>=Math.max(Number(b.o),Number(b.c),Number(b.l))&&Number(b.l)<=Math.min(Number(b.o),Number(b.c),Number(b.h)));
    if(!valid)continue;
    const range=Math.max(...window.map(b=>Number(b.h)))-Math.min(...window.map(b=>Number(b.l)));
    if(!(range>0))continue;
    days.add(day);ranges.push(range);
    const open=Number(window[count-1].o);
    travel.push(side==='buy' ? Math.max(...window.map(b=>Number(b.h)))-open :
      open-Math.min(...window.map(b=>Number(b.l))));
  }
  const median=ranges.length?taproMedian_(ranges):null;
  return {utcHour:hour,windows:ranges.length,medianRange:median===null?null:Number(median.toFixed(6)),
    medianDirectionalTravel:travel.length?taproMedian_(travel):null,usable:ranges.length>=3,basis:empty.basis,asOfUtcTs:asOf,
    note:'Past price ranges, not target-hit probability; windows end before analysis and do not overlap.'};
}

function taproQualityZoneEdge_(zone,side) {
  if(!zone)return null;
  const valid=n=>n!==null&&n!==''&&Number.isFinite(Number(n));
  const values=[side==='buy'?zone.low:zone.high,zone.anchor].filter(valid).map(Number);
  return values.length?(side==='buy'?Math.min(...values):Math.max(...values)):null;
}

// Group only levels within a fixed radius of the selected anchor. No recursive
// widening through a chain of pivots, no use of future bars or unrelated H1/M5 stops.
function taproQualityProtectAnchor_(anchor,levels,side,atr,zone=null) {
  const buy=side==='buy',edge=taproQualityZoneEdge_(zone,side),kind=buy?'low':'high';
  if(!anchor||!Number.isFinite(anchor.price))return null;
  let origin={...anchor};
  if(Number.isFinite(anchor.clusterOrigin))origin.price=anchor.clusterOrigin;
  if(edge!==null&&(buy?edge<origin.price:edge>origin.price))
    origin={price:edge,tf:'15m',kind,index:zone.index,source:'entry-zone-invalidation'};
  const radius=atr*taproPlanQualityPolicy_().stopClusterAtr;
  const nearby=(levels||[]).filter(l=>l.tf==='15m'&&l.kind===kind&&Number.isFinite(l.price)&&
    Math.abs(l.price-origin.price)<=radius+1e-9&&(buy?l.price<=origin.price:l.price>=origin.price));
  const far=nearby.reduce((a,b)=>(buy?b.price<a.price:b.price>a.price)?b:a,origin);
  return {...far,source:far.price!==origin.price?'m15-invalidation-cluster':origin.source||'confirmed-pivot',
    clusterOrigin:origin.price,clusterRadius:radius,clusterLevels:1+nearby.filter(l=>l.price!==origin.price).length};
}

function taproQualityOpposingGaps_(entryData,entry,side) {
  const c=taproQualityM15_(entryData),buy=side==='buy',sign=buy?1:-1;
  return taproFvgs_(c,24).filter(z=>z.index<=16&&z.type===(buy?'Bearish':'Bullish')&&
    Number.isFinite(z.low)&&Number.isFinite(z.high)&&z.high>z.low&&
    !c.slice(0,z.index).some(b=>buy?Number(b.h)>=z.low:Number(b.l)<=z.high))
    .map(z=>({price:buy?z.low:z.high,tf:'15m',kind:buy?'high':'low',index:z.index,
      source:'unfilled-opposing-fvg',low:z.low,high:z.high}))
    .filter(l=>sign*(l.price-entry)>0).sort((a,b)=>sign*(a.price-b.price));
}

// Used by the shared geometry gate, so provider-created prices cannot bypass
// the buffer/obstacle rules used during candidate generation.
function taproRefineStructuralEvidence_(ev,entryData,entry,side,atr,spread,symbol) {
  if(!taproPlanQualityPolicy_().enabled)return ev;
  ev.stopNoise=taproQualityStopNoise_(entryData,side,atr,spread,symbol);
  ev.stopBuffer=ev.stopNoise.buffer;
  ev.protection=taproQualityProtectAnchor_(ev.protection,ev.levels,side,atr);
  ev.opposingSwing=ev.opposing;
  const gap=taproQualityOpposingGaps_(entryData,entry,side)[0];
  if(gap&&(!ev.opposing||Math.abs(gap.price-entry)<Math.abs(ev.opposing.price-entry)))ev.opposing=gap;
  return ev;
}

function taproQualityEntryEvidence_(candidate,ctx,entryData,atr,zone) {
  const buy=candidate.side==='buy',sign=buy?1:-1,c=taproQualityM15_(entryData);
  const origin=zone?{price:taproQualityZoneEdge_(zone,candidate.side),index:zone.index}:candidate.protection;
  const index=Number.isInteger(origin?.index)&&origin.index>=0?origin.index:null;
  // Only the first three CLOSED bars following formation measure the original
  // reaction. An older anchor does not earn extra credit from a longer future path.
  const reaction=index===null?[]:c.slice(Math.max(0,index-3),index);
  const reactionATR=reaction.length?Math.max(0,...reaction.map(b=>sign*(Number(b.c)-Number(origin.price))/atr)):null;
  const newer=index===null?[]:c.slice(0,index);
  let visits=0,wasTouch=false;
  for(const b of newer.slice().reverse()){
    const touch=!!zone&&Number(b.l)<=zone.high&&Number(b.h)>=zone.low;
    if(touch&&!wasTouch)visits++;wasTouch=touch;
  }
  const broken=!!zone&&newer.some(b=>buy?Number(b.c)<origin.price:Number(b.c)>origin.price);
  const m5=ctx?.structure?.m5,opposite=buy?'Bearish':'Bullish';
  const opposingApproach=m5?[m5.trend,m5.bos,m5.choch].includes(opposite):null;
  const r=ctx?.dealingRange,position=Number(r?.high)>Number(r?.low)?(candidate.entry-r.low)/(r.high-r.low):null;
  return {zoneSource:zone?.source||null,anchor:origin?.price??null,formationIndex:index,
    reactionATR,priorVisitEpisodes:visits,closedBeyondAnchor:broken,opposingM5Approach:opposingApproach,
    entryRangePosition:position,limitFillsOnTouch:true,
    notice:'Observed zone evidence at analysis time; no future hold/turn or win probability is implied.'};
}

// Current closed-bar approach context only. This never predicts the future
// approach and never authorizes or cancels a broker order.
function taproEntryApproachEvidence_(candidate,ctx,entryData,atr,nowSec) {
  const c=(entryData||[]).find(d=>String(d?.timeframe||'').toLowerCase()==='5m')?.candles||[];
  const a=c[0],b=c[1],side=candidate?.side,spot=Number(ctx?.spot),entry=Number(candidate?.entry);
  const valid=x=>x&&Number.isFinite(Number(x.t))&&Number(x.t)%300===0&&
    ['o','h','l','c'].every(k=>x[k]!==null&&x[k]!==''&&Number.isFinite(Number(x[k]))&&Number(x[k])>0)&&
    Number(x.h)>=Math.max(Number(x.o),Number(x.c),Number(x.l))&&Number(x.l)<=Math.min(Number(x.o),Number(x.c),Number(x.h));
  if(!['buy','sell'].includes(side)||!(atr>0)||!Number.isFinite(nowSec)||!Number.isFinite(spot)||!Number.isFinite(entry)||
    !valid(a)||!valid(b)||Number(a.t)-Number(b.t)!==300||Number(a.t)+300>nowSec||nowSec-(Number(a.t)+300)>900)
    return {available:false,reason:'M5_CLOSED_DATA_UNAVAILABLE',rankPenalty:0};
  const sign=side==='buy'?1:-1,distance=sign*(spot-entry)/atr;
  if(!(distance>0))return {available:false,reason:'ENTRY_SIDE_CHANGED',rankPenalty:0};
  const m5=ctx?.structure?.m5,opp=side==='buy'?'Bearish':'Bullish';
  if(!m5||![m5.trend,m5.bos,m5.choch].some(x=>['Bullish','Bearish','Sideways','Neutral'].includes(x)))
    return {available:false,reason:'M5_STRUCTURE_UNAVAILABLE',rankPenalty:0};
  const opposing=[m5.trend,m5.bos,m5.choch].includes(opp);
  const bothAdverse=sign*(Number(a.c)-Number(a.o))<0&&sign*(Number(b.c)-Number(b.o))<0;
  const movement=Math.max(0,-sign*(Number(a.c)-Number(b.o))/atr);
  const proximity=Math.max(0,1-Math.min(1,distance));
  const penalty=opposing&&bothAdverse?4*Math.min(1,movement)*proximity:0;
  return {available:true,asOf:Number(a.t)+300,consecutiveAdverse:bothAdverse,opposingStructure:opposing,
    adverseMoveATR:Number(movement.toFixed(4)),distanceATR:Number(distance.toFixed(4)),rankPenalty:Number(penalty.toFixed(3)),
    note:'Current closed M5 context, not future approach or win probability; relative candidate ranking only.'};
}

function taproQualityZone_(ctx,side,entry,seed) {
  const zones=(ctx?.planning?.zones?.[side]||[]).filter(z=>entry>=z.low-1e-9&&entry<=z.high+1e-9);
  // Keep range/continuation/breakout intent attached to the seed that created it.
  return zones.find(z=>seed?.zone && z.mode===seed.zone.mode && z.source===seed.zone.source &&
    Math.abs(z.low-seed.zone.low)<1e-8 && Math.abs(z.high-seed.zone.high)<1e-8) ||
    zones.find(z=>seed?.source==='15m-range-edge'?z.mode==='RANGE_REVERSION':
      /breakout/.test(seed?.source||'')?z.mode==='BREAKOUT_RETEST':z.mode==='PULLBACK_CONTINUATION') || zones[0] || null;
}

function taproQualityStopBoundary_(admission,side,atr,spread,symbol,entryData=[]) {
  const z=admission?.zone;if(!z)return null;
  const buffer=taproQualityStopNoise_(entryData,side,atr,spread,symbol).buffer;
  const buy=side==='buy';
  const edge=taproQualityZoneEdge_(z,side);
  return Number.isFinite(edge)&&Number.isFinite(buffer)?edge+(buy?-buffer:buffer):null;
}

function taproQualityPendingRisk_(admission,alerts,symbol,atr,spread,ctx=null,entryData=[]) {
  if(!taproPlanQualityPolicy_().enabled||!taproAnalysisRules_(symbol).isXAU||!admission?.ok)return [];
  const e=alerts.find(a=>a.alertType==='Entry'),sl=Number(alerts.find(a=>a.alertType==='SL')?.price);
  const side=normalizeEntrySideFromType(e?.type);
  // An observed setup score must not exempt a future Limit at a matching zone
  // from protecting that zone. No extra zone-membership gate for observed setups.
  let zones=admission.zone?[admission.zone]:(ctx?.planning?.zones?.[side]||[])
    .filter(z=>z.mode===admission.mode&&Number(e?.price)>=z.low-1e-9&&Number(e?.price)<=z.high+1e-9);
  if(!zones.length)return admission.phase==='PENDING_LIMIT'?['PENDING_ZONE_INVALIDATION_UNAVAILABLE']:[];
  zones=zones.filter(z=>!taproEntryZoneBroken_(z,side,taproQualityM15_(entryData)));
  if(!zones.length)return ['ENTRY_ZONE_ALREADY_INVALIDATED'];
  // Several overlapping valid zones are alternatives, not one oversized zone.
  // Every path uses the closest structural invalidation that actually fits.
  const boundaries=zones.map(zone=>taproQualityStopBoundary_({...admission,zone},side,Number(atr),Number(spread),symbol,entryData));
  const boundary=boundaries.filter(Number.isFinite).sort((a,b)=>side==='buy'?b-a:a-b)[0]??null;
  if(boundary===null||!Number.isFinite(sl))return ['PENDING_ZONE_INVALIDATION_UNAVAILABLE'];
  if(side==='buy'?sl<=boundary+1e-9:sl>=boundary-1e-9)return [];
  return [admission.mode==='RANGE_REVERSION'?'RANGE_SL_MUST_INVALIDATE_TESTED_EDGE':'PENDING_SL_MUST_PROTECT_ENTRY_ZONE'];
}

function taproQualityTargets_(ev,entry,side,entryData,ctx) {
  const buy=side==='buy',sign=buy?1:-1,nearest=ev.opposing;
  if(!nearest)return [];
  const cap=entry+sign*ev.roomAfterBuffer,targets=[];
  const add=(price,kind,anchor)=>{
    if(!Number.isFinite(price)||sign*(price-entry)<=0||sign*(price-cap)>1e-9)return;
    if(!targets.some(t=>Math.abs(t.price-price)<1e-8))targets.push({price,kind,anchor});
  };
  add(cap,nearest.source==='unfilled-opposing-fvg'?'opposing-fvg-edge':'opposing-pivot',nearest);
  const candles=(entryData.find(d=>String(d.timeframe).toLowerCase()===nearest.tf)?.candles)||[];
  const bar=candles[nearest.index];
  if(nearest.source!=='unfilled-opposing-fvg'&&bar&&[bar.o,bar.c].every(n=>n!==null&&n!==''&&Number.isFinite(Number(n)))) {
    const body=buy?Math.max(Number(bar.o),Number(bar.c)):Math.min(Number(bar.o),Number(bar.c));
    add(body-sign*ev.targetBuffer,'opposing-candle-body',{...nearest,price:body,source:'confirmed-opposing-body'});
  }
  // An unfilled opposing M15 FVG is another real internal obstacle, never a
  // licence to jump past the nearest opposing swing or to target a fixed R.
  const m15=entryData.find(d=>String(d.timeframe).toLowerCase()==='15m')?.candles||[];
  for(const z of ctx?.m15Fvgs||[]) {
    if(z.type!==(buy?'Bearish':'Bullish')||!(z.index>=0)||z.index>16)continue;
    const edge=Number(buy?z.low:z.high);
    if(!Number.isFinite(edge)||m15.slice(0,z.index).some(b=>buy?Number(b.h)>=edge:Number(b.l)<=edge))continue;
    add(edge-sign*ev.targetBuffer,'opposing-fvg-edge',{price:edge,tf:'15m',kind:buy?'high':'low',index:z.index,source:'unfilled-opposing-fvg'});
  }
  return targets.slice(0,taproPlanQualityPolicy_().targetAlternatives);
}

function taproQualityRank_(candidate,ctx,entryData,atr,zone) {
  const p=taproPlanQualityPolicy_(),buy=candidate.side==='buy',sign=buy?1:-1;
  const candles=entryData.find(d=>String(d.timeframe).toLowerCase()==='15m')?.candles||[];
  const count=Math.max(2,Math.ceil(p.daytradeHorizonMinutes/15)),latest=Number(candles[0]?.t);
  const recent=candles.slice(0,count).filter(c=>!Number.isFinite(latest)||
    (Number.isFinite(Number(c.t))&&latest-Number(c.t)>=0&&latest-Number(c.t)<p.daytradeHorizonMinutes*60));
  const range=recent.length?Math.max(...recent.map(c=>Number(c.h)))-Math.min(...recent.map(c=>Number(c.l))):atr;
  const scale=Math.max(atr,range),reward=sign*(candidate.tp1-candidate.entry),risk=sign*(candidate.entry-candidate.sl);
  const effort=reward/scale;
  const session=taproQualitySessionRanges_(candles,p.daytradeHorizonMinutes,candidate.side);
  // Smoothing is only a ranking input when at least three separate previous
  // UTC days have complete windows. Otherwise retain the existing reference.
  const sessionScale=session.usable?Math.max(atr,(range+session.medianRange)/2):scale;
  const sessionEffort=reward/sessionScale;
  const entryEvidence=taproQualityEntryEvidence_(candidate,ctx,entryData,atr,zone);
  const approach=taproEntryApproachEvidence_(candidate,ctx,entryData,atr,Date.now()/1000);
  const reaction=Math.min(1,Math.max(0,entryEvidence.reactionATR||0));
  const location=(zone?14:8)+reaction*6+Math.max(0,4-entryEvidence.priorVisitEpisodes)+
    (entryEvidence.opposingM5Approach===false?2:0)-(entryEvidence.closedBeyondAnchor?6:0);
  const zoneEdge=taproQualityZoneEdge_(zone,candidate.side);
  const far=zoneEdge===null?candidate.protection.price:buy?Math.min(zoneEdge,candidate.protection.price):Math.max(zoneEdge,candidate.protection.price);
  const clearance=buy?far-candidate.sl:candidate.sl-far;
  const stopIntegrity=clearance>=candidate.stopBuffer-1e-8?20:0;
  const anchor=candidate.protection,index=Number.isInteger(anchor.index)?anchor.index:null;
  const anchorCandles=anchor.tf==='1h'?(entryData.find(d=>String(d.timeframe).toLowerCase()==='1h')?.candles||[]):candles;
  const after=index===null?[]:anchorCandles.slice(Math.max(0,index-3),index);
  const anchorReaction=after.length?Math.max(0,...after.map(b=>sign*(Number(b.c)-anchor.price)/atr)):0;
  const related=zoneEdge===null||Math.abs(anchor.price-zoneEdge)<=atr*p.stopClusterAtr+1e-9;
  // No risk/ATR or RR term: a narrower stop earns no bonus and a wider stop
  // earns no bonus either. Prefer a relevant M15 anchor with an observed reaction.
  const stopEvidence=(anchor.tf==='15m'||anchor.tf==='1h'?4:0)+(related?3:0)+3*Math.min(1,anchorReaction);
  // A confirmed swing can lie beyond its candle body. Compare that intervening
  // price explicitly instead of awarding a bonus purely for the target label.
  const pivot=candidate.opposing;
  const opposingBar=pivot && pivot.source!=='unfilled-opposing-fvg' &&
    entryData.find(frame=>frame.timeframe===pivot.tf)?.candles?.[pivot.index];
  const body=opposingBar && [opposingBar.o,opposingBar.c].every(Number.isFinite)
    ? (buy?Math.max:Math.min)(opposingBar.o,opposingBar.c) : null;
  const crossesBody=Number.isFinite(body) && sign*(body-candidate.entry)>0 && sign*(candidate.tp1-body)>0;
  const targetEvidence=crossesBody?9:10;
  const retestPenalty=entryEvidence.priorVisitEpisodes>=2&&approach.available&&approach.opposingStructure&&
    approach.distanceATR<=1&&approach.adverseMoveATR>0?Math.min(2,entryEvidence.priorVisitEpisodes-1):0;
  const reference=session.usable?Math.max(atr,session.medianDirectionalTravel):sessionScale;
  const directionalEffort=reward/reference;
  const horizonFit=8/(1+sessionEffort)+8/(1+directionalEffort);
  const regime=ctx?.planning?.range?.ok?'TESTED_RANGE':ctx?.structure?.h1?.trend==='Sideways'?'MIXED':'TREND_CONTEXT';
  return {version:TAPRO_PRICE_QUALITY_VERSION,score:Number((location+stopIntegrity+stopEvidence+targetEvidence+horizonFit-approach.rankPenalty-retestPenalty).toFixed(3)),
    components:{location,stopIntegrity,stopEvidence,targetEvidence,horizonFit,approachPenalty:approach.rankPenalty,retestPenalty},regime,entryEvidence,approach,
    targetEffort:Number(effort.toFixed(6)),observedRange:Number(range.toFixed(6)),observedBars:recent.length,
    targetHorizon:{...session,rewardATR:reward/atr,directionalReference:reference,directionalEffort,crossesOpposingBody:crossesBody,referenceRange:Number(sessionScale.toFixed(6)),targetEffort:Number(sessionEffort.toFixed(6)),
      entryDistance:Number.isFinite(Number(ctx?.spot))?Number(Math.abs(Number(ctx.spot)-candidate.entry).toFixed(6)):null,
      conditionalOnEntry:true},
    horizonMinutes:p.daytradeHorizonMinutes,zone:zone||null,
    explanation:'Entry-zone evidence, M15 or confirmed H1 invalidation and target effort; no bonus for narrow/wide SL or high RR. Not QC or win probability.'};
}

// Only an already-confirmed H1 pivot outside the entry-zone invalidation may
// provide an alternative. No future bar, unconfirmed extreme, or extra gate.
function taproQualityH1Anchor_(ctx,side,entry,boundary) {
  const buy=side==='buy',kind=buy?'low':'high',h1=ctx?.structure?.h1;
  const p=buy?h1?.lastLow:h1?.lastHigh;
  if(!p||p.kind!==kind||!Number.isInteger(p.index)||p.index<2||p.index>32||
     !Number.isFinite(p.price)||!Number.isFinite(entry)||!Number.isFinite(boundary)||
     !(buy?p.price<entry&&p.price<=boundary+1e-9:p.price>entry&&p.price>=boundary-1e-9))return null;
  return {price:p.price,tf:'1h',kind,index:p.index,source:'confirmed-h1-invalidation'};
}

function taproBuildEntryVariants_(symbol,side,seed,ev,entryData,atr,spot,spread,ctx,roundDown,roundUp,targetContext=null) {
  const result={candidates:[],rejected:[]},buy=side==='buy',sign=buy?1:-1,entry=seed.price;
  if(!ev.protection){result.rejected.push('NO_PROTECTIVE_ANCHOR_AT_ENTRY');return result;}
  if(!ev.opposing){result.rejected.push('NO_OPPOSING_TARGET');return result;}
  const zone=taproQualityZone_(ctx,side,entry,seed);
  if(zone&&taproEntryZoneBroken_(zone,side,taproQualityM15_(entryData))){
    result.rejected.push('ENTRY_ZONE_ALREADY_INVALIDATED');return result;
  }
  let boundary=zone?taproQualityZoneEdge_(zone,side):ev.protection.price;
  if(Number.isFinite(seed.rangeAnchor))boundary=buy?Math.min(boundary,seed.rangeAnchor):Math.max(boundary,seed.rangeAnchor);
  const anchors=ev.levels.filter(l=>l.tf==='15m'&&l.kind===(buy?'low':'high')&&
    (buy?l.price<entry&&l.price<=boundary+1e-9:l.price>entry&&l.price>=boundary-1e-9));
  // The boundary belongs to a supported zone. It is a valid invalidation reference
  // even if no second pivot is outside that zone. Never use M5 as a stop anchor.
  if(zone&&Number.isFinite(boundary)&&!anchors.some(a=>Math.abs(a.price-boundary)<1e-8))
    anchors.push({price:boundary,tf:'15m',kind:buy?'low':'high',index:zone.index,source:'entry-zone-invalidation'});
  if(!zone&&!anchors.some(a=>Math.abs(a.price-ev.protection.price)<1e-8))anchors.push(ev.protection);
  anchors.sort((a,b)=>Math.abs(a.price-entry)-Math.abs(b.price-entry)||Number(a.index||0)-Number(b.index||0));
  const rules=taproAnalysisRules_(symbol),anchorPrices=new Set();
  const viableAnchors=anchors.map(a=>taproQualityProtectAnchor_(a,ev.levels,side,atr,zone)).filter(a=>{
    if(!Number.isFinite(a.price)||anchorPrices.has(a.price))return false;anchorPrices.add(a.price);
    const sl=buy?roundDown(a.price-ev.stopBuffer):roundUp(a.price+ev.stopBuffer),risk=sign*(entry-sl);
    return risk+1e-9>=Math.max(atr*rules.slAtrMult,spread*rules.slSpreadMult)&&risk<=atr*rules.maxSlAtrMult+1e-9;
  });
  const selectedAnchors=viableAnchors.slice(0,taproPlanQualityPolicy_().stopAlternatives);
  const h1=taproQualityH1Anchor_(ctx,side,entry,boundary);
  if(h1) {
    const sl=buy?roundDown(h1.price-ev.stopBuffer):roundUp(h1.price+ev.stopBuffer),risk=sign*(entry-sl);
    if(risk+1e-9>=Math.max(atr*rules.slAtrMult,spread*rules.slSpreadMult)&&risk<=atr*rules.maxSlAtrMult+1e-9 &&
       !selectedAnchors.some(a=>Math.abs(a.price-h1.price)<1e-8))selectedAnchors.push(h1);
  }
  const seen=new Set();
  for(const protection of selectedAnchors) {
    const raw=protection.price-sign*ev.stopBuffer,sl=buy?roundDown(raw):roundUp(raw);
    for(const base of taproQualityTargets_(ev,entry,side,entryData,ctx)) {
      let target=targetContext?taproTargetChoice_(base,{
        username:targetContext.username,symbol,side,asOf:targetContext.asOf,entry,sl,atr,
        minRR:rules.minTp1Rr,maxRR:rules.maxTp1Rr,buffer:ev.targetBuffer
      },entryData,targetContext.rows):base;
      let tp1=buy?roundDown(target.price):roundUp(target.price);
      const alerts=[{alertType:'Entry',type:buy?'Buy Limit':'Sell Limit',price:entry},{alertType:'SL',price:sl},{alertType:'TP1',price:tp1}];
      let gate=softGateCoreSetup(alerts,symbol,entryData,atr,'daytrade',{spot,spread});
      if(target!==base&&!gate.ok){
        target=base;tp1=buy?roundDown(base.price):roundUp(base.price);alerts[2].price=tp1;
        gate=softGateCoreSetup(alerts,symbol,entryData,atr,'daytrade',{spot,spread});
      }
      const key=[entry,sl,tp1].join('|');
      if(seen.has(key))continue;seen.add(key);
      if(!gate.ok){result.rejected.push(...gate.reasons);continue;}
      const c={side,type:alerts[0].type,entry,sl,tp1,rr:gate.metrics.rr1,riskATR:Math.abs(entry-sl)/atr,
        entryDistanceATR:Math.abs(spot-entry)/atr,protection,opposing:ev.opposing,source:seed.source,
        stopBuffer:ev.stopBuffer,stopNoise:ev.stopNoise||null,targetBuffer:ev.targetBuffer+(target.evidence?.extraBuffer||0),targetBasis:'before-opposing-structure',target};
      c.planQuality=taproQualityRank_(c,ctx,entryData,atr,zone);
      const ap=c.planQuality.approach;
      if(ap.available&&ap.opposingStructure&&ap.consecutiveAdverse&&ap.adverseMoveATR>=TAPRO_BALANCED_INPUTS.adverseMoveATR&&ap.distanceATR<=TAPRO_BALANCED_INPUTS.nearEntryATR){result.rejected.push("ENTRY_ADVERSE_APPROACH");continue;}
      if(h1) {
        const h1sl=buy?roundDown(h1.price-ev.stopBuffer):roundUp(h1.price+ev.stopBuffer),h1risk=Math.abs(entry-h1sl);
        c.planQuality.h1StopComparison={anchor:h1,buffer:ev.stopBuffer,stopPrice:h1sl,riskDistance:h1risk,
          riskATR:h1risk/atr,rr:h1risk>0?Math.abs(tp1-entry)/h1risk:null,
          selectedStopCoversH1:buy?sl<=h1sl+1e-9:sl>=h1sl-1e-9,
          withinStopDistanceLimits:h1risk+1e-9>=Math.max(atr*rules.slAtrMult,spread*rules.slSpreadMult)&&h1risk<=atr*rules.maxSlAtrMult+1e-9,
          note:'Reference from confirmed H1, not an extra gate, win probability or a promise of equal cash risk. A matching price may also be an M15 pivot; model must select an admitted candidate.'};
      }
      result.candidates.push(c);
    }
  }
  if(!viableAnchors.length)result.rejected.push('NO_STOP_ANCHOR_PROTECTING_ENTRY_ZONE_WITHIN_RISK_LIMITS');
  return result;
}

function taproSelectQualityCandidates_(found,limit) {
  const admitted=c=>Object.values(c.setupAdmissions||{}).some(a=>a.ok)?1:0;
  const sorted=found.slice().sort((a,b)=>admitted(b)-admitted(a)||
    (Number(b.planQuality?.score)||0)-(Number(a.planQuality?.score)||0)||a.entryDistanceATR-b.entryDistanceATR);
  const result=[],entries=new Set(),prices=new Set();
  const add=c=>{const key=[c.entry,c.sl,c.tp1].join('|');if(prices.has(key))return;prices.add(key);result.push(c);entries.add(c.entry);};
  // Reserve one slot for a different TP at the same Entry and SL
  // when there is room. Keep other Entry locations and never displace an
  // admitted variant with a rejected one. No extra AI calls or candidate slots.
  for(const tier of [1,0]) {
    const list=sorted.filter(c=>admitted(c)===tier);
    const top=list.find(c=>!prices.has([c.entry,c.sl,c.tp1].join('|')));
    let alternate=null;
    if(top && limit-result.length>=2) {
      alternate=list.find(c=>c.entry===top.entry&&c.sl===top.sl&&c.tp1!==top.tp1) ||
        list.find(c=>c.entry===top.entry&&c.tp1===top.tp1&&c.sl!==top.sl&&c.protection?.tf!==top.protection?.tf&&c.protection?.tf==='1h') ||
        list.find(c=>c.entry===top.entry&&c.sl!==top.sl&&c.protection?.tf!==top.protection?.tf&&c.protection?.tf==='1h') ||
        list.find(c=>c.entry===top.entry&&c.sl!==top.sl) ||
        list.find(c=>c.entry===top.entry&&c.tp1!==top.tp1);
      add(top);
    }
    if(alternate&&result.length<limit)add(alternate);
    if(top && alternate && top.sl===alternate.sl && limit-result.length>=2) {
      const stopComparison=list.find(c=>c.entry===top.entry && c.tp1===top.tp1 &&
        c.sl!==top.sl && c.protection?.tf!==top.protection?.tf);
      if(stopComparison)add(stopComparison);
    }
    for(const c of list){if(result.length>=limit)break;if(!entries.has(c.entry))add(c);}
    for(const c of list){if(result.length>=limit)break;add(c);}
  }
  return result;
}

function taproPreflightThaiSummary_(diagnostics) {
  const d=diagnostics||{}, direction=x=>({Bullish:'ขาขึ้น',Bearish:'ขาลง',Sideways:'แกว่งออกข้าง'})[x]||'ไม่ชัดเจน';
  const lines=[`H1 ${direction(d.h1?.trend)}, M15 ${direction(d.m15?.trend)}, H4 ${direction(d.h4?.trend)}`];
  for(const x of d.examples||[]) {
    const a=x.admission||{}, missing=(a.missing||[]).map(v=>({context:'บริบทแนวโน้ม',liquidity:'หลักฐานการย่อ/สภาพคล่อง',structure:'โครงสร้าง',location:'ตำแหน่ง Entry',execution:'จังหวะส่งคำสั่ง'})[v]||v);
    const reasons=[];if(missing.length)reasons.push('หลักฐานไม่ครบ: '+missing.join(', '));
    if(a.pendingReason==='PENDING_DIRECTION_OR_STRUCTURE_CONFLICT')reasons.push('ทิศทางหรือโครงสร้าง H1/M15/H4 ขัดเงื่อนไข Pending');
    if(a.pendingReason==='PENDING_RANGE_NOT_ESTABLISHED')reasons.push('กรอบราคายังยืนยันไม่ครบ');
    for(const r of x.reasons||[])if(String(r).startsWith('QC_SCORE_BELOW_THRESHOLD'))reasons.push(String(r));
    lines.push(`${x.side==='buy'?'Buy':'Sell'} ${x.id}: คะแนน ${x.score}; ${reasons.join('; ')||'ไม่ผ่าน '+(x.reasons||[]).join(', ')}`);
  }
  for(const [side,g] of Object.entries(d.geometry||{})) {
    const r=g.rejected||{}, room=Object.entries(r).filter(([k])=>k.includes('room-insufficient')).reduce((sum,[,v])=>sum+Number(v),0);
    if(room||r.RR_BELOW_MINIMUM)lines.push(`${side==='buy'?'Buy':'Sell'}: ตัวเลือกที่ถูกตัดเพราะพื้นที่ TP ไม่พอ ${room}, RR ต่ำกว่าขั้นต่ำ ${r.RR_BELOW_MINIMUM||0}`);
  }
  return lines.join(' | ');
}

function taproCandidatePreflight_(snapshot,qcMin) {
  if(!taproPlanQualityPolicy_().enabled||!taproPlanQualityPolicy_().skipAiWithoutCandidate||
     !snapshot||!taproAnalysisRules_(snapshot.symbol).isXAU||!snapshot.book)return {skip:false};
  // Respect an explicit operator QC override instead of assuming the default 62.
  const evaluated=taproPaperEvaluate_(snapshot,qcMin);
  const passed=evaluated.filter(c=>c.modes.some(m=>m.ok));
  const structure=snapshot.context?.structure||{}, compact=x=>({trend:x?.trend||null,bos:x?.bos||null,choch:x?.choch||null});
  const examples=taproPaperSelect_(evaluated,[]).map(c=>({id:c.id,side:c.side,mode:c.mode,score:c.score,
    reasons:c.reasons,admission:c.setupAdmissions?.[c.mode] ? {
      missing:c.setupAdmissions[c.mode].missing||[],pendingReason:c.setupAdmissions[c.mode].pendingReason||null,
      reason:c.setupAdmissions[c.mode].reason||null}:null}));
  const geometry={};
  for(const [side,stats] of Object.entries(snapshot.book.sides||{})) {
    const rejected={};for(const [reason,count] of Object.entries(stats.rejected||{})) {
      const key=reason.startsWith('RR TP1')?'RR_BELOW_MINIMUM':reason.startsWith('SL ต้องพ้น')?'SL_INSIDE_STRUCTURE':reason;
      rejected[key]=(rejected[key]||0)+count;
    }
    geometry[side]={tested:stats.tested,geometryValid:stats.geometryValid,returned:stats.returned,rejected};
  }
  return {skip:passed.length===0,evaluated:evaluated.length,admissible:passed.length,
    reason:'NO_ADMISSIBLE_CANDIDATES',blocks:snapshot.book.admissionBlocks||{},
    diagnostics:{h4:compact(structure.h4),h1:compact(structure.h1),m15:compact(structure.m15),rangeReason:snapshot.context?.planning?.range?.reason||null,geometry,examples}};
}

function taproSelectedQuality_(snapshot,alerts,mode=null) {
  if(!snapshot?.book)return null;
  const matched=snapshot.book.candidates.find(c=>taproPaperMatches_(c,alerts));
  if(matched)return matched;
  if(!taproPlanQualityPolicy_().enabled||!taproAnalysisRules_(snapshot.symbol).isXAU)return null;
  const e=alerts.find(a=>a.alertType==='Entry'),sl=Number(alerts.find(a=>a.alertType==='SL')?.price),tp1=Number(alerts.find(a=>a.alertType==='TP1')?.price);
  const entry=Number(e?.price),side=normalizeEntrySideFromType(e?.type),s=snapshot;
  const gate=softGateCoreSetup(alerts,s.symbol,s.entryData,s.atr,s.tradeType,s);
  if(!gate.ok)return null;
  const ev=gate.metrics.structure;
  const zones=(s.context?.planning?.zones?.[side]||[]).filter(z=>(!mode||z.mode===mode)&&entry>=z.low-1e-9&&entry<=z.high+1e-9);
  const zone=zones.filter(z=>{const b=taproQualityStopBoundary_({zone:z},side,s.atr,s.spread,s.symbol,s.entryData);return side==='buy'?sl<=b+1e-9:sl>=b-1e-9;})
    .sort((a,b)=>Math.abs(taproQualityZoneEdge_(a,side)-entry)-Math.abs(taproQualityZoneEdge_(b,side)-entry))[0]||null;
  const protection=taproQualityProtectAnchor_(ev.protection,ev.levels,side,s.atr,zone);
  const target=taproQualityTargets_(ev,entry,side,s.entryData,s.context).find(t=>Math.abs(t.price-tp1)<.011)||
    {price:tp1,kind:'custom-before-opposing-structure',anchor:ev.opposing};
  const candidate={id:null,side,type:e.type,entry,sl,tp1,rr:gate.metrics.rr1,riskATR:gate.metrics.risk/s.atr,
    entryDistanceATR:Math.abs(s.spot-entry)/s.atr,protection,opposing:ev.opposing,source:'model-custom',
    stopBuffer:ev.stopBuffer,stopNoise:ev.stopNoise,targetBuffer:ev.targetBuffer,targetBasis:'before-opposing-structure',target};
  candidate.planQuality=taproQualityRank_(candidate,s.context,s.entryData,s.atr,zone);
  return candidate;
}

function taproFreezePendingGuard_(ctx,mode,side,atr,spread) {
  if(!taproPlanQualityPolicy_().enabled||!taproPlanQualityPolicy_().pendingStructureGuard||
    !['PULLBACK_CONTINUATION','BREAKOUT_RETEST','RANGE_REVERSION','REVERSAL'].includes(mode))return null;
  const buy=side==='buy',h1=buy?ctx?.structure?.h1?.lastLow:ctx?.structure?.h1?.lastHigh;
  const level=mode==='BREAKOUT_RETEST'?Number(buy?ctx?.breakout?.priorHigh:ctx?.breakout?.priorLow):
    mode==='RANGE_REVERSION'?Number(buy?ctx?.planning?.range?.high:ctx?.planning?.range?.low):Number(h1?.price);
  if(!(level>0)||!Number.isFinite(level))return null;
  const buffer=Math.max(Number(atr)*.20,Number(spread)*2),spot=Number(ctx?.spot);
  const alreadyBeyond=mode==='RANGE_REVERSION'?(buy?spot>level+buffer:spot<level-buffer):
    (buy?spot<level-buffer:spot>level+buffer);
  if(!Number.isFinite(spot)||alreadyBeyond)return null;
  return {version:TAPRO_PLAN_QUALITY_VERSION,mode,side,level,buffer,
    confirmationBars:taproPlanQualityPolicy_().pendingConfirmBars,
    requireH1Close:['PULLBACK_CONTINUATION','REVERSAL'].includes(mode),
    reason:mode==='RANGE_REVERSION'?'PENDING_RANGE_BROKEN':mode==='BREAKOUT_RETEST'?'PENDING_ACCEPTED_BREAK_FAILED':'PENDING_H1_STRUCTURE_INVALIDATED'};
}

function taproPendingGuardStep_(plan,state,bar) {
  const guard=plan.pendingGuard;
  // Only newly published plans opt in. Old plans and OPEN/REVIEW are untouched.
  if(!guard||guard.version!==TAPRO_PLAN_QUALITY_VERSION||state.phase!=='WAITING'||state.entryKnown||
    !['buy','sell'].includes(guard.side)||guard.side!==plan.side||
    !['PULLBACK_CONTINUATION','BREAKOUT_RETEST','RANGE_REVERSION','REVERSAL'].includes(guard.mode)||
    typeof guard.requireH1Close!=='boolean'||guard.requireH1Close!==['PULLBACK_CONTINUATION','REVERSAL'].includes(guard.mode)||
    !Number.isFinite(guard.level)||!(guard.level>0)||!Number.isFinite(guard.buffer)||guard.buffer<0||
    !Number.isInteger(guard.confirmationBars)||guard.confirmationBars<2||guard.confirmationBars>4)return null;
  const bucket=Math.floor(bar.t/900)*900;
  if(bucket<plan.publishedTs)return null;
  let q=state.qualityGuard;
  if(!q)q={bucket,nextTs:bucket,count:0,closes:0};
  if(q.bucket!==bucket)q={bucket,nextTs:bucket,count:0,closes:q.nextTs===bucket?q.closes:0};
  if(bar.t!==q.nextTs){q.count=-1;q.closes=0;state.qualityGuard=q;return null;}
  q.nextTs=bar.t+60;q.count++;state.qualityGuard=q;
  if(q.count!==15||q.nextTs%900!==0)return null;
  const buy=plan.side==='buy',range=guard.mode==='RANGE_REVERSION';
  const close=Number(bar.c);
  const beyond=range?(buy?close>guard.level+guard.buffer:close<guard.level-guard.buffer):
    (buy?close<guard.level-guard.buffer:close>guard.level+guard.buffer);
  q.closes=beyond?q.closes+1:0;
  if(q.closes<guard.confirmationBars)return null;
  // H1 invalidation needs a full post-publication hour, not just a partial H1
  // candle or an ordinary M15 pullback. No present-day context enters replay.
  if(guard.requireH1Close&&(q.nextTs%3600!==0||q.nextTs-3600<plan.publishedTs))return null;
  return {reason:guard.reason,t:q.nextTs,level:guard.level,closes:q.closes};
}

// Owner editor diagnostic only: no quotes, AI, Sheet writes or broker commands.
function diagnosePlanQuality() {
  taproPaperRequireOperator_();
  const policy=taproPlanQualityPolicy_(),rules=taproAnalysisRules_('XAU/USD');
  const result={version:TAPRO_PRICE_QUALITY_VERSION,pendingGuardVersion:TAPRO_PLAN_QUALITY_VERSION,policy,qcThreshold:rules.qcThreshold,
    minRR:rules.minTp1Rr,maxRR:rules.maxTp1Rr,intervalMinutes:taproPolicy_().intervalMs/60000,
    singleTarget:true,guardOnlyNewPendingPlans:true,paidAiCalls:0,brokerOrders:0,sheetWrites:0};
  result.passed=policy.enabled&&rules.maxTp1Rr===TAPRO_BALANCED_INPUTS.maxRR&&rules.minTp1Rr===1.05&&rules.qcThreshold===62;
  Logger.log(JSON.stringify(result));return result;
}
