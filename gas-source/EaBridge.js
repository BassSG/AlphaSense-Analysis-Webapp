// Read-only bridge for the EA. Only published, currently waiting plans are sent.
// It reads the current Alert/Lifecycle state; the append-only analytics feed cannot do this.
const TAPRO_EA_BRIDGE_VERSION = 'EA-PULL-20261021-v3';

function taproEaSnapshot_(rows, nowSec, username, openHours) {
  const headers=rows[0]||[], lifecycleCol=headers.indexOf('Lifecycle JSON');
  const output=[{event:'ea_snapshot',version:TAPRO_EA_BRIDGE_VERSION,
    username:username,generatedAt:nowSec,complete:true,runCount:0,alertCount:0}];
  // Keep a complete view of live plans outside signal-generation hours too.
  // The EA owns its BKK trading-hours gate; returning an empty complete snapshot
  // here would incorrectly cancel valid broker pending orders.
  if (lifecycleCol<0) { output[0].complete=false; return output; }
  const groups={};
  for(let i=1;i<rows.length;i++) {
    const row=rows[i],runId=String(row[7]||'').trim();
    if(typeof taproIsAllindyPaperRow_==='function'&&taproIsAllindyPaperRow_(row,headers))continue;
    if(!runId || String(row[9]||'')!==username)continue;
    if(!groups[runId])groups[runId]=[];
    groups[runId].push(row);
  }
  for(const runId of Object.keys(groups)) {
    const group=groups[runId],byType={};
    group.forEach(row=>{byType[String(row[8]||'')]=row;});
    if(['Entry','SL','TP1'].some(type=>group.filter(row=>String(row[8]||'')===type).length>1)){
      output[0].complete=false;continue;
    }
    const entry=byType.Entry;
    if(!entry) {
      if(group.some(row=>['Active','Pending','Review'].includes(row[6])))output[0].complete=false;
      continue;
    }
    let state;
    try{state=JSON.parse(entry[lifecycleCol]||'null');}catch(e){
      if(entry[6]==='Active')output[0].complete=false;
      continue;
    }
    if(!state) {
      if(entry[6]==='Active')output[0].complete=false;
      continue;
    }
    // A partial lifecycle write must never look like an authoritative cancellation.
    if(state.synced===false) {output[0].complete=false;continue;}
    if(state.expiresTs<=nowSec-86400)continue;
    if(!['Entry','SL','TP1'].every(type=>byType[type])) {
      output[0].complete=false;continue;
    }
    if(state.version!==TAPRO_LIFECYCLE_VERSION ||
       !['WAITING','OPEN','CLOSED','EXPIRED','REVIEW'].includes(state.phase)) {
      output[0].complete=false;continue;
    }
    const levels=[Number(entry[3]),Number(byType.SL[3]),Number(byType.TP1[3])];
    const validTimes=Number.isFinite(state.publishedTs) && state.publishedTs>0 &&
      Number.isFinite(state.expiresTs) && state.expiresTs>state.publishedTs;
    if(!validTimes || !state.plan || state.publishedTs>nowSec ||
       !levels.every(price=>Number.isFinite(price)&&price>0) ||
       state.signature!==levels.join('|')) {
      output[0].complete=false;
      continue;
    }
    const symbol=String(entry[2]||'');
    if(group.some(row=>String(row[2]||'')!==symbol || String(row[1]||'')!==String(entry[1]||'')) ||
       ['Entry','SL','TP1'].some(type=>!(Number(byType[type][3])>0))) {
      output[0].complete=false;continue;
    }
    let action='HOLD',reason='ENTRY_TOUCH_OR_REVIEW';
    if(!state.entryKnown && (state.phase==='CLOSED' || entry[6]==='Cancelled' || state.expiresTs<=nowSec)) {
      action='CANCEL';reason=state.reason||'EXPIRED_OR_CANCELLED';
    } else if(state.phase==='WAITING' && entry[6]==='Active' && !state.entryKnown) {
      action='WAIT';reason='WAITING_ENTRY';
    }
    output.push({event:'ea_run',runId,symbol,action,reason,expiresAt:state.expiresTs});
    output[0].runCount++;
    if(action!=='WAIT')continue;
    for(const type of ['Entry','SL','TP1']) {
      const row=byType[type],price=Number(row[3]);
      output.push({event:'alert_created',runId,username,symbol,type:String(row[1]),
        alertType:type,targetPrice:price,condition:String(row[5]||''),
        status:String(row[6]||''),publishedAt:state.publishedTs,expiresAt:state.expiresTs});
      output[0].alertCount++;
    }
  }
  return output;
}

function taproEaPull_(parameter) {
  const configured=PropertiesService.getScriptProperties().getProperty('EA_PULL_TOKEN');
  const legacy=/[?&]token=([^&]+)/.exec(ANALYTICS_ENDPOINT);
  const expected=String(configured || (legacy ? decodeURIComponent(legacy[1]) : ''));
  const supplied=String(parameter.token||'');
  if(!expected || !supplied || supplied!==expected) {
    return ContentService.createTextOutput(JSON.stringify({error:'UNAUTHORIZED'}))
      .setMimeType(ContentService.MimeType.JSON);
  }
  try {
    const sheet=getSheet(),rows=sheet.getDataRange().getValues();
    const data=taproEaSnapshot_(rows,Math.floor(Date.now()/1000),Username,isWithinOperationalHours());
    // Existing EAs keep the v1 wire format until their chart is upgraded.
    if(!['2','3'].includes(String(parameter.protocol||''))) {
      const head=data[0];
      data.splice(1,data.length-1,...data.slice(1).filter(item=>item.event==='alert_created'));
      head.version='EA-PULL-20260924-v1';
      delete head.runCount;delete head.alertCount;
    }
    return ContentService.createTextOutput(JSON.stringify(data))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(e) {
    // This endpoint is read-only; do not contend with the scheduler's script lock.
    // An unreadable/inconsistent sheet must never look like an empty valid snapshot.
    return ContentService.createTextOutput(JSON.stringify({error:'SNAPSHOT_UNAVAILABLE'}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
