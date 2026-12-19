// New publication only; same closed-bar checks as pending monitoring.
function taproAdversePublication_(side,entry,atr,spot,bars,now){
  const p=taproPendingPressure_(side,entry,atr,spot,bars,now);
  if(!p.available)return {ok:false,reason:'PUBLISH_M5_EVIDENCE_UNAVAILABLE',pressure:p};
  return {...p,ok:!p.blocked,reason:p.blocked?'PUBLISH_ADVERSE_APPROACH':'PUBLISH_APPROACH_CHECKED'};
}
function taproPublicationPreflight_(alerts,symbol,atr){
  if(!taproMt5Enabled_(symbol))return {ok:true,reason:'OTHER_PROVIDER'};
  try{
    // Bypass the analysis run cache: the AI may have taken a minute or longer.
    delete TAPRO_MT5_RUN.responses['bars|1m|3000'];taproMt5InvalidateQuote_();
    const q=taproMt5Quote_(),data=taproMt5ForexData_(symbol,'1m'),e=alerts.find(a=>a.alertType==='Entry');
    if(!e||!data)return {ok:false,reason:'PUBLISH_LIVE_DATA_UNAVAILABLE'};
    const side=/buy/i.test(e.type)?'buy':'sell';
    return taproAdversePublication_(side,Number(e.price),atr,side==='buy'?q.ask:q.bid,data.candles,Date.now()/1000);
  }catch(_){return {ok:false,reason:'PUBLISH_LIVE_DATA_UNAVAILABLE'};}
}
