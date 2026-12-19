// Chart observations. Completed historical rows can inform later targets, never the same trade.
const TAPRO_DIAG_VERSION='TRADE-DIAGNOSTICS-20261212-v2';
const TAPRO_DIAG_ACTIVATED_TS=1793774940; // 2026-11-04 06:49 UTC; new publications only.
const TAPRO_DIAG_PREFIX='C2P_DIAG_';
const TAPRO_DIAG_HEADERS=['Run ID','Username','Symbol','Side','Published UTC','Entry UTC (chart)','Exit UTC (chart)','Entry','SL','TP','Outcome (chart)','Planned RR','MFE (chart estimate)','MAE (chart estimate)','Data quality','Evidence','Version'];
function taproDiagExcursions_(side,entry,start,end,bars,symbol=null){
  if(!['buy','sell'].includes(side)||!(entry>0)||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return {ok:false,reason:'INVALID_INTERVAL'};
  const from=Math.floor(start/60)*60+60,to=Math.floor(end/60)*60;
  if(to<=from)return {ok:false,reason:'NO_COMPLETE_MINUTES'};
  const selected=(bars||[]).filter(b=>b.t>=from&&b.t<to).sort((a,b)=>a.t-b.t);
  let next=from;
  for(const b of selected){
    if(b.t!==next&&(!symbol||typeof taproMt5ClosedUntil_!=='function'||b.t<=next||
       taproMt5ClosedUntil_(symbol,next,to+86400)!==b.t))return {ok:false,reason:'MISSING_OR_DUPLICATE_BARS'};
    next=b.t+60;
  }
  if(!selected.length||next!==to)return {ok:false,reason:'MISSING_OR_DUPLICATE_BARS'};
  let mfe=0,mae=0;
  for(let i=0;i<selected.length;i++){
    const b=selected[i];if(!Number.isFinite(b.h)||!Number.isFinite(b.l)||b.l<=0||b.h<b.l||
      (side==='sell'&&(!Number.isFinite(b.s)||b.s<0)))return {ok:false,reason:'INVALID_BAR_OR_GAP'};
    mfe=Math.max(mfe,side==='buy'?b.h-entry:entry-(b.l+b.s));
    mae=Math.max(mae,side==='buy'?entry-b.l:b.h+b.s-entry);
  }
  return {ok:true,mfe,mae,minutes:selected.length,reason:'APPROXIMATE_COMPLETE_MINUTES_ONLY'};
}
function taproDiagEnqueue_(runId,username,symbol,plan,state){
  if(!state||state.phase!=='CLOSED'||state.entryKnown!==true||!Number.isFinite(state.entryTs)||!Number.isFinite(state.exitTs)||
     !plan||plan.marketDataSource!=='MT5'||!(plan.publishedTs>=TAPRO_DIAG_ACTIVATED_TS))return;
  if(!/^RUN-[A-Za-z0-9-]{1,60}$/.test(runId))return;
  const props=PropertiesService.getScriptProperties(),key=TAPRO_DIAG_PREFIX+taproCommandHash_(username+'|'+runId);
  if(props.getProperty(key))return;
  props.setProperty(key,JSON.stringify({runId,username,symbol,plan:{side:plan.side,entry:plan.entry,sl:plan.sl,tp1:plan.tp1,tpShadow:plan.tpShadow,publishedTs:plan.publishedTs},
    state:{entryTs:state.entryTs,exitTs:state.exitTs,exitType:state.exitType||'UNKNOWN',reason:state.reason||''}}));
}
function taproDiagFlush_(){
  const props=PropertiesService.getScriptProperties(),pending=Object.entries(props.getProperties()).filter(([k])=>k.startsWith(TAPRO_DIAG_PREFIX)).slice(0,3);
  if(!pending.length)return;
  const ss=getSheet().getParent(),sheet=ss.getSheetByName('TradeDiagnostics')||ss.insertSheet('TradeDiagnostics');
  if(sheet.getLastRow()===0)sheet.appendRow(TAPRO_DIAG_HEADERS);
  const headers=sheet.getRange(1,1,1,TAPRO_DIAG_HEADERS.length).getValues()[0];
  if(headers.some((x,i)=>x!==TAPRO_DIAG_HEADERS[i]))throw Error('TRADE_DIAGNOSTICS_HEADER_MISMATCH');
  const extraHeaders=[...TAPRO_SHADOW_COLUMNS,...TAPRO_GUARD_COLUMNS];
  const needed=TAPRO_DIAG_HEADERS.length+extraHeaders.length;
  if(sheet.getMaxColumns()<needed)sheet.insertColumnsAfter(sheet.getMaxColumns(),needed-sheet.getMaxColumns());
  const shadowHeader=sheet.getRange(1,TAPRO_DIAG_HEADERS.length+1,1,extraHeaders.length);
  const existing=shadowHeader.getValues()[0];
  if(existing.some((v,i)=>v!=='' && v!==extraHeaders[i]))throw Error('TP_SHADOW_HEADER_MISMATCH');
  if(existing.some(v=>v===''))shadowHeader.setValues([extraHeaders]);
  const known=sheet.getLastRow()>1?new Set(sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues().map(r=>String(r[0]))):new Set();
  for(const [key,raw] of pending){
    const d=JSON.parse(raw),p=d.plan,s=d.state;if(known.has(d.runId)){props.deleteProperty(key);continue;}
    let boundaries=[],bars=[];
    let quality={ok:false,reason:'HISTORY_NOT_AVAILABLE'};
    try{
      const from=Math.floor(s.entryTs/60)*60+60,to=Math.floor(s.exitTs/60)*60;
      if(to<=from)quality={ok:false,reason:'NO_COMPLETE_MINUTES'};
      else if(to-from>86400)quality={ok:false,reason:'INTERVAL_OVER_24H'};
      else {const h=taproMt5History_(d.symbol,from-60,to+60,{});
        if(h.hasMore||h.code!=='MT5_HISTORY_OK'){Logger.log('TRADE_DIAGNOSTICS_HISTORY_WAIT');continue;}
        bars=h.candles;
        boundaries=h.candles.filter(b=>b.t===from-60||b.t===to);
        quality=taproDiagExcursions_(p.side,p.entry,s.entryTs,s.exitTs,h.candles,d.symbol);}
    }catch(_){Logger.log('TRADE_DIAGNOSTICS_HISTORY_WAIT');continue;}
    const risk=Math.abs(p.entry-p.sl),rr=risk>0?Math.abs(p.tp1-p.entry)/risk:'';
    sheet.appendRow([d.runId,d.username,d.symbol,p.side,new Date(p.publishedTs*1000).toISOString(),new Date(s.entryTs*1000).toISOString(),
      new Date(s.exitTs*1000).toISOString(),p.entry,p.sl,p.tp1,s.exitType,rr,quality.ok?quality.mfe:'',quality.ok?quality.mae:'',
      quality.reason,'CHART_TOUCH_ONLY; NOT_BROKER_CONFIRMED; ENTRY_EXIT_MINUTES_EXCLUDED',TAPRO_DIAG_VERSION,...taproShadowColumns_(p,s.exitType,quality,boundaries),...taproGuardColumns_(p,s,bars,quality)]);
    known.add(d.runId);props.deleteProperty(key);
  }
}
function taproDiagFlushSafe_(){try{taproDiagFlush_();}catch(_){Logger.log('TRADE_DIAGNOSTICS_WAIT');}}


// Independent chart replay. This reads the same bars already fetched for MFE.
// It never publishes a broker fill or replaces a TP/SL in the strategy.
const TAPRO_GUARD_COLUMNS=['Guard model','M1 reached 80% UTC','M1 reached 90% UTC','Conditional lock UTC','Conditional R (chart gross)','Guard result (chart)'];
function taproGuardReplay_(p,s,bars){
  const d=p.side==='buy'?1:-1, risk=d*(p.entry-p.sl), reward=d*(p.tp1-p.entry);
  const out={watchAt:null,armed:false,armedAt:null,lockAt:null,r:null,result:'UNRESOLVED'};
  if(!(risk>0&&reward>0)||!['TP1','SL'].includes(s.exitType))return out;
  const start=Math.floor(s.entryTs/60)*60+60,end=Math.floor(s.exitTs/60)*60;
  let m5=null,open=null,disarmed=false,prev=0;
  for(const b of bars.filter(b=>b.t>=start&&b.t<=end).slice().sort((a,b)=>a.t-b.t)){
    if(![b.o,b.c,b.l,b.h].every(Number.isFinite)||b.l<=0||b.h<Math.max(b.c,b.o)||b.l>Math.min(b.c,b.o)||
      d<0&&(!Number.isFinite(b.s)||b.s<0))return out;
    if(prev&&prev+60!==b.t){m5=null;open=null;if(!out.lockAt){out.armed=false;disarmed=false;}}
    prev=b.t;
    const offset=d<0?b.s:0,at=v=>d*(v+offset-p.entry),lock=risk*.5;
    if(out.lockAt){
      const stop=at(d>0?b.l:b.h)<=lock,target=at(d>0?b.h:b.l)>=reward;
      if((stop&&target)||at(b.o)<=lock)return out;
      if(stop){out.r=.5;out.result='LOCK_HIT';return out;}
      if(target){out.r=reward/risk;out.result='TP';return out;}
    }
    if(b.t>=end)break;
    if(b.t%300===0)open=b.o;
    if(b.t%300===240&&open!==null)m5={o:open,c:b.c};
    const move=at(b.c),progress=move/reward;
    if(progress>=.80&&out.watchAt===null)out.watchAt=b.t+60;
    if(progress>=.90&&!out.armed){out.armed=true;out.armedAt=b.t+60;}
    if(out.armed&&move<=lock)disarmed=true;
    if(!out.armed||out.lockAt||disarmed||!m5||progress>=.80||d*(b.c-b.o)>=0)continue;
    if(d*(m5.c-m5.o)<0||d*(b.c-(m5.o+m5.c)/2)<0)out.lockAt=b.t+60;
  }
  if(prev!==end)return out;
  if(out.lockAt&&s.exitType==='SL')return out;
  out.r=s.exitType==='TP1'?reward/risk:-1;out.result=out.lockAt?'TP':'UNCHANGED';return out;
}
function taproGuardColumns_(p,s,bars,quality){
  const a=quality.ok?taproGuardReplay_(p,s,bars):null,iso=t=>t?new Date(t*1000).toISOString():'';
  return ['C2P-G14',iso(a?.watchAt),iso(a?.armedAt),iso(a?.lockAt),a?.r??'',a?.result||'DATA_UNAVAILABLE'];
}