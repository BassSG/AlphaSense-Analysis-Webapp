// Paired chart comparison. Live selection requires stricter evidence and a fresh geometry check.
function taproShadowPick_(plan, alternatives, history, minRR, live=false) {
  const risk = Math.abs(plan.entry - plan.sl);
  const reward = Math.abs(plan.tp1 - plan.entry);
  const baselineRR = reward / risk;
  const sample = history.filter(row => {
    const oldRR = Number(row[11]);
    return row[1] === plan.username && row[2] === plan.symbol && row[3] === plan.side &&
      Date.parse(row[6]) < plan.asOf && oldRR >= baselineRR * 0.7 && oldRR <= baselineRR * 1.3 &&
      ['TP1', 'SL'].includes(row[10]) && Math.abs(row[9] - row[7]) > 0;
  });
  const result = {version:2, price:plan.tp1, sample:0, excluded:0, reason:'NO_NEARER_STRUCTURAL_TP', deltaR:0};
  const sign = plan.side === 'buy' ? 1 : -1;
  for (const alternative of alternatives) {
    const price = (sign === 1 ? Math.floor(alternative.price*100+1e-8) : Math.ceil(alternative.price*100-1e-8))/100;
    const distance = sign * (price - plan.entry);
    if (!(distance >= minRR*risk && distance < reward-0.005)) continue;
    const fraction = distance/reward;
    let gain = 0, resolved = 0, recovered = 0;
    for (const row of sample) {
      const oldRR = Number(row[11]);
      const equivalentDistance = Math.abs(row[9]-row[7])*fraction;
      if (row[10] === 'TP1') gain -= oldRR*(1-fraction);
      else if (row[14] === 'APPROXIMATE_COMPLETE_MINUTES_ONLY' &&
          Number.isFinite(row[12]) && row[12] >= equivalentDistance) { gain += 1+oldRR*fraction; recovered++; }
      else if (!(Number.isFinite(row[25]) && row[25] < equivalentDistance)) continue;
      resolved++;
    }
    const excluded = sample.length-resolved;
    if (result.reason === 'NO_NEARER_STRUCTURAL_TP' ||
        (result.price === plan.tp1 && resolved > result.sample)) {
      Object.assign(result,{sample:resolved,excluded,reason:resolved<8?'INSUFFICIENT_HISTORY':'BASELINE'});
    }
    if (resolved >= 8 && (!live || (recovered>=2 && resolved>=.75*sample.length)) && gain/resolved > result.deltaR) {
      Object.assign(result,{price,reason:'HISTORICAL_GAIN',deltaR:gain/resolved,sample:resolved,excluded,recovered});
    }
  }
  return result;
}

function taproShadowPlan_(symbol, username, review, evidence, entryData, context) {
  const tp = review.tp.price;
  try {
    const side = review.sl.price < review.entry.price ? 'buy' : 'sell';
    const alternatives = taproQualityTargets_(evidence || {}, review.entry.price, side, entryData, context);
    const p={symbol,username,side,entry:review.entry.price,sl:review.sl.price,asOf:Date.now(),
      atr:review.tp.rewardATR>0?review.tp.rewardDistance/review.tp.rewardATR:0,buffer:evidence?.targetBuffer};
    if(!review.targetChoice?.evidence)alternatives.push(...taproTargetOptions_({price:tp,anchor:evidence?.opposing,kind:'shadow'},p,entryData));
    const rows=taproMatchedHistory_(taproTargetHistory_(),p);
    return taproShadowPick_({symbol, username, side, entry:review.entry.price, sl:review.sl.price,
      tp1:tp, asOf:Date.now()}, alternatives, rows, taproAnalysisRules_(symbol).minTp1Rr);
  } catch (error) {
    Logger.log('TP_SHADOW_HISTORY_UNAVAILABLE');
    return {version:1, price:tp, sample:0, reason:'UNAVAILABLE'};
  }
}

const TAPRO_SHADOW_COLUMNS = ['Trial TP','Trial decision','Comparable trades','Baseline R (chart)',
  'Trial R (chart)','Trial minus baseline R (gross)','Trial outcome','Excluded ambiguous trades','Upper bound MFE (chart)'];

function taproShadowColumns_(plan, outcome, quality, boundaries) {
  const trial = plan.tpShadow;
  const extremes = boundaries.map(b=>plan.side==='buy' ? b.h-plan.entry :
    (Number.isFinite(b.s) ? plan.entry-b.l-b.s : NaN));
  const upper = quality.ok && extremes.length===2 && extremes.every(Number.isFinite)
    ? Math.max(quality.mfe,...extremes) : '';
  if (!trial) return [...Array(TAPRO_SHADOW_COLUMNS.length-1).fill(''),upper];
  const risk = Math.abs(plan.entry - plan.sl);
  const baseline = outcome === 'TP1' ? Math.abs(plan.tp1-plan.entry)/risk : outcome === 'SL' ? -1 : null;
  const target = Math.abs(trial.price-plan.entry);
  let r = null;
  if (baseline !== null) {
    if (trial.price === plan.tp1) r = baseline;
    else if (outcome === 'TP1' || (quality.ok && quality.mfe >= target)) r = target/risk;
    else if (quality.ok && boundaries.length === 2 && boundaries.every(b =>
      plan.side === 'buy' ? b.h < trial.price : Number.isFinite(b.s) && b.l+b.s > trial.price)) r = -1;
  }
  return [trial.price,trial.reason,trial.sample,baseline ?? '',r ?? '',
    r === null ? '' : r-baseline,r === null ? 'UNRESOLVED' : r > 0 ? 'TP' : 'SL',trial.excluded ?? '',upper];
}


// One bounded read per invocation. Only numeric comparisons leave this module.
let taproTargetRowsCache_=null;
function taproTargetHistory_(){
  if(taproTargetRowsCache_!==null)return taproTargetRowsCache_;
  taproTargetRowsCache_=[];
  try{
    const sheet=getSheet().getParent().getSheetByName('TradeDiagnostics');
    const n=sheet?sheet.getLastRow()-1:0;
    if(n>0)taproTargetRowsCache_=sheet.getRange(Math.max(2,n-298),1,Math.min(n,300),Math.min(26,sheet.getMaxColumns())).getValues();
  }catch(_){Logger.log('TARGET_HISTORY_UNAVAILABLE_BASELINE_ONLY');}
  return taproTargetRowsCache_;
}
function taproMatchedHistory_(rows,p) {
  const d=p.side==='buy'?1:-1, unique=new Map();
  for(const r of rows){
    if(!r[0]||r[1]!==p.username||r[2]!==p.symbol||r[3]!==p.side||!['TP1','SL'].includes(r[10]))continue;
    const ts=r[6] instanceof Date?r[6].getTime():Date.parse(r[6]);
    const risk=d*(r[7]-r[8]),reward=d*(r[9]-r[7]);
    if(!(ts<p.asOf&&risk>0&&reward>0&&Number.isFinite(r[11])&&Math.abs(reward/risk-r[11])<.01))continue;
    // Exclude ambiguous duplicate IDs rather than multiplying a trade's weight.
    unique.set(r[0],unique.has(r[0])?null:r);
  }
  return Array.from(unique.values()).filter(Boolean);
}
function taproPromptCandidate_(c){
  if(!c.planQuality)return c;
  const {explanation,...quality}=c.planQuality;
  const {evidence,...target}=c.target||{};
  return {...c,planQuality:quality,target};
}
// Keep the actual swing as the reference. Use only continuous closed M5 bars.
// Two separated rejections form a minor obstacle. Weak momentum permits a
// bounded wick allowance, never a fixed RR price or a stop adjustment.
function taproTargetOptions_(target,p,frames){
  const d=p.side==='buy'?1:-1,cap=d*(target.price-p.entry),atr=p.atr;
  const c=(frames.find(x=>x.timeframe==='5m')?.candles||[]).slice(0,12);
  const end=Math.floor(p.asOf/300000)*300;
  if(!(atr>0&&p.buffer>0&&cap>0)||c.length<12||c.some((b,i)=>
    b.t!==end-300*(i+1)||![b.o,b.c,b.l,b.h].every(Number.isFinite)||b.l<=0||
    b.l>Math.min(b.o,b.c)||b.h<Math.max(b.o,b.c)))return [];
  const ext=b=>d*((d>0?b.h:b.l)-p.entry),signed=v=>d*(v-p.entry);
  const weak=d*(c[0].c-c[2].o)<0&&d*(c[0].c-c[0].o)<0;
  const wicks=c.map(b=>ext(b)-Math.max(signed(b.o),signed(b.c))).sort((a,b)=>a-b);
  const cushion=weak?Math.min(atr*.10,(wicks[5]+wicks[6])*.25):0;
  const peaks=[];
  for(let i=1;i<c.length-1;i++){
    const at=ext(c[i]);
    if(at<=0||at<=ext(c[i-1])||at<=ext(c[i+1])||c.slice(0,i).some(b=>signed(b.c)>at))continue;
    peaks.push({index:i,at});
  }
  const choices=[];
  for(const a of peaks){
    if(!peaks.some(b=>b.index-a.index>=3&&Math.abs(b.at-a.at)<=.10*atr))continue;
    if(a.at-p.buffer>=cap||a.at-p.buffer-cushion<=0)continue;
    choices.push({price:p.entry+d*(a.at-p.buffer-cushion),kind:'m5-repeat-rejection',
      anchor:{price:p.entry+d*a.at,tf:'5m',kind:d>0?'high':'low',index:a.index},cushion});
  }
  if(cushion>=.01)choices.push({...target,price:target.price-d*cushion,cushion});
  return choices;
}
function taproTargetChoice_(target,p,frames,rows){
  const risk=Math.abs(p.entry-p.sl),rr=Math.abs(target.price-p.entry)/risk;
  if(!p.username||!(rr>=p.minRR&&rr<=p.maxRR)||!rows.length)return target;
  const options=taproTargetOptions_(target,p,frames);
  if(!options.length)return target;
  const decision=taproShadowPick_({...p,tp1:target.price},options,taproMatchedHistory_(rows,p),p.minRR,true);
  if(decision.reason!=='HISTORICAL_GAIN')return target;
  const alt=options.find(v=>(p.side==='buy'?Math.floor(v.price*100+1e-8):Math.ceil(v.price*100-1e-8))/100===decision.price);
  if(!alt)return target;
  return {price:decision.price,kind:alt.kind,anchor:alt.anchor,evidence:{
    original:target.price,comparable:decision.sample,recovered:decision.recovered,
    excluded:decision.excluded,extraBuffer:alt.cushion,meanGrossChangeR:decision.deltaR}};
}