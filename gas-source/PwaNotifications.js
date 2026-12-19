/**
 * TAPRO PWA Push Notifications
 *
 * แจ้งเตือน 2 ครั้งต่อ Run ID:
 * 1) NEW_ORDER เมื่อมีสัญญาณใหม่รอ Entry
 * 2) FINAL เมื่อ Outcome เป็น WIN หรือ LOSS
 *
 * ระบบปลายทางกันการแจ้งซ้ำด้วย Username + Run ID + Event Type
 */

var TAPRO_PUSH_ENDPOINT =
  'https://tapro-signal-lens.ebwgpt1.chatgpt.site/api/push/notify';
var TAPRO_PUSH_SECRET_PROPERTY = 'TAPRO_PUSH_SECRET';
var TAPRO_PUSH_TRIGGER_HANDLER = 'checkAndSendPwaNotifications';
var TAPRO_PUSH_INTERVAL_MINUTES = 15;
var TAPRO_PUSH_COLUMNS = [
  'New Order NotifiedAt',
  'Final NotifiedAt',
  'Push Last Error',
];

/** สร้าง Trigger 15 นาที และกันการส่งย้อนหลังจากแถวเก่า */
function setupPwaNotificationTrigger() {
  var sheet = getSignalLogSheet();
  var headers = taproEnsurePushColumns_(sheet);
  taproBootstrapExistingRows_(sheet, headers);

  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === TAPRO_PUSH_TRIGGER_HANDLER) {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger(TAPRO_PUSH_TRIGGER_HANDLER)
    .timeBased()
    .everyMinutes(TAPRO_PUSH_INTERVAL_MINUTES)
    .create();

  PropertiesService.getScriptProperties().setProperty(
    'TAPRO_PUSH_STARTED_AT',
    new Date().toISOString(),
  );

  checkAndSendPwaNotifications();
  return 'TAPRO Push พร้อมใช้งาน: ตรวจทุก 15 นาที';
}

/** ตรวจ TAProSignalLog และส่งเฉพาะเหตุการณ์ที่ยังไม่เคยส่ง */
function checkAndSendPwaNotifications() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return;

  try {
    var secret = PropertiesService.getScriptProperties().getProperty(
      TAPRO_PUSH_SECRET_PROPERTY,
    );
    if (!secret) {
      throw new Error('ยังไม่ได้ตั้ง Script Property: TAPRO_PUSH_SECRET');
    }

    var sheet = getSignalLogSheet();
    var headers = taproEnsurePushColumns_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;

    var values = sheet
      .getRange(2, 1, lastRow - 1, sheet.getLastColumn())
      .getValues();
    var map = taproHeaderMap_(headers);

    values.forEach(function (row, index) {
      var sheetRow = index + 2;
      var runId = taproText_(taproCell_(row, map, ['Run ID', 'RunId']));
      var username = taproText_(taproCell_(row, map, ['Username', 'User']));
      var symbol = taproText_(taproCell_(row, map, ['Symbol']));
      var side = taproText_(
        taproCell_(row, map, ['Trade Type', 'Type', 'Side']),
      );
      var outcome = taproText_(
        taproCell_(row, map, ['Outcome', 'Result']),
      ).toUpperCase();

      if (!runId || !username || !symbol || !side) return;

      var payload = {
        runId: runId,
        username: username,
        symbol: symbol,
        side: side,
        entry: taproNumberOrNull_(taproCell_(row, map, ['Entry'])),
        sl: taproNumberOrNull_(taproCell_(row, map, ['SL', 'Stop Loss'])),
        tp1: taproNumberOrNull_(taproCell_(row, map, ['TP1'])),
        rr: taproNumberOrNull_(
          taproCell_(row, map, ['Planned RR', 'RR', 'Risk Reward']),
        ),
        createdAt: taproDateText_(
          taproCell_(row, map, ['CreatedAt', 'Created At']),
        ),
      };

      var newOrderNotified = taproCell_(row, map, [
        'New Order NotifiedAt',
      ]);
      var finalNotified = taproCell_(row, map, ['Final NotifiedAt']);
      var newOrderOk = true;

      if (!newOrderNotified) {
        payload.eventType = 'NEW_ORDER';
        payload.outcome = 'OPEN';
        newOrderOk = taproSendPushEvent_(payload, secret);

        if (newOrderOk) {
          taproSetCell_(
            sheet,
            sheetRow,
            map,
            'New Order NotifiedAt',
            new Date(),
          );
          taproSetCell_(sheet, sheetRow, map, 'Push Last Error', '');
        } else {
          taproSetCell_(
            sheet,
            sheetRow,
            map,
            'Push Last Error',
            'NEW_ORDER ส่งไม่สำเร็จ ' + taproDateText_(new Date()),
          );
        }
      }

      if (
        newOrderOk &&
        !finalNotified &&
        (outcome === 'WIN' || outcome === 'LOSS')
      ) {
        payload.eventType = 'FINAL';
        payload.outcome = outcome;
        var finalOk = taproSendPushEvent_(payload, secret);

        if (finalOk) {
          taproSetCell_(
            sheet,
            sheetRow,
            map,
            'Final NotifiedAt',
            new Date(),
          );
          taproSetCell_(sheet, sheetRow, map, 'Push Last Error', '');
        } else {
          taproSetCell_(
            sheet,
            sheetRow,
            map,
            'Push Last Error',
            'FINAL ส่งไม่สำเร็จ ' + taproDateText_(new Date()),
          );
        }
      }
    });
  } finally {
    lock.releaseLock();
  }
}

/** ลบเฉพาะ Trigger ของ PWA โดยไม่กระทบ Trigger อื่น */
function removePwaNotificationTrigger() {
  var removed = 0;
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === TAPRO_PUSH_TRIGGER_HANDLER) {
      ScriptApp.deleteTrigger(trigger);
      removed += 1;
    }
  });
  return 'ลบ TAPRO Push Trigger แล้ว ' + removed + ' รายการ';
}

function taproSendPushEvent_(payload, secret) {
  try {
    var response = UrlFetchApp.fetch(TAPRO_PUSH_ENDPOINT, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + secret },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    var code = response.getResponseCode();
    if (code >= 200 && code < 300) return true;

    console.error(
      'TAPRO Push HTTP ' + code + ': ' + response.getContentText().slice(0, 500),
    );
    return false;
  } catch (error) {
    console.error('TAPRO Push error: ' + error.message);
    return false;
  }
}

function taproEnsurePushColumns_(sheet) {
  var lastColumn = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
  var normalized = headers.map(function (header) {
    return taproNormalizeHeader_(header);
  });

  TAPRO_PUSH_COLUMNS.forEach(function (header) {
    if (normalized.indexOf(taproNormalizeHeader_(header)) !== -1) return;
    headers.push(header);
    normalized.push(taproNormalizeHeader_(header));
    sheet.getRange(1, headers.length).setValue(header);
  });

  return headers;
}

function taproBootstrapExistingRows_(sheet, headers) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var map = taproHeaderMap_(headers);
  var values = sheet
    .getRange(2, 1, lastRow - 1, sheet.getLastColumn())
    .getValues();
  var marker = 'ก่อนเปิด Push ' + taproDateText_(new Date());

  values.forEach(function (row, index) {
    var runId = taproText_(taproCell_(row, map, ['Run ID', 'RunId']));
    if (!runId) return;

    var sheetRow = index + 2;
    var outcome = taproText_(
      taproCell_(row, map, ['Outcome', 'Result']),
    ).toUpperCase();
    var newOrderNotified = taproCell_(row, map, ['New Order NotifiedAt']);
    var finalNotified = taproCell_(row, map, ['Final NotifiedAt']);

    if (!newOrderNotified) {
      taproSetCell_(sheet, sheetRow, map, 'New Order NotifiedAt', marker);
    }
    if (!finalNotified && (outcome === 'WIN' || outcome === 'LOSS')) {
      taproSetCell_(sheet, sheetRow, map, 'Final NotifiedAt', marker);
    }
  });
}

function taproHeaderMap_(headers) {
  var map = {};
  headers.forEach(function (header, index) {
    map[taproNormalizeHeader_(header)] = index;
  });
  return map;
}

function taproCell_(row, map, names) {
  for (var index = 0; index < names.length; index += 1) {
    var column = map[taproNormalizeHeader_(names[index])];
    if (column !== undefined) return row[column];
  }
  return '';
}

function taproSetCell_(sheet, row, map, header, value) {
  var column = map[taproNormalizeHeader_(header)];
  if (column === undefined) return;
  sheet.getRange(row, column + 1).setValue(value);
}

function taproNormalizeHeader_(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

function taproText_(value) {
  return String(value === null || value === undefined ? '' : value).trim();
}

function taproNumberOrNull_(value) {
  if (value === null || value === undefined || value === '') return null;
  var number = Number(String(value).replace(/,/g, ''));
  return isFinite(number) ? number : null;
}

function taproDateText_(value) {
  var date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return taproText_(value);
  return Utilities.formatDate(
    date,
    Session.getScriptTimeZone() || 'Asia/Bangkok',
    'yyyy-MM-dd HH:mm:ss',
  );
}


/** One-off visual test. Does not create an order or edit Google Sheet. */
function testPwaNotificationDesign230() {
  var secret = PropertiesService.getScriptProperties().getProperty(TAPRO_PUSH_SECRET_PROPERTY);
  if (!secret) throw new Error('Missing TAPRO_PUSH_SECRET');
  var payload = {
    runId: 'TAPRO-DESIGN-TEST-20260904-v230',
    eventType: 'NEW_ORDER',
    username: '2-more-opus',
    symbol: 'XAU TEST',
    side: 'BUY',
    entry: 4468.5,
    sl: 4457,
    tp1: 4489.5,
    rr: (4489.5 - 4468.5) / (4468.5 - 4457)
  };
  var response = UrlFetchApp.fetch(TAPRO_PUSH_ENDPOINT, {
    method: 'post', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + secret },
    payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  console.log('Visual test HTTP ' + response.getResponseCode() + ': ' + response.getContentText());
  if (response.getResponseCode() !== 200) throw new Error('Visual test failed');
}
