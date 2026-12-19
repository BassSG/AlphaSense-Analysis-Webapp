// Bounded recovery of chronological price evidence; never fabricates candles.
const TAPRO_RECOVERY_VERSION = 'HISTORY-RECOVERY-20261006-v2';

function taproHistoryDay_(ts) {
  return Utilities.formatDate(new Date(ts * 1000), 'America/New_York', 'yyyy-MM-dd');
}

function taproHistoryNextDay_(day) {
  return new Date(Date.parse(day + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
}

// FMP XAU/USD history verified on 2026-09-30: last bar 16:59, reopening 18:04 NY.
// Its minute labels resume one minute before common 18:05 broker schedules.
// Require the observed reopening bar in the reducer; never infer holiday closures.
// Other instruments and unexplained in-session gaps are NEVER skipped.
function taproLifecycleClosedUntil_(symbol, startTs, limitTs) {
  if (String(symbol || '').toUpperCase().replace(/\//g,'') !== 'XAUUSD' || !(limitTs > startTs)) return startTs;
  const parts = Utilities.formatDate(new Date(startTs*1000), 'America/New_York', 'u HH mm yyyy-MM-dd').split(' ');
  const day=Number(parts[0]),hour=Number(parts[1]),minute=Number(parts[2]);let date=parts[3];
  if (!/^[1-7]$/.test(parts[0]) || !(hour>=0 && hour<24 && minute>=0 && minute<60) || !/^\d{4}-\d{2}-\d{2}$/.test(date||'')) return startTs;
  let days=0;
  if(day===5 && hour>=17) days=2;
  else if(day===6) days=1;
  else if(day===7 && (hour<18 || hour===18 && minute<4)) days=0;
  else if(day>=1 && day<=4 && (hour===17 || hour===18 && minute<4)) days=0;
  else return startTs;
  while(days-- > 0) date=taproHistoryNextDay_(date);
  const end=parseFmpDateToTsSec(date+' 18:04:00');
  return Number.isFinite(end) && end>startTs ? Math.min(end,limitTs) : startTs;
}

function taproLifecycleHistoryDay_(symbol, day, cache) {
  const key = String(symbol) + '|' + day;
  if (cache[key]) return cache[key];
  const fail = code => (cache[key] = {candles:[], code, day});
  if (!/^[A-Z0-9/]+$/.test(String(symbol)) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail('HISTORY_INVALID_REQUEST');
  const url = 'https://financialmodelingprep.com/api/v3/historical-chart/1min/' +
    encodeURIComponent(String(symbol).replace(/\//g, '')) + '?apikey=' + encodeURIComponent(FMP_CANDLE || '') +
    '&from=' + day + '&to=' + day + '&limit=2000';
  try {
    const response = UrlFetchApp.fetch(url, {method:'get', muteHttpExceptions:true});
    if (response.getResponseCode() !== 200) return fail('HISTORY_HTTP_' + response.getResponseCode());
    const data = JSON.parse(response.getContentText() || '[]');
    if (!Array.isArray(data)) return fail('HISTORY_INVALID_RESPONSE');
    const candles = data.filter(item => String(item.date || '').slice(0, 10) === day).map(item => ({
      t:parseFmpDateToTsSec(item.date), o:Number(item.open), h:Number(item.high), l:Number(item.low), c:Number(item.close)
    })).filter(b => Number.isFinite(b.t) && b.t % 60 === 0 && ['o','h','l','c'].every(k => Number.isFinite(b[k]) && b[k] > 0) &&
      b.h >= Math.max(b.o,b.c,b.l) && b.l <= Math.min(b.o,b.c,b.h)).sort((a,b) => a.t-b.t);
    return (cache[key] = {candles, code:candles.length ? 'HISTORY_OK' : 'HISTORY_EMPTY', day});
  } catch (error) {
    // Never print provider URLs, response bodies, or exceptions containing API keys.
    return fail('HISTORY_FETCH_FAILED');
  }
}

function taproLifecycleReplay_(plan, previous, latestBars, nowTs, closeSession, cache) {
  if(plan.marketDataSource==='MT5' && typeof taproMt5Replay_==='function')
    return taproMt5Replay_(plan,previous,latestBars,nowTs,closeSession,cache);
  let result = taproLifecycleReduce_(plan, previous, latestBars, nowTs, closeSession);
  if (['CLOSED','REVIEW'].includes(result.state.phase) || !result.state.dataIssue) return result;
  const state = result.state, prior = previous.recovery;
  if (prior && prior.version===TAPRO_RECOVERY_VERSION && prior.fromTs === state.cursorTs && nowTs - prior.atTs >= 0 && nowTs - prior.atTs < 900) return result;
  const start = !state.boundaryChecked ? Math.min(state.cursorTs, Math.floor(state.publishedTs/60)*60) : state.cursorTs;
  let day = taproHistoryDay_(start);
  const currentDay = taproHistoryDay_(nowTs), history = [], fetched = [];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{4}-\d{2}-\d{2}$/.test(currentDay)) return result;
  // At most two dated requests per plan/run; successful days are shared by other plans.
  for (let i=0; i<2 && day <= currentDay; i++,day=taproHistoryNextDay_(day)) {
    const response = taproLifecycleHistoryDay_(plan.symbol, day, cache);
    fetched.push({day,code:response.code,count:response.candles.length});history.push(...response.candles);
    if (response.candles.length) {
      result = taproLifecycleReduce_(plan, previous, [...history,...latestBars], nowTs, closeSession);
      if (['CLOSED','REVIEW'].includes(result.state.phase)) break;
    }
  }
  result.state.recovery = {version:TAPRO_RECOVERY_VERSION,atTs:nowTs,fromTs:previous.cursorTs,cursorTs:result.state.cursorTs,days:fetched};
  const sorted=history.filter(b=>b.t>=state.cursorTs).sort((a,b)=>a.t-b.t);
  const tol=Number(plan.spread)||0,buy=plan.side==='buy';
  const firstExit=sorted.find(b=>buy?b.l<=plan.sl+tol||b.h>=plan.tp1-tol:b.h>=plan.sl-tol||b.l<=plan.tp1+tol);
  const gaps=[];let previousTs=state.cursorTs-60;
  for(const b of sorted){if(b.t>previousTs+60)gaps.push({from:previousTs+60,to:b.t,missingMinutes:(b.t-previousTs-60)/60});previousTs=Math.max(previousTs,b.t);if(firstExit && b.t>=firstExit.t)break;}
  Logger.log('HISTORY_RECOVERY '+JSON.stringify({symbol:plan.symbol,cursorBefore:state.cursorTs,cursorAfter:result.state.cursorTs,
    phase:result.state.phase,code:result.state.dataIssue||result.state.reason,days:fetched,
    before:history.filter(b=>b.t<state.cursorTs).slice(-2),after:sorted.slice(0,3),firstExit,gapsBeforeFirstExit:gaps.slice(0,8)}));
  return result;
}

function taproBlockedOrders_(allAlerts, openAlerts, username, nowMs) {
  const plans=[];
  for(const alert of openAlerts) {
    if(plans.some(p=>p.runId===alert.runId && p.symbol===alert.symbol))continue;
    const entry=allAlerts.find(a=>a.runId===alert.runId && a.symbol===alert.symbol && a.alertType==='Entry' &&
      String(a.username||'').trim()===String(username).trim());
    const state=entry?.lifecycle || {};
    plans.push({runId:alert.runId,symbol:alert.symbol,phase:state.phase || (alert.status==='Review'?'REVIEW':'LEGACY_ACTIVE'),
      entryKnown:!!state.entryKnown || entry?.status==='Triggered',dataIssue:state.dataIssue || alert.statusReason || '',
      cursorUtc:Number.isFinite(state.cursorTs)?new Date(state.cursorTs*1000).toISOString():null,
      cursorAgeMinutes:Number.isFinite(state.cursorTs)?Math.max(0,Math.floor(nowMs/60000-state.cursorTs/60)):null,
      recovery:state.recovery || null});
  }
  Logger.log('BLOCKING_ORDER '+JSON.stringify({plans:plans.length,alerts:openAlerts.length,details:plans}));
  // Record changes, not one duplicate row every five minutes.
  try {
    const props=PropertiesService.getScriptProperties();
    const fingerprint=JSON.stringify(plans.map(p=>[p.runId,p.symbol,p.phase,p.dataIssue]));
    const last=Number(props.getProperty('TAPRO_BLOCKER_LOG_AT')||0);
    if(props.getProperty('TAPRO_BLOCKER_FINGERPRINT')!==fingerprint || nowMs-last>=7200000) {
      for(const plan of plans)taproLogAutoSkip_(plan.symbol,username,'SKIP_ACTIVE_ORDER',plan);
      props.setProperty('TAPRO_BLOCKER_FINGERPRINT',fingerprint);props.setProperty('TAPRO_BLOCKER_LOG_AT',String(nowMs));
    }
  } catch(error) {Logger.log('BLOCKING_ORDER_DECISION_LOG_DEFERRED');}
  return plans;
}

// Read-only operator diagnostic: no AI, live writes, notifications, or broker actions.
function diagnoseLifecycleRecovery() {
  taproPaperRequireOperator_();
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName('TAProAlerts');
  if (!sheet) return {code:'ALERT_SHEET_MISSING'};
  const rows = sheet.getDataRange().getValues(), headers = rows[0] || [];
  const stateColumn = headers.indexOf('Lifecycle JSON'), groups = {}, cache = {}, result = [];
  rows.slice(1).forEach(row => {
    if (String(row[9] || '').trim() !== String(Username).trim() || !row[7]) return;
    const id = String(row[7]);
    (groups[id] || (groups[id] = [])).push(row);
  });
  for (const [runId, group] of Object.entries(groups)) {
    if (!group.some(row => ['Active','Review'].includes(row[6]))) continue;
    const entry = group.find(row => row[8] === 'Entry');
    let state = null;
    try { state = JSON.parse(entry && entry[stateColumn] || 'null'); } catch (error) {}
    if (!state?.plan) {result.push({runId, code:'RECOVERY_SNAPSHOT_MISSING'});continue;}
    const symbol = entry[2], cursor = state.cursorTs;
    if(state.plan.marketDataSource==='MT5') {
      const replay=taproMt5Replay_({...state.plan,symbol},state,[],Date.now()/1000,false,cache);
      const info={runId,symbol,source:'MT5',phase:state.phase,cursorUtc:new Date(cursor*1000).toISOString(),
        recovery:replay.state.recovery||null,
        replay:{phase:replay.state.phase,cursorTs:replay.state.cursorTs,code:replay.state.dataIssue||replay.state.reason,exitType:replay.state.exitType}};
      result.push(info);Logger.log('LIFECYCLE_RECOVERY_DIAG '+JSON.stringify(info));continue;
    }
    const days = [taproHistoryDay_(cursor)];days.push(taproHistoryNextDay_(days[0]));
    const history = days.map(day => taproLifecycleHistoryDay_(symbol, day, cache));
    const candles = history.flatMap(item => item.candles), sorted = candles.filter(b => b.t >= cursor).sort((a,b) => a.t-b.t);
    const replay = taproLifecycleReduce_({...state.plan,symbol}, state, candles, Date.now()/1000);
    const tol = Number(state.plan.spread) || 0, buy = state.plan.side === 'buy';
    const firstExit = sorted.find(b => buy ? b.l <= state.plan.sl+tol || b.h >= state.plan.tp1-tol :
      b.h >= state.plan.sl-tol || b.l <= state.plan.tp1+tol);
    const info = {runId,symbol,phase:state.phase,cursorUtc:new Date(cursor*1000).toISOString(),
      days:history.map(item => ({day:item.day,code:item.code,count:item.candles.length})),
      before: candles.filter(b => b.t < cursor).slice(-3), after:sorted.slice(0,6),firstExit,
      replay:{phase:replay.state.phase,cursorTs:replay.state.cursorTs,code:replay.state.dataIssue||replay.state.reason,exitType:replay.state.exitType}};
    result.push(info);Logger.log('LIFECYCLE_RECOVERY_DIAG ' + JSON.stringify(info));
  }
  Logger.log('LIFECYCLE_RECOVERY_DIAG_SUMMARY ' + JSON.stringify({activePlans:result.length,readOnly:true}));
  return result;
}
