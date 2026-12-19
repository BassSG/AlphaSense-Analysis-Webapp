// UTC-only MT5 adapter. No AI, broker commands, or fabricated price history.
const TAPRO_MT5_VERSION = 'MT5-UTC-20261006-v1';
const TAPRO_MT5_DEFAULT_ENABLED = true; // UTC + GAS-origin preflight passed before activation.
const TAPRO_MT5_DEFAULT_URL = 'https://anything-mrna-work-voted.trycloudflare.com';
const TAPRO_MT5_RUN = { responses:{}, quote:null, metadata:null };

function taproMt5ResetRun_() {
  TAPRO_MT5_RUN.responses={};TAPRO_MT5_RUN.quote=null;TAPRO_MT5_RUN.metadata=null;
}

function taproMt5InvalidateQuote_() {
  TAPRO_MT5_RUN.quote=null;
}

function taproMt5Enabled_(symbol) {
  const value=PropertiesService.getScriptProperties().getProperty('MARKET_DATA_PROVIDER');
  return String(symbol||'').toUpperCase().replace(/\//g,'')==='XAUUSD' &&
    (value ? String(value).toUpperCase()==='MT5' : TAPRO_MT5_DEFAULT_ENABLED);
}

function taproMt5Config_() {
  const p=PropertiesService.getScriptProperties(),base=String(p.getProperty('MT5_API_BASE_URL')||TAPRO_MT5_DEFAULT_URL).replace(/\/+$/,'');
  // Never send credentials or trading data over plain HTTP; no key fallback.
  if(!/^https:\/\/[A-Za-z0-9.-]+(?::443)?$/.test(base))throw Error('MT5_HTTPS_URL_REQUIRED');
  return {base,key:String(p.getProperty('MT5_API_KEY')||'')};
}

function taproMt5Json_(path,cacheKey) {
  if(cacheKey && Object.prototype.hasOwnProperty.call(TAPRO_MT5_RUN.responses,cacheKey))return TAPRO_MT5_RUN.responses[cacheKey];
  const cfg=taproMt5Config_(),headers={Accept:'application/json'};
  // Request the API response, not ngrok's free-plan browser notice.
  if(/^https:\/\/[^/]+\.ngrok-free\.(?:dev|app)(?::443)?$/i.test(cfg.base))headers['ngrok-skip-browser-warning']='1';
  if(cfg.key)headers['X-API-Key']=cfg.key;
  let result;
  try {
    const r=UrlFetchApp.fetch(cfg.base+path,{method:'get',headers,muteHttpExceptions:true,followRedirects:false});
    if(r.getResponseCode()!==200)throw Error('MT5_HTTP_'+r.getResponseCode());
    result=JSON.parse(r.getContentText());
  } catch(e) {
    // Provider exception/body/URL can contain credentials. Emit only safe codes.
    const code=/^MT5_HTTP_\d+$/.test(String(e.message||''))?e.message:'MT5_FETCH_OR_JSON_FAILED';
    throw Error(code);
  }
  if(cacheKey)TAPRO_MT5_RUN.responses[cacheKey]=result;
  return result;
}

function taproMt5Utc_(value) {
  const s=String(value||'');
  if(!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:Z)?$/.test(s))return NaN;
  const t=Date.parse(s.replace(' ','T').replace(/Z$/,'')+'Z')/1000;
  return Number.isFinite(t)&&new Date(t*1000).toISOString().slice(0,19)===s.replace(' ','T').replace(/Z$/,'')?t:NaN;
}

function taproMt5Metadata_() {
  if(TAPRO_MT5_RUN.metadata)return TAPRO_MT5_RUN.metadata;
  const m=taproMt5Json_('/api/metadata','metadata');
  if(m.symbol!=='XAUUSD'||m.source_id!=='Eightcap-MT5-Live'||m.timezone_verified!==true||
     m.session_verified!==true||!Number.isFinite(Number(m.point))||Number(m.point)!==0.01||Number(m.digits)!==2||!/^Bid\b/.test(String(m.price_basis||'')))
    throw Error('MT5_METADATA_UNVERIFIED');
  // The supported schedule is empirical, not a license to skip arbitrary holidays.
  const sessions=m.trading_sessions||[];
  if(!sessions.some(s=>s.day==='Friday'&&s.broker_time==='01:00 - 23:58')||
     !sessions.some(s=>s.day==='Tuesday - Thursday'&&s.broker_time==='01:00 - 23:59')||
     !/US Daylight Saving Time/.test(String(m.dst_rules||'')))throw Error('MT5_SESSION_POLICY_CHANGED');
  TAPRO_MT5_RUN.metadata=m;return m;
}

function taproMt5Bars_(input,point,tfSeconds,nowTs,allowAscending=false) {
  if(!Array.isArray(input)||!input.length)throw Error('MT5_EMPTY_BARS');
  if(!Number.isFinite(point)||point<=0)throw Error('MT5_POINT_INVALID');
  const out=[],seen={};let last=null;
  for(const b of input) {
    const t=Number(b.time),s=Number(b.spread)*point;
    if(!Number.isSafeInteger(t)||t<=0||t%60!==0||b.timestamp!==t||taproMt5Utc_(b.date)!==t||taproMt5Utc_(b.datetime_utc)!==t||
       taproMt5Utc_(b.datetime_th)-25200!==t||!['open','high','low','close'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)||
       b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||
       !Number.isSafeInteger(b.spread)||b.spread<0||!Number.isFinite(s)||s<0||t+tfSeconds>nowTs)
      throw Error('MT5_INVALID_OR_FORMING_BAR');
    if(seen[t])throw Error('MT5_DUPLICATE_BAR');seen[t]=true;
    if(last!==null && (allowAscending ? t<last : t>last))throw Error('MT5_BAR_ORDER_INVALID');
    last=t;out.push({t,o:b.open,h:b.high,l:b.low,c:b.close,s,v:Number(b.volume)||0,tm:b.date});
  }
  return out;
}

function taproMt5Quote_() {
  const now=Date.now()/1000;
  if(TAPRO_MT5_RUN.quote && now-TAPRO_MT5_RUN.quote.fetchedAt<15 && now-TAPRO_MT5_RUN.quote.timestamp<=120)return TAPRO_MT5_RUN.quote;
  const q=taproMt5Json_('/api/quote'),t=Number(q.timestamp),bid=Number(q.bid),ask=Number(q.ask),sp=Number(q.spread_price),point=Number(q.point);
  if(q.symbol!=='XAUUSD'||q.source_id!=='Eightcap-MT5-Live'||q.quote_usable!==true||q.connection_status!=='connected'||
     q.feed_status!=='fresh'||q.market_status!=='open'||!Number.isSafeInteger(t)||taproMt5Utc_(q.date)!==t||taproMt5Utc_(q.datetime_utc)!==t||
     now-t < -2 || now-t>120 || ![bid,ask,point,sp].every(Number.isFinite)||!(bid>0&&ask>=bid&&point===0.01)||sp<0||
     !Number.isSafeInteger(q.spread_points)||q.spread_points<0||q.price_basis!=='Bid'||
     taproMt5Utc_(q.datetime_th)-25200!==t||Math.abs(ask-bid-sp)>1e-6||Math.abs(sp-q.spread_points*point)>1e-6||
     !Number.isSafeInteger(q.timestamp_msc)||Math.floor(q.timestamp_msc/1000)!==t)
    throw Error('MT5_QUOTE_NOT_FRESH_OR_VALID');
  TAPRO_MT5_RUN.quote={...q,fetchedAt:now};return TAPRO_MT5_RUN.quote;
}

function taproMt5ForexData_(symbol,timeframe) {
  try {
    const key=String(timeframe).toLowerCase(),tf=['1w','month'].includes(key)?'1d':key;
    if(!['1m','5m','15m','1h','4h','1d'].includes(tf))throw Error('MT5_TIMEFRAME_UNSUPPORTED');
    const m=taproMt5Metadata_(),limit=tf==='1m'?3000:getFmpLimitForTimeframe(key),
      raw=taproMt5Json_('/api/bars/'+tf+'?limit='+limit+'&order=desc','bars|'+tf+'|'+limit);
    let candles=taproMt5Bars_(raw,Number(m.point),getTimeframeSeconds(tf),Date.now()/1000);
    if(tf!==key)candles=aggregateCandles(candles,key);
    const latest=candles[0];
    return {timeframe:key,open:latest.o,high:latest.h,low:latest.l,close:latest.c,timestamp:latest.t,candles,
      source:'MT5',sourceId:m.source_id,priceBasis:'Bid',point:Number(m.point),utcValidated:true};
  } catch(e) {Logger.log('MARKET_DATA_WAIT '+String(e.message));return null;}
}

function taproMt5PlanMeta_(symbol) {
  if(!taproMt5Enabled_(symbol))return {};
  const m=taproMt5Metadata_();
  return {marketDataSource:'MT5',sourceId:m.source_id,priceBasis:'Bid',point:Number(m.point),sessionPolicy:TAPRO_MT5_VERSION};
}

function taproLifecyclePriceData_(symbol,plan) {
  return taproMt5IsPlan_(plan)?taproMt5ForexData_(symbol,'1m'):taproFmpForexData_(symbol,'1m');
}

function taproMt5DashboardPrices_() {
  const out={},others=PRICE_SYMBOLS.filter(s=>String(s).replace(/\//g,'').toUpperCase()!=='XAUUSD');
  const price=getCurrentPrice('XAU/USD');if(price!==null)out.XAUUSD=price;
  // Preserve the existing BTC display. No XAU data is requested from FMP.
  if(others.length)try {
    const r=UrlFetchApp.fetch('https://financialmodelingprep.com/api/v3/quote/'+others.join(',')+'?apikey='+FMP_CANDLE,{muteHttpExceptions:true});
    if(r.getResponseCode()!==200)throw Error('DISPLAY_QUOTES_UNAVAILABLE');
    const list=JSON.parse(r.getContentText());if(!Array.isArray(list))throw Error('DISPLAY_QUOTES_UNAVAILABLE');
    list.forEach(b=>{if(others.includes(b.symbol)&&Number(b.price)>0)out[b.symbol]=Number(b.price);});
  }catch(error){Logger.log('NON_XAU_DISPLAY_QUOTE_UNAVAILABLE');}
  return out;
}

function taproMt5IsPlan_(plan) { return plan?.marketDataSource==='MT5'; }

function taproMt5ClosedUntil_(symbol,startTs,limitTs) {
  if(String(symbol||'').toUpperCase().replace(/\//g,'')!=='XAUUSD'||!(limitTs>startTs))return startTs;
  const parts=Utilities.formatDate(new Date(startTs*1000),'America/New_York','u HH mm yyyy-MM-dd').split(' ');
  const day=Number(parts[0]),hour=Number(parts[1]),minute=Number(parts[2]);let date=parts[3],days=0;
  if(day===5&&(hour>16||hour===16&&minute>=58))days=2;
  else if(day===6)days=1;
  else if(day===7&&hour<18)days=0;
  else if(day>=1&&day<=4&&(hour===16&&minute>=59||hour===17))days=0;
  else return startTs;
  while(days-- >0)date=taproHistoryNextDay_(date);
  // This date is explicitly an NY schedule label, NOT the API UTC date.
  const reopen=parseFmpDateToTsSec(date+' 18:00:00');
  return Number.isFinite(reopen)&&reopen>startTs?Math.min(reopen,limitTs):startTs;
}

function taproMt5History_(symbol,fromTs,toTs,cache) {
  const key='MT5|'+symbol+'|'+fromTs+'|'+toTs;
  if(cache[key])return cache[key];
  const m=taproMt5Metadata_(),bars=[],requests=[];let cursor=null,hasMore=false;
  // Bound external work; a progressing cursor resumes on the next scheduler run.
  for(let page=0;page<2;page++) {
    const path='/api/history/1m?from_ts='+fromTs+'&to_ts='+toTs+'&limit=2000&order=asc'+(cursor===null?'':'&cursor='+cursor);
    let d;
    try {d=taproMt5Json_(path);}catch(e){requests.push({code:e.message});break;}
    if(d.symbol!==symbol.replace(/\//g,'')||d.timeframe!=='1m'||d.order!=='asc'||d.from_ts!==fromTs||d.to_ts!==toTs||!Array.isArray(d.bars)) {
      requests.push({code:'MT5_HISTORY_CONTRACT_INVALID'});break;
    }
    if((d.session_conflicts||[]).length) {requests.push({code:'MT5_SESSION_DATA_CONFLICT'});break;}
    const part=d.bars.length?taproMt5Bars_(d.bars,Number(m.point),60,Date.now()/1000,true):[];
    if(part.some(b=>b.t<fromTs||b.t>=toTs||cursor!==null&&b.t<=cursor))throw Error('MT5_HISTORY_RANGE_INVALID');
    if(bars.length&&part.length&&part[0].t<=bars[bars.length-1].t)throw Error('MT5_HISTORY_DUPLICATE_PAGE');
    bars.push(...part);requests.push({code:d.range_complete===false?'MT5_HISTORY_RANGE_INCOMPLETE':'MT5_HISTORY_OK',count:part.length,
      reportedCoverage:d.coverage_status,scope:d.coverage_scope});
    hasMore=d.has_more===true;
    if(!hasMore)break;
    if(!part.length||d.next_cursor!==part[part.length-1].t||d.next_cursor===cursor)throw Error('MT5_HISTORY_CURSOR_INVALID');
    cursor=d.next_cursor;
  }
  // NEVER authorize a skip from coverage_status/missing_intervals: v2.1 misses
  // leading/trailing/empty/page-boundary gaps. The reducer checks every minute.
  const result={candles:bars,code:bars.length?'MT5_HISTORY_OK':requests[0]?.code||'MT5_HISTORY_EMPTY',requests,hasMore};
  cache[key]=result;return result;
}

function taproMt5Replay_(plan,previous,latestBars,nowTs,closeSession,cache) {
  let result=taproLifecycleReduce_(plan,previous,latestBars,nowTs,closeSession);
  if(result.state.phase==='CLOSED'||result.state.phase==='REVIEW'&&!taproLifecycleReviewRecoverable_({...result.state,plan})||!result.state.dataIssue)return result;
  const prior=previous.recovery;
  if(prior?.version===TAPRO_MT5_VERSION&&prior.cursorTs===result.state.cursorTs&&prior.fromTs===result.state.cursorTs&&
     nowTs-prior.atTs>=0&&nowTs-prior.atTs<900)return result;
  const from=!result.state.boundaryChecked?Math.floor(previous.publishedTs/60)*60:result.state.cursorTs;
  const to=Math.floor(nowTs/60)*60;
  if(to<=from)return result;
  try {
    const history=taproMt5History_(plan.symbol,from,to,cache);
    result=taproLifecycleReduce_(plan,previous,[...history.candles,...latestBars],nowTs,closeSession);
    if(result.state.dataIssue==='PRICE_HISTORY_GAP'&&result.state.phase==='OPEN'&&typeof taproGapReplay_==='function'){
      const m5=taproMt5ForexData_(plan.symbol,'5m');
      if(m5?.source==='MT5'&&m5.sourceId===plan.sourceId&&m5.utcValidated===true)
        result=taproGapReplay_(plan,result,[...history.candles,...latestBars],m5.candles,nowTs,closeSession);
    }
    result.state.recovery={version:TAPRO_MT5_VERSION,atTs:nowTs,fromTs:previous.cursorTs,cursorTs:result.state.cursorTs,
      code:history.code,requests:history.requests,hasMore:history.hasMore};
    Logger.log('MT5_HISTORY_RECOVERY '+JSON.stringify({fromTs:from,cursorAfter:result.state.cursorTs,phase:result.state.phase,
      reason:result.state.reason,dataIssue:result.state.dataIssue,pages:history.requests.length}));
  }catch(e){
    Logger.log('MT5_HISTORY_WAIT '+e.message);result.state.dataIssue='MT5_HISTORY_UNAVAILABLE';
    result.state.recovery={version:TAPRO_MT5_VERSION,atTs:nowTs,fromTs:previous.cursorTs,cursorTs:result.state.cursorTs,
      code:'MT5_HISTORY_UNAVAILABLE',requests:[],hasMore:false};
  }
  return result;
}

function diagnoseMt5MarketData() {
  taproPaperRequireOperator_();return taproMt5Diagnostic_();
}

function taproMt5Diagnostic_() {
  // Fixed-scope read-only preflight; no Sheets, properties writes, AI or trades.
  const m=taproMt5Metadata_(),q=taproMt5Quote_(),result={version:TAPRO_MT5_VERSION,source:m.source_id,apiBase:taproMt5Config_().base,
    enabled:taproMt5Enabled_('XAU/USD'),utc:true,quoteAgeSeconds:Math.round(Date.now()/1000-q.timestamp),timeframes:[]};
  for(const tf of ['1m','5m','15m','1h','4h','1d']) {
    const raw=taproMt5Json_('/api/bars/'+tf+'?limit=10&order=desc'),bs=taproMt5Bars_(raw,Number(m.point),getTimeframeSeconds(tf),Date.now()/1000);
    result.timeframes.push({tf,count:bs.length,newestUtc:new Date(bs[0].t*1000).toISOString()});
  }
  const hist=taproMt5History_('XAU/USD',1791230400,1791241200,{});
  result.historicalBars=hist.candles.length;result.historyCode=hist.code;
  result.passed=result.timeframes.length===6&&hist.candles.length===119&&hist.code==='MT5_HISTORY_OK';
  if(result.enabled) {
    const routed=getForexData('XAU/USD','1m'),price=getCurrentPrice('XAU/USD');
    const pack=getAnalysisTfPack('daytrade','XAU/USD'),tfs=Array.from(new Set([...pack.s,...pack.c,...pack.e]));
    const analysis=tfs.map(tf=>getAnalysisDataCached('XAU/USD',tf)),freshness=checkAnalysisFreshness(analysis,3,'XAU/USD');
    const htf=getPrimaryTrendBias('XAU/USD');
    result.routing={source:routed?.source,sourceId:routed?.sourceId,utcValidated:routed?.utcValidated,
      candleCount:routed?.candles?.length||0,priceBasis:'Bid',quoteMatches:price===q.bid,
      analysis:analysis.map((d,i)=>({tf:tfs[i],source:d?.source,count:d?.candles?.length||0})),
      freshnessOk:freshness.ok,htfReady:htf.dataReady};
    result.passed=result.passed&&routed?.source==='MT5'&&routed?.sourceId===m.source_id&&
      routed?.utcValidated===true&&routed?.candles?.length===3000&&price===q.bid&&
      analysis.every(d=>d?.source==='MT5'&&d?.utcValidated===true)&&freshness.ok&&htf.dataReady===true;
  }
  Logger.log('MT5_UTC_PREFLIGHT '+JSON.stringify(result));return result;
}
