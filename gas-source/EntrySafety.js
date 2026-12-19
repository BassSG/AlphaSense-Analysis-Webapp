// Pure checks shared by analysis, publication and pending lifecycle. No I/O.
const TAPRO_ENTRY_SAFETY_VERSION='ENTRY-SAFETY-20261117-v1';
function taproContinuationDirection_(ctx,side){
  const dir=side==='buy'?'Bullish':'Bearish',opp=side==='buy'?'Bearish':'Bullish';
  const h1=ctx?.structure?.h1,h4=ctx?.structure?.h4;
  if(!['buy','sell'].includes(side)||!h1||!h4)return {ok:false,reason:'CONTINUATION_STRUCTURE_UNAVAILABLE'};
  // Directional BOS can supersede a lagging trend label; contrary BOS/CHoCH cannot.
  if(!(h1.trend===dir||h1.bos===dir)||h1.bos===opp||h1.choch===opp)
    return {ok:false,reason:'CONTINUATION_H1_CONFLICT'};
  if([h4.trend,h4.bos,h4.choch].includes(opp))return {ok:false,reason:'CONTINUATION_H4_CONFLICT'};
  return {ok:true,reason:'CONTINUATION_STRUCTURE_ALIGNED'};
}
function taproEntryZoneBroken_(zone,side,closedM15){
  if(!zone||!['buy','sell'].includes(side)||!Number.isFinite(zone.anchor)||
     !Number.isInteger(zone.index)||zone.index<0)return false;
  // Formation evidence, not outcome/SL history or cooldown. A new formation
  // gets a new origin. Old confirmed breaks remain visible until origin ages out.
  return (closedM15||[]).slice(0,zone.index).some(b=>Number.isFinite(Number(b.c))&&
    (side==='buy'?Number(b.c)<zone.anchor:Number(b.c)>zone.anchor));
}
function taproPendingPressure_(side,entry,atr,quote,inputBars,now,allowPair=true){
  const unavailable=reason=>({available:false,blocked:false,reason,version:TAPRO_ENTRY_SAFETY_VERSION});
  if(!['buy','sell'].includes(side)||![entry,atr,quote,now].every(n=>Number.isFinite(n)&&n>0))return unavailable('PRESSURE_INPUT_INVALID');
  const end=Math.floor(now/60)*60,m5End=Math.floor(end/300)*300,start=m5End-600;
  const bars=(inputBars||[]).filter(b=>b.t>=start&&b.t<end).slice().sort((a,b)=>a.t-b.t);
  const expected=(end-start)/60;
  if(bars.length!==expected||bars.some((b,i)=>b.t!==start+i*60||
    !['o','h','l','c','s'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k]))||
    b.s<0||b.l<=0||b.h<Math.max(b.o,b.c,b.l)||b.l>Math.min(b.o,b.c,b.h)))return unavailable('PRESSURE_CLOSED_BARS_UNAVAILABLE');
  const group=arr=>({o:arr[0].o,c:arr[arr.length-1].c,h:Math.max(...arr.map(b=>b.h)),l:Math.min(...arr.map(b=>b.l))});
  const a=group(bars.slice(0,5)),b=group(bars.slice(5,10)),last=bars[bars.length-1];
  const sign=side==='buy'?1:-1,distance=sign*(quote-entry)/atr;
  const adverseMove=-sign*(b.c-a.o)/atr,both=sign*(a.c-a.o)<0&&sign*(b.c-b.o)<0;
  const cfg=TAPRO_ENTRY_SAFETY_INPUTS,near=distance>0&&distance<=TAPRO_BALANCED_INPUTS.nearEntryATR;
  const location=c=>c.h>c.l?(side==='sell'?(c.c-c.l):(c.h-c.c))/(c.h-c.l):0;
  const breaks=(c,ref)=>side==='sell'?c.c>ref.h+last.s*cfg.breakoutSpreadMult:c.c<ref.l-last.s*cfg.breakoutSpreadMult;
  const priorEnd=Math.floor(last.t/300)*300,prior=group(bars.filter(x=>x.t>=priorEnd-300&&x.t<priorEnd));
  const m1Body=-sign*(last.c-last.o)/atr,m5Body=-sign*(b.c-b.o)/atr;
  // A split impulse can breach the previous M5 in two closed M1 bars.
  // Require both bodies to move towards the limit, not just a price gap.
  const prev=bars[bars.length-2],prevBody=-sign*(prev.c-prev.o)/atr;
  const paired=allowPair&&m1Body>0&&prevBody>0&&m1Body+prevBody>=cfg.m1ImpulseATR&&
    -sign*(last.c-prev.o)/atr>=cfg.m1ImpulseATR&&-sign*(last.c-prev.c)>0;
  const m1=(m1Body>=cfg.m1ImpulseATR||paired)&&location(last)>=cfg.closeLocation&&breaks(last,prior);
  const m5=m5Body>=cfg.m5ImpulseATR&&location(b)>=cfg.closeLocation&&breaks(b,a);
  const legacy=both&&adverseMove>=TAPRO_BALANCED_INPUTS.adverseMoveATR;
  const trigger=m1?'M1_BREAK_IMPULSE':m5?'M5_BREAK_IMPULSE':legacy?'TWO_M5_ADVERSE':null;
  return {version:TAPRO_ENTRY_SAFETY_VERSION,available:true,blocked:near&&!!trigger,reason:near&&trigger?'PENDING_ADVERSE_APPROACH':'PRESSURE_CHECKED',
    asOf:end,m5AsOf:m5End,side,distanceATR:distance,adverseMoveATR:adverseMove,consecutiveAdverse:both,
    m1BodyATR:m1Body,splitImpulse:m1&&m1Body<cfg.m1ImpulseATR,m5BodyATR:m5Body,trigger,priceBasis:'BID_BARS_AND_EXECUTABLE_ENTRY_QUOTE',
    notice:'Closed-bar risk check, not a reversal forecast or proof of broker cancellation.'};
}
