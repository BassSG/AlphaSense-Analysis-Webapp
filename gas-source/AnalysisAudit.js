// Append-only analysis evidence. Observer only: never affects order decisions.
// Content excludes prompts, raw provider replies, URLs, tokens and credentials.
const TAPRO_AUDIT_SHEET='TAProAnalysisAudit';
const TAPRO_AUDIT_VERSION='ANALYSIS-AUDIT-20261029-v1';
const TAPRO_AUDIT_HEADERS=['AtUTC','AuditID','RunID','Username','Symbol','Outcome','Source','Part','Parts','Summary','GzipBase64'];
const TAPRO_AUDIT_CHUNK_SIZE=30000;

function taproAuditText_(value) {
  return String(value==null?'':value)
    .replace(/https?:\/\/[^\s"'<>]+/gi,'[URL_REDACTED]')
    .replace(/\b(?:sk|rk|pk|AIza)[-_][A-Za-z0-9_-]{8,}\b/gi,'[KEY_REDACTED]')
    .replace(/\bAIza[A-Za-z0-9_-]{30,}\b/g,'[KEY_REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi,'Bearer [REDACTED]')
    .replace(/\b(token|api[_ -]?key|password|secret)\s*[:=]\s*[^\s,;]+/gi,'$1=[REDACTED]');
}
function taproAuditJson_(value) {
  return JSON.stringify(value,(key,v)=>{
    if(/(?:api.?key|access.?token|refresh.?token|authorization|password|secret|webhook|endpoint|prompt|raw.?response)/i.test(key))return '[REDACTED]';
    return typeof v==='string'?taproAuditText_(v):v;
  });
}
function taproAuditCell_(v) {
  const s=taproAuditText_(v);return /^[=+@-]/.test(s)?"'"+s:s;
}
// Capture only named decision fields, not the raw provider response or prompt.
function taproAuditModelSummary_(content) {
  const keys=['TypeOrder','SetupMode','CandidateId','Entry','StopLoss','TP1','ReasonCode','Analysis',
    'BuyAssessment','SellAssessment','EntryAssessment','StopLossAssessment','TakeProfitAssessment'];
  let obj=null;try{obj=JSON.parse(content);}catch(_){}
  const out={};for(const key of keys){let value=obj&&typeof obj==='object'?obj[key]:undefined;
    if(value===undefined&&typeof content==='string'){
      const m=new RegExp('^\\s*'+key+'\\s*:\\s*(.+)$','im').exec(content);if(m)value=m[1];}
    if(value===null||typeof value==='string'||typeof value==='number'||typeof value==='boolean')out[key]=value;
  }
  return out;
}
function taproAuditMarket_(s) {
  if(!s)return null;
  const series=[],seen={};
  for(const d of [...(s.structuralData||[]),...(s.confirmationData||[]),...(s.entryData||[])]) {
    const tf=String(d?.timeframe||'').toLowerCase();if(!tf||seen[tf]||!Array.isArray(d.candles))continue;
    seen[tf]=true;series.push({timeframe:tf,candles:d.candles.map(k=>({t:k.t,o:k.o,h:k.h,l:k.l,c:k.c,s:k.s??null,v:k.v??null}))});
  }
  return {capturedTs:s.capturedTs,symbol:s.symbol,tradeType:s.tradeType,spot:s.spot,atr:s.atr,spread:s.spread,
    trend:s.trend,context:s.context,candidates:s.book,series};
}
function taproAuditRecord_(record) {
  let lock=null,acquired=false;
  try {
    lock=LockService.getScriptLock();
    if(!lock.hasLock()){if(!lock.tryLock(3000))throw Error('AUDIT_LOCK_BUSY');acquired=true;}
    const at=new Date().toISOString(), auditId=Utilities.getUuid(),ss=SpreadsheetApp.openById(SHEET_ID);
    let sheet=ss.getSheetByName(TAPRO_AUDIT_SHEET);
    if(!sheet){sheet=ss.insertSheet(TAPRO_AUDIT_SHEET);if(sheet.getMaxColumns()<TAPRO_AUDIT_HEADERS.length)
      sheet.insertColumnsAfter(sheet.getMaxColumns(),TAPRO_AUDIT_HEADERS.length-sheet.getMaxColumns());
      sheet.getRange(1,1,1,TAPRO_AUDIT_HEADERS.length).setValues([TAPRO_AUDIT_HEADERS]);sheet.setFrozenRows(1);}
    const headers=sheet.getRange(1,1,1,TAPRO_AUDIT_HEADERS.length).getValues()[0];
    if(JSON.stringify(headers)!==JSON.stringify(TAPRO_AUDIT_HEADERS))throw Error('AUDIT_HEADER_MISMATCH');
    const document={version:TAPRO_AUDIT_VERSION,atUtc:at,policyVersion:taproPolicy_().version,
      runId:record.runId||null,username:record.username||null,symbol:record.symbol||null,
      outcome:record.outcome||'UNKNOWN',source:record.source||'system',model:record.model||null,
      durationMs:record.durationMs||0,events:record.events||[],result:record.result||null,
      market:taproAuditMarket_(record.snapshot)};
    const json=taproAuditJson_(document),blob=Utilities.newBlob(json,'application/json','audit.json');
    const encoded=Utilities.base64Encode(Utilities.gzip(blob).getBytes());
    const chunks=[];for(let i=0;i<encoded.length;i+=TAPRO_AUDIT_CHUNK_SIZE)chunks.push(encoded.slice(i,i+TAPRO_AUDIT_CHUNK_SIZE));
    if(!chunks.length)throw Error('AUDIT_ENCODING_EMPTY');
    const desc=taproAuditCell_(record.summary||record.events?.find(e=>e.code)?.code||record.outcome||'');
    const rows=chunks.map((part,i)=>[at,auditId,taproAuditCell_(record.runId),taproAuditCell_(record.username),
      taproAuditCell_(record.symbol),taproAuditCell_(record.outcome),taproAuditCell_(record.source||'system'),i+1,chunks.length,desc,part]);
    const row=sheet.getLastRow()+1,needed=row+rows.length-1;
    if(sheet.getMaxRows()<needed)sheet.insertRowsAfter(sheet.getMaxRows(),needed-sheet.getMaxRows());
    sheet.getRange(row,1,rows.length,TAPRO_AUDIT_HEADERS.length).setValues(rows);
    return {ok:true,auditId,parts:chunks.length};
  } catch(_) {
    // Failures must be visible to operators but must not block trading or leak data.
    Logger.log('ANALYSIS_AUDIT_WRITE_FAILED: inspect spreadsheet capacity or permissions');
    try { if(typeof L==='function')L('⚠️ ANALYSIS_AUDIT_WRITE_FAILED: บันทึกข้อมูลวิเคราะห์ไม่สำเร็จ'); } catch(_) {}
    return {ok:false,code:'AUDIT_WRITE_FAILED'};
  } finally {if(acquired)lock.releaseLock();}
}
