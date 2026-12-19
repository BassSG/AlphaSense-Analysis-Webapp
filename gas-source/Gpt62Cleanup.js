// One-time cleanup for the retired GPT-6.2 test identity. Idempotent after success.
const TAPRO_GPT62_CLEANUP_KEY = 'TAPRO_GPT62_CLEANUP_DONE_20261127';
const TAPRO_GPT62_CLEANUP_SHEETS = ['TAProAlerts', 'TAProSignalLog', 'Stat'];

function taproIsGpt62Residue_(value) {
  const s = String(value == null ? '' : value).trim();
  return /(?:^|[^a-z0-9])(?:openai\/)?gpt-6\.2-sol-pro(?:$|[^a-z0-9])/i.test(s) ||
    /(?:^|[^a-z0-9])2-more-(?:google\/)?6\.2-sol-pro(?:$|[^a-z0-9])/i.test(s) ||
    /(?:^|\/)6\.2-sol-pro(?:$|[^a-z0-9])/i.test(s);
}

function taproGpt62CleanupScan_() {
  const ss = SpreadsheetApp.openById(SHEET_ID), result = [];
  TAPRO_GPT62_CLEANUP_SHEETS.forEach(function(name) {
    const sheet = ss.getSheetByName(name);
    if (!sheet || sheet.getLastRow() < 2) {
      result.push({sheet:name, rows:0, matched:[], activeMatched:[]});
      return;
    }
    const values = sheet.getDataRange().getDisplayValues();
    const headers = values[0].map(function(v){return String(v).trim().toLowerCase();});
    const userCol = headers.indexOf('username'), modelCol = headers.indexOf('model');
    const statusCol = headers.indexOf('status');
    const matched = [], activeMatched = [];
    for (let i=1;i<values.length;i++) {
      const row=values[i];
      const hit = (userCol>=0 && taproIsGpt62Residue_(row[userCol])) ||
        (modelCol>=0 && taproIsGpt62Residue_(row[modelCol])) || row.some(taproIsGpt62Residue_);
      if (!hit) continue;
      const rowNum=i+1, status=statusCol>=0?String(row[statusCol]||'').trim():'';
      matched.push(rowNum);
      if (['active','pending','review','triggered'].includes(status.toLowerCase()))
        activeMatched.push({row:rowNum,status:status});
    }
    result.push({sheet:name,rows:values.length-1,matched:matched,activeMatched:activeMatched});
  });
  return result;
}

function previewGpt62ModelDataCleanup() {
  const result=taproGpt62CleanupScan_();
  Logger.log('GPT62_CLEANUP_PREVIEW '+JSON.stringify(result.map(function(x){return {
    sheet:x.sheet,rows:x.rows,matched:x.matched.length,activeMatched:x.activeMatched.length
  };})));
  return result;
}

function cleanupGpt62ModelDataOnce() {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw Error('GPT62_CLEANUP_LOCK_BUSY');
  try {
    const props=PropertiesService.getScriptProperties();
    if (props.getProperty(TAPRO_GPT62_CLEANUP_KEY)==='DONE')
      return {ok:true,alreadyDone:true};
    const scan=taproGpt62CleanupScan_(), ss=SpreadsheetApp.openById(SHEET_ID);
    let deleted=0;
    scan.forEach(function(item) {
      if (!item.matched.length) return;
      const sheet=ss.getSheetByName(item.sheet);
      const rows=item.matched;
      let end=rows[rows.length-1], start=end, count=1;
      for (let i=rows.length-2;i>=0;i--) {
        if (rows[i]===start-1) {start=rows[i];count++;}
        else {sheet.deleteRows(start,count);deleted+=count;start=rows[i];end=start;count=1;}
      }
      sheet.deleteRows(start,count);deleted+=count;
    });
    props.setProperty(TAPRO_GPT62_CLEANUP_KEY,'DONE');
    const summary=scan.map(function(x){return {sheet:x.sheet,deleted:x.matched.length,activeMatched:x.activeMatched.length};});
    Logger.log('GPT62_CLEANUP_DONE '+JSON.stringify({deleted:deleted,sheets:summary}));
    return {ok:true,alreadyDone:false,deleted:deleted,sheets:summary};
  } finally {lock.releaseLock();}
}