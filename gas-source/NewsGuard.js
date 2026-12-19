// Central scheduled-news policy. No AI calls; never closes an open position.
const TAPRO_NEWS_VERSION='NEWS-GUARD-20261020-v1';
const TAPRO_NEWS_CACHE={calendar:null,atMs:0,signature:''};

function taproNewsPolicy_(){
  const p={enabled:NEWS_GUARD_ENABLED,beforeMinutes:NEWS_BEFORE_MINUTES,afterMinutes:NEWS_AFTER_MINUTES,
    minImpact:NEWS_MIN_IMPACT,cancelPending:NEWS_CANCEL_PENDING_ENABLED,
    apiBase:String(NEWS_API_BASE_URL||'').replace(/\/+$/,''),maxAgeMinutes:NEWS_MAX_DATA_AGE_MINUTES};
  if(typeof p.enabled!=='boolean'||typeof p.cancelPending!=='boolean'||
    ![p.beforeMinutes,p.afterMinutes].every(n=>Number.isInteger(n)&&n>=0&&n<=1440)||
    !['High','Medium','Low'].includes(p.minImpact)||!Number.isFinite(p.maxAgeMinutes)||p.maxAgeMinutes<=0||p.maxAgeMinutes>1440||
    !/^https:\/\/[^\s/?#@]+$/.test(p.apiBase))throw Error('NEWS_CONFIG_INVALID');
  return p;
}
function taproNewsUtc_(v){
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}Z?$/.test(v))throw Error('NEWS_UTC_INVALID');
  const normalized=v.replace(' ','T').replace(/Z?$/,'Z'),ms=Date.parse(normalized);
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,19)!==normalized.slice(0,19))throw Error('NEWS_UTC_INVALID');
  return ms/1000;
}
function taproNewsCurrencies_(symbol){
  const s=String(symbol||'').trim().toUpperCase().replace('/','');
  if(!/^[A-Z]{6}$/.test(s))throw Error('NEWS_SYMBOL_UNSUPPORTED');
  const known=['USD','EUR','GBP','JPY','AUD','NZD','CAD','CHF','CNY','HKD','SGD','ZAR','NOK','SEK'];
  const a=s.slice(0,3),b=s.slice(3),list=[a,b].filter(c=>!['XAU','XAG'].includes(c));
  if(!list.length||list.some(c=>!known.includes(c)))throw Error('NEWS_SYMBOL_UNSUPPORTED');
  return {symbol:s,currencies:Array.from(new Set(list))};
}
function taproNewsFetch_(url){
  const r=UrlFetchApp.fetch(url,{method:'get',headers:{Accept:'application/json'},muteHttpExceptions:true,
    followRedirects:false,validateHttpsCertificates:true});
  if(r.getResponseCode()!==200)throw Error('NEWS_HTTP_UNAVAILABLE');
  const raw=r.getContentText();if(typeof raw!=='string'||raw.length>600000)throw Error('NEWS_RESPONSE_INVALID');
  let x;try{x=JSON.parse(raw);}catch(_){throw Error('NEWS_JSON_INVALID');}
  if(!x||typeof x!=='object'||Array.isArray(x))throw Error('NEWS_RESPONSE_INVALID');return x;
}
function taproNewsCalendar_(p,force){
  const now=Date.now()/1000,signature=[p.apiBase,p.maxAgeMinutes].join('|');
  if(!force&&TAPRO_NEWS_CACHE.calendar&&TAPRO_NEWS_CACHE.signature===signature&&Date.now()-TAPRO_NEWS_CACHE.atMs<30000)
    return TAPRO_NEWS_CACHE.calendar;
  const body=taproNewsFetch_(p.apiBase+'/api/news/calendar?min_impact=Low&upcoming_only=false&limit=500');
  if(body.status!=='success'||!Array.isArray(body.events)||!Number.isInteger(body.total_events)||
    body.total_events!==body.events.length||body.returned_events!==body.events.length)throw Error('NEWS_CALENDAR_INCOMPLETE');
  const seen=new Set(),events=body.events.map(e=>{
    if(!e||typeof e.id!=='string'||!e.id||e.id.length>300||seen.has(e.id)||typeof e.title!=='string'||
      !['High','Medium','Low','Holiday'].includes(e.impact)||!Number.isSafeInteger(e.timestamp_utc)||e.timestamp_utc<=0)
      throw Error('NEWS_EVENT_INVALID');
    seen.add(e.id);const currency=String(e.currency||e.country||'').toUpperCase();
    if(!/^[A-Z]{3}$/.test(currency))throw Error('NEWS_EVENT_CURRENCY_INVALID');
    // raw_date is optional display metadata: the provider also emits an
    // unqualified US-style string. Never parse that using the GAS local zone.
    const rawHasOffset=typeof e.raw_date==='string'&&/(Z|[+-]\d{2}:\d{2})$/.test(e.raw_date);
    if(taproNewsUtc_(e.date_utc)!==e.timestamp_utc||
      (rawHasOffset&&Date.parse(e.raw_date)/1000!==e.timestamp_utc)||
      taproNewsUtc_(e.date_th)-e.timestamp_utc!==7*3600)throw Error('NEWS_EVENT_TIME_MISMATCH');
    const updatedTs=taproNewsUtc_(e.updated_at_utc);
    if(updatedTs>now+120||now-updatedTs>p.maxAgeMinutes*60)throw Error('NEWS_CALENDAR_STALE');
    // A freshly re-stamped copy of a previous week's calendar is not current coverage.
    if(e.timestamp_utc<now-9*86400||e.timestamp_utc>now+9*86400)throw Error('NEWS_CALENDAR_RANGE_INVALID');
    return {id:e.id,title:e.title.replace(/[\x00-\x1f]/g,' ').slice(0,160),currency,impact:e.impact,
      timestamp:e.timestamp_utc,updatedTs};
  });
  // Current API has no snapshot freshness metadata. Per-event updated_at_utc is
  // a bounded compatibility fallback; an empty unqualified calendar fails closed.
  if(!events.length)throw Error('NEWS_EMPTY_CALENDAR_UNVERIFIED');
  const calendar={events,updatedTs:Math.min(...events.map(e=>e.updatedTs)),freshnessBasis:'PER_EVENT_UPDATED_AT_UTC'};
  TAPRO_NEWS_CACHE.calendar=calendar;TAPRO_NEWS_CACHE.atMs=Date.now();TAPRO_NEWS_CACHE.signature=signature;
  return calendar;
}
function taproNewsCheck_(symbol,force=false){
  try{
    const p=taproNewsPolicy_();
    if(!p.enabled)return {ok:true,canTrade:true,blocked:false,code:'NEWS_DISABLED',events:[],pendingDeadlineTs:null};
    const mapping=taproNewsCurrencies_(symbol),calendar=taproNewsCalendar_(p,force);
    const levels={Low:1,Medium:2,High:3,Holiday:0};
    const events=calendar.events.filter(e=>(mapping.currencies.includes(e.currency)||e.currency==='ALL')&&levels[e.impact]>=levels[p.minImpact])
      .sort((a,b)=>a.timestamp-b.timestamp);
    const query='?symbol='+encodeURIComponent(mapping.symbol)+'&min_impact='+encodeURIComponent(p.minImpact)+
      '&before_minutes='+p.beforeMinutes+'&after_minutes='+p.afterMinutes;
    const x=taproNewsFetch_(p.apiBase+'/api/news/check'+query),f=x.filter_rules;
    const serverTs=taproNewsUtc_(x.server_time_utc),now=Date.now()/1000;
    if(Math.abs(serverTs-now)>120||taproNewsUtc_(x.server_time_th)-serverTs!==7*3600)throw Error('NEWS_SERVER_CLOCK_INVALID');
    if(typeof x.can_trade!=='boolean'||typeof x.is_in_news_window!=='boolean'||x.can_trade===x.is_in_news_window||
      x.action!==(x.can_trade?'ALLOW_TRADE':'BLOCK_TRADE')||!Array.isArray(x.active_news)||
      x.active_news_count!==x.active_news.length||!f||f.symbol!==mapping.symbol||f.before_minutes!==p.beforeMinutes||
      f.after_minutes!==p.afterMinutes||f.min_impact!==p.minImpact||!Array.isArray(f.checked_currencies)||
      [...f.checked_currencies].sort().join('|')!==[...mapping.currencies].sort().join('|'))throw Error('NEWS_CHECK_CONTRACT_INVALID');
    const activeAt=t=>events.filter(e=>t>=e.timestamp-p.beforeMinutes*60&&t<=e.timestamp+p.afterMinutes*60);
    const expected=activeAt(serverTs),ids=x.active_news.map(e=>e?.id).sort().join('|');
    if((expected.length===0)!==x.can_trade||ids!==expected.map(e=>e.id).sort().join('|'))throw Error('NEWS_CHECK_CALENDAR_MISMATCH');
    const active=activeAt(now),blocked=active.length>0||!x.can_trade,next=events.find(e=>e.timestamp>now)||null;
    return {ok:true,canTrade:!blocked,blocked,code:blocked?'NEWS_WINDOW':'NEWS_CLEAR',
      beforeMinutes:p.beforeMinutes,afterMinutes:p.afterMinutes,minImpact:p.minImpact,
      event:active[0]||expected[0]||next,events,nextNews:next,
      pendingDeadlineTs:p.cancelPending&&next?next.timestamp-p.beforeMinutes*60:null,
      sourceAgeMinutes:Math.max(0,(now-calendar.updatedTs)/60),freshnessBasis:calendar.freshnessBasis};
  }catch(e){
    const code=/^NEWS_[A-Z_]+$/.test(String(e.message))?String(e.message):'NEWS_DATA_UNAVAILABLE';
    Logger.log('NEWS_GUARD_WAIT '+code);
    return {ok:false,canTrade:false,blocked:false,code,events:[],pendingDeadlineTs:null};
  }
}
function taproNewsSkipResult_(symbol,news){
  const status=news.ok?'SKIP_NEWS':'NEWS_DATA_UNAVAILABLE';
  const text=news.ok?'อยู่ในช่วงหลบข่าว ก่อน '+news.beforeMinutes+' / หลัง '+news.afterMinutes+' นาที'+
    (news.event?' — '+news.event.title:''):'ยังยืนยันข้อมูลข่าวไม่ได้ ('+news.code+')';
  return {success:false,completed:true,skipped:true,status,alerts:[],message:'⏸️ '+symbol+' | '+text,
    news:{code:news.code,beforeMinutes:news.beforeMinutes,afterMinutes:news.afterMinutes,eventId:news.event?.id||null}};
}

// Called after chronological replay, while the caller owns the script lock.
// Sheet cancellation is a plan revocation / EA request, NOT broker confirmation.
function taproNewsApplyToState_(runId,symbol,username,state,plan){
  if(state.phase==='CLOSED')return false;
  let p;try{p=taproNewsPolicy_();}catch(_){return false;}
  if(!p.enabled||!p.cancelPending)return false;
  const news=taproNewsCheck_(symbol);
  if(!news.ok||!news.blocked)return false; // Unknown data never invents a destructive cancellation.
  // Persist intent before changing chart state. A failed write is retried next run.
  if(!state.plan)state.plan=plan;
  if(!taproCommandBuild_(runId,symbol,username,state,'NEWS_WINDOW'))throw Error('NEWS_CANCEL_STATE_UNAVAILABLE');
  taproCommandObserve_(runId,symbol,username,state,'NEWS_WINDOW');
  const now=Date.now()/1000;
  if(state.newsCancelEventId===news.event?.id)return false;
  state.newsCancelEventId=news.event?.id||'NEWS_WINDOW';state.newsCancelRequestedAt=now;
  if(state.phase==='WAITING'&&!state.entryKnown){
    if(state.dataIssue||state.cursorTs<Math.floor(now/60)*60){
      state.phase='REVIEW';state.reason='NEWS_CANCEL_ENTRY_UNCERTAIN';
    }else{
      state.phase='CLOSED';state.exitType='EXPIRED';state.exitTs=now;state.reason='NEWS_CANCEL_REQUESTED_EA';
    }
  }
  Logger.log('NEWS_CANCEL_PENDING '+JSON.stringify({runId,symbol,phase:state.phase,eventId:state.newsCancelEventId}));
  return true;
}

// Last dispatch guard: do not deliver a queued old PLACE_LIMIT into a news window.
// Terminal commands and retries must continue even when the news feed is down.
function taproNewsFilterCommand_(x){
  if(x.action!=='PLACE_LIMIT')return {allow:true,command:x};
  const news=taproNewsCheck_(x.symbol);
  if(!news.ok)return {allow:false,code:news.code};
  if(!news.blocked)return {allow:true,command:x};
  if(!taproNewsPolicy_().cancelPending)return {allow:false,code:'NEWS_WINDOW'};
  const action='CANCEL_PENDING';
  return {allow:true,command:{...x,action,revision:3,reason:'NEWS_WINDOW',
    eventId:'C2P-'+taproCommandHash_([x.issuer,x.username,x.runId,action].join('|'))}};
}

// REVIEW rows are intentionally excluded from automatic price replay. They still
// need pending-only revocation during news; do not discard their review state.
function taproNewsReconcileReviewRows_(rows){
  const col=(rows[0]||[]).indexOf('Lifecycle JSON');if(col<0)return;
  for(const row of rows.slice(1)){
    if(typeof taproIsAllindyPaperRow_==='function'&&taproIsAllindyPaperRow_(row,rows[0]))continue;
    if(row[8]!=='Entry'||!row[7]||!row[9])continue;
    try{
      const state=JSON.parse(row[col]||'null');
      if(state?.phase==='REVIEW')taproNewsApplyToState_(String(row[7]),row[2],String(row[9]),state,state.plan);
    }catch(_){Logger.log('NEWS_REVIEW_WAIT: pending-only guard will retry');}
  }
}

// Owner-only editor diagnostic: HTTP GETs only, no AI, Sheets, commands or orders.
function diagnoseNewsGuard(){
  taproPaperRequireOperator_();
  const p=taproNewsPolicy_(),results=Analyze_Symbol.map(symbol=>{
    const n=taproNewsCheck_(symbol,true);return {symbol,ok:n.ok,canTrade:n.canTrade,code:n.code,
      sourceAgeMinutes:n.sourceAgeMinutes,freshnessBasis:n.freshnessBasis,
      nextNewsUtc:n.nextNews?new Date(n.nextNews.timestamp*1000).toISOString():null,
      pendingDeadlineUtc:n.pendingDeadlineTs?new Date(n.pendingDeadlineTs*1000).toISOString():null};
  });
  const result={version:TAPRO_NEWS_VERSION,beforeMinutes:p.beforeMinutes,afterMinutes:p.afterMinutes,
    minImpact:p.minImpact,cancelPending:p.cancelPending,apiBase:p.apiBase,results,
    passed:results.every(n=>n.ok),paidAiCalls:0,brokerOrders:0};
  Logger.log('NEWS_GUARD_DIAGNOSTIC '+JSON.stringify(result));return result;
}
