/* Runs inside the existing TAPro Apps Script project. No phone polling or new sheet watcher. */
var TAPRO_NATIVE_PREFIX='TAPRO_NATIVE_V1_';
var TAPRO_NATIVE_STARTED_MEMO;
function taproNativeHash_(value){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value),Utilities.Charset.UTF_8).map(function(b){return ('0'+((b+256)%256).toString(16)).slice(-2);}).join('');}
function taproNativeJson_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function taproNativeProperty_(name){return TAPRO_NATIVE_PREFIX+name;}
function taproNativeDate_(value){return value instanceof Date?Utilities.formatDate(value,'Asia/Bangkok','yyyy-MM-dd HH:mm:ss'):value==null?'':String(value);}
function taproNativeRow_(headers,values){var r={};headers.forEach(function(h,i){r[String(h).trim()]=taproNativeDate_(values[i]);});return TAProNativeCore.project(r);}
function taproNativeRevision_(row){var value={};Object.keys(row).filter(function(k){return k!=='UpdatedAt';}).forEach(function(k){value[k]=row[k];});return taproNativeHash_(JSON.stringify(value));}
function taproNativeCloseStats_(current){
  var values=getSignalLogSheet().getDataRange().getValues(),headers=values.shift()||[];
  return TAProNativeCore.closeStats(values.map(function(v){return taproNativeRow_(headers,v);}),current);
}
function taproNativeRetryTriggers_(){return ScriptApp.getProjectTriggers().filter(function(t){return ['retryTAProNativePush','retryTAProNativePush_'].indexOf(t.getHandlerFunction())>=0;});}
function taproNativeCancelRetry_(){var p=PropertiesService.getScriptProperties();taproNativeRetryTriggers_().forEach(function(t){try{ScriptApp.deleteTrigger(t);}catch(e){}});if(p.getProperty(taproNativeProperty_('RETRY_AT')))p.deleteProperty(taproNativeProperty_('RETRY_AT'));}
function taproNativeScheduleRetry_(delay){
  var p=PropertiesService.getScriptProperties(),when=Date.now()+Math.max(60000,delay||0),existing=taproNativeRetryTriggers_();
  if(existing.length===1&&Math.abs(Number(p.getProperty(taproNativeProperty_('RETRY_AT')))-when)<5000)return;
  existing.forEach(function(t){try{ScriptApp.deleteTrigger(t);}catch(e){}});
  ScriptApp.newTrigger('retryTAProNativePush_').timeBased().after(Math.max(60000,when-Date.now())).create();p.setProperty(taproNativeProperty_('RETRY_AT'),String(when));
}
function taproNativeSchedulePending_(){
  var props=PropertiesService.getScriptProperties().getProperties(),events=Object.keys(props).filter(function(k){return k.indexOf(taproNativeProperty_('QUEUE_'))===0;}).map(function(k){return JSON.parse(props[k]);});
  if(!events.length){taproNativeCancelRetry_();return;}var next=events.reduce(function(at,event){return Math.min(at,event.nextAt||Date.now());},Infinity);taproNativeScheduleRetry_(Math.max(0,next-Date.now()));
}
function taproNativeObserveRowSafe_(headers,values){
  try {
    var p=PropertiesService.getScriptProperties();if(TAPRO_NATIVE_STARTED_MEMO===undefined)TAPRO_NATIVE_STARTED_MEMO=Number(p.getProperty(taproNativeProperty_('STARTED')));var started=TAPRO_NATIVE_STARTED_MEMO;if(!started)return;
    var r=taproNativeRow_(headers,values);if(!r['Run ID']||!r.Username)return;
    if(taproPlanRemoved_(r['Run ID'],r.Username))return;
    var orderHash=taproNativeHash_(r['Run ID']+'|'+r.Username),key=taproNativeProperty_('LEDGER_'+orderHash),revisionKey=taproNativeProperty_('ROW_'+orderHash),revision=taproNativeRevision_(r),cache=CacheService.getScriptCache(),remembered=cache.get('native-row-'+orderHash),cached=remembered?JSON.parse(remembered):null;
    if(cached&&cached.revision===revision)return;
    var old=cached?cached.mask:p.getProperty(key),oldRevision=cached?cached.revision:p.getProperty(revisionKey),batch=TAProNativeCore.observe(r,old,started),updates={};
    if(!batch.events.length&&oldRevision&&oldRevision!==revision)batch.events.push('SYNC');
    if(!batch.events.length){if(String(old)!==String(batch.mask)||oldRevision!==revision){var seed={};seed[key]=String(batch.mask);seed[revisionKey]=revision;p.setProperties(seed,false);}cache.put('native-row-'+orderHash,JSON.stringify({mask:batch.mask,revision:revision}),21600);return;}
    var closeStats=null;if(batch.events.some(function(kind){return kind==='TP'||kind==='SL';}))try{closeStats=taproNativeCloseStats_(r);}catch(statsError){console.error('TAPro close statistics unavailable; preserving the trade alert');}
    batch.events.forEach(function(kind){var id=taproNativeHash_(r['Run ID']+'|'+r.Username+'|'+kind),event={id:id,kind:kind,row:r,at:Date.now(),attempts:0,sentTo:{}};if(kind==='TP'||kind==='SL')event.stats=closeStats;updates[taproNativeProperty_('QUEUE_'+id)]=JSON.stringify(event);});
    updates[key]=String(batch.mask);updates[revisionKey]=revision;p.setProperties(updates,false);cache.put('native-row-'+orderHash,JSON.stringify({mask:batch.mask,revision:revision}),21600);taproNativeScheduleRetry_(60000);
  } catch(e){console.error('TAPro native event queue unavailable: '+e.message);}
}
function taproNativeDevices_(properties){return Object.keys(properties).filter(function(k){return k.indexOf(taproNativeProperty_('DEVICE_'))===0;}).map(function(k){try{return JSON.parse(properties[k]);}catch(e){return null;}}).filter(Boolean);}
function taproNativeFcmToken_(){
  var cache=CacheService.getScriptCache(),token=cache.get('tapro_native_fcm_oauth');if(token)return token;
  var raw=PropertiesService.getScriptProperties().getProperty(taproNativeProperty_('SENDER'));if(!raw)throw new Error('Push sender is not configured');var credentials=JSON.parse(raw),now=Math.floor(Date.now()/1000);
  var encode=function(v){return Utilities.base64EncodeWebSafe(JSON.stringify(v)).replace(/=+$/,'');};
  var unsigned=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:credentials.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
  var signature=Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(unsigned,credentials.private_key)).replace(/=+$/,'');
  var response=UrlFetchApp.fetch('https://oauth2.googleapis.com/token',{method:'post',payload:{grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:unsigned+'.'+signature},muteHttpExceptions:true});
  var body=JSON.parse(response.getContentText());if(response.getResponseCode()!==200||!body.access_token)throw new Error('FCM sender authorization failed');cache.put('tapro_native_fcm_oauth',body.access_token,3300);return body.access_token;
}
function taproNativeSend_(device,event,validateOnly){
  var data=event.kind==='TEST'?{schema:'tapro.event.v1',kind:'TEST',eventId:event.id,at:String(event.at)}:{schema:'tapro.event.v1',kind:event.kind,eventId:event.id,at:String(event.at),row:JSON.stringify(event.row)};
  if(event.kind==='DELETE'){data.title=event.title||'นำแผนออกจากระบบแล้ว';data.body=event.body||'แผนนี้ไม่ถูกนับเป็นผลเทรด';}
  if((event.kind==='TP'||event.kind==='SL')&&event.stats)data.stats=JSON.stringify(event.stats);
  var notice=event.kind==='DELETE'||event.kind==='TEST'||(TAProNativeCore.validKind(event.kind)&&device.events&&device.events.indexOf(event.kind)>=0&&(device.model==='ALL'||device.model===event.row.Username));data.notice=notice?'1':'0';
  if(Utilities.newBlob(JSON.stringify(data)).getBytes().length>3500)throw new Error('Push event exceeds the payload limit');
  var project=PropertiesService.getScriptProperties().getProperty(taproNativeProperty_('PROJECT'));
  var response=UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/messages:send',{method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+taproNativeFcmToken_()},payload:JSON.stringify({validate_only:!!validateOnly,message:Object.assign({token:device.token,data:data,android:{priority:notice?'HIGH':'NORMAL',ttl:'300s'}},event.kind==='DELETE'&&Number(device.appVersionCode||0)<12?{notification:{title:event.title||'ลบแผนออกจากระบบแล้ว',body:event.body||'กรุณารีเฟรชข้อมูลในแอป'}}:{})}),muteHttpExceptions:true});
  var code=response.getResponseCode(),body={};try{body=JSON.parse(response.getContentText());}catch(e){}
  var unregistered=(body.error&&body.error.details||[]).some(function(d){return d.errorCode==='UNREGISTERED';});
  var retryAfter=0,headers=typeof response.getHeaders==='function'?response.getHeaders():{};Object.keys(headers).forEach(function(k){if(k.toLowerCase()==='retry-after'){var value=String(headers[k]),seconds=Number(value);retryAfter=isFinite(seconds)?seconds*1000:Date.parse(value)-Date.now();}});
  return {ok:code===200,expired:unregistered,retry:code===429||code>=500||code===401||code===403,retryAfter:Math.max(0,isFinite(retryAfter)?Math.min(86400000,retryAfter):0),code:code,error:body.error&&body.error.status||''};
}
function taproNativeFlushSafe_(){
  var p=PropertiesService.getScriptProperties();if(!p.getProperty(taproNativeProperty_('STARTED')))return;
  var lock=LockService.getScriptLock();if(!lock.tryLock(1))return;var selected=[],devices=[];
  try{
    if(Date.now()-Number(p.getProperty(taproNativeProperty_('BUSY'))||0)<120000)return;
    var props=p.getProperties();devices=taproNativeDevices_(props);selected=Object.keys(props).filter(function(k){return k.indexOf(taproNativeProperty_('QUEUE_'))===0;}).map(function(k){return {key:k,event:JSON.parse(props[k])};}).filter(function(item){return !item.event.nextAt||item.event.nextAt<=Date.now();}).slice(0,12);
    if(!selected.length)return;p.setProperty(taproNativeProperty_('BUSY'),String(Date.now()));
  }finally{lock.releaseLock();}
  try{
    selected.forEach(function(item){
      var event=item.event,waiting=false,retryAfter=0;
      if(event.kind!=='DELETE'&&taproPlanRemoved_(event.row?.['Run ID'],event.row?.Username)){p.deleteProperty(item.key);return;}event.sentTo=event.sentTo||{};
      if(Date.now()-event.at>5*60*1000){p.deleteProperty(item.key);return;}
      devices.filter(function(d){var model=d.model==='ALL'||d.model===event.row.Username,widget=(d.widgetModels||[]).indexOf('ALL')>=0||(d.widgetModels||[]).indexOf(event.row.Username)>=0;return d.enabled&&d.activeAt<=event.at+5000&&(widget||model&&(event.kind==='DELETE'||event.kind==='SYNC'||d.events.indexOf(event.kind)>=0))&&!event.sentTo[d.id];}).forEach(function(device){
        try{var result=taproNativeSend_(device,event,false);if(result.ok)event.sentTo[device.id]=true;else if(result.expired)p.deleteProperty(taproNativeProperty_('DEVICE_'+device.id));else if(result.retry){waiting=true;retryAfter=Math.max(retryAfter,result.retryAfter||0);}}
        catch(e){waiting=true;console.error('TAPro native delivery deferred');}
      });
      var latest=p.getProperty(item.key);if(latest&&JSON.parse(latest).at!==event.at)return;
      if(waiting){event.attempts++;event.nextAt=Date.now()+Math.max(retryAfter,Math.min(15*60*1000,60000*Math.pow(2,event.attempts-1)));p.setProperty(item.key,JSON.stringify(event));}else p.deleteProperty(item.key);
    });
  }catch(e){console.error('TAPro native outbox deferred: '+e.message);}
  finally{p.deleteProperty(taproNativeProperty_('BUSY'));try{taproNativeSchedulePending_();}catch(retryError){console.error('TAPro native retry scheduling deferred');}}
}
function retryTAProNativePush_(){taproNativeCancelRetry_();taproNativeFlushSafe_();taproNativeSchedulePending_();}
function taproNativeApi_(e){
  try{
    var text=e&&e.postData&&e.postData.contents||'';if(text.length>10000)throw new Error('Request too large');var input=JSON.parse(text),id=String(input.deviceId||''),secret=String(input.deviceKey||'');
    if(!/^[a-f0-9]{32}$/.test(id)||!/^[A-Za-z0-9_-]{40,64}$/.test(secret))throw new Error('Invalid device credentials');
    if(['register','unregister','test'].indexOf(input.action)<0)throw new Error('Unsupported action');
    var p=PropertiesService.getScriptProperties();if(!p.getProperty(taproNativeProperty_('STARTED')))throw new Error('Cloud Push is not configured');
    var key=taproNativeProperty_('DEVICE_'+id),stored=p.getProperty(key),device=stored?JSON.parse(stored):null;
    if(device&&device.keyHash!==taproNativeHash_(secret))throw new Error('Device authentication failed');
    if(input.action!=='test'&&device&&Number(input.revision||0)<Number(device.revision||0))return taproNativeJson_({ok:true,registered:!!device.enabled,revision:device.revision});
    if(input.action==='unregister'){
      var stopLock=LockService.getScriptLock();if(!stopLock.tryLock(5000))throw new Error('Please retry shortly');
      try{var latest=p.getProperty(key);device=latest?JSON.parse(latest):null;if(device&&device.keyHash!==taproNativeHash_(secret))throw new Error('Device authentication failed');
        if(device&&Number(input.revision||0)<Number(device.revision||0))return taproNativeJson_({ok:true,registered:!!device.enabled,revision:device.revision});
        if(device){device.enabled=false;device.token='';device.revision=Number(input.revision||0);device.updatedAt=Date.now();p.setProperty(key,JSON.stringify(device));}
      }finally{stopLock.releaseLock();}return taproNativeJson_({ok:true,registered:false});
    }
    if(input.action==='test'){
      if(!device||!device.enabled)throw new Error('Enable Push on this device first');
      var test=taproNativeSend_(device,{kind:'TEST',id:'test-'+Utilities.getUuid(),at:Date.now()},false);if(!test.ok)throw new Error('Push test not accepted by FCM ('+test.code+')');
      return taproNativeJson_({ok:true,accepted:true});
    }
    var token=String(input.token||''),model=String(input.model||'ALL'),events=Array.isArray(input.events)?input.events.filter(TAProNativeCore.validKind):[],widgetModels=Array.isArray(input.widgetModels)?input.widgetModels.filter(function(m){return typeof m==='string'&&m.length<=180;}).slice(0,20):[];
    if(token.length<40||token.length>4096||/\s/.test(token)||model.length>180)throw new Error('Invalid Push subscription');
    var lock=LockService.getScriptLock();if(!lock.tryLock(5000))throw new Error('Please retry shortly');
    try{
      stored=p.getProperty(key);device=stored?JSON.parse(stored):null;
      if(device&&device.keyHash!==taproNativeHash_(secret))throw new Error('Device authentication failed');
      if(device&&Number(input.revision||0)<Number(device.revision||0))return taproNativeJson_({ok:true,registered:!!device.enabled,revision:device.revision});
      var knownDevices=taproNativeDevices_(p.getProperties());knownDevices.filter(function(d){return !d.enabled&&Date.now()-d.updatedAt>7*86400000;}).forEach(function(d){p.deleteProperty(taproNativeProperty_('DEVICE_'+d.id));});
      if(!device&&taproNativeDevices_(p.getProperties()).length>=64)throw new Error('Device registration limit reached');
      p.setProperty(key,JSON.stringify({id:id,keyHash:taproNativeHash_(secret),token:token,enabled:input.enabled!==false,model:model,events:events,widgetModels:widgetModels,revision:Number(input.revision||0),appVersionCode:Math.max(0,Math.min(9999,Number(input.appVersionCode)||0)),activeAt:device&&device.enabled?device.activeAt:Date.now(),updatedAt:Date.now()}));
    }finally{lock.releaseLock();}
    return taproNativeJson_({ok:true,registered:true,transport:'FCM',serverTime:Date.now()});
  }catch(error){return taproNativeJson_({ok:false,error:String(error.message||'Push request failed')});}
}
function taproNativeInstall_(credentials){
  var lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    var p=PropertiesService.getScriptProperties(),sheet=getSignalLogSheet(),values=sheet.getDataRange().getValues(),headers=values.shift()||[],updates={};
    values.forEach(function(v){var r=taproNativeRow_(headers,v);if(r['Run ID']&&r.Username){var hash=taproNativeHash_(r['Run ID']+'|'+r.Username);updates[taproNativeProperty_('LEDGER_'+hash)]=String(TAProNativeCore.mask(r));updates[taproNativeProperty_('ROW_'+hash)]=taproNativeRevision_(r);}});
    updates[taproNativeProperty_('PROJECT')]=credentials.project_id;updates[taproNativeProperty_('SENDER')]=JSON.stringify(credentials);updates[taproNativeProperty_('STARTED')]=String(Date.now());p.setProperties(updates,false);
    taproNativeCancelRetry_();taproNativeSchedulePending_();
    return {ok:true,seeded:values.length,project:credentials.project_id,transport:'FCM',pollsSheet:false,retryMode:'ON_DEMAND'};
  }finally{lock.releaseLock();}
}
function checkTAProNativePush_(){
  var p=PropertiesService.getScriptProperties();var result=taproNativeSend_({token:'test-invalid-token-only'},{kind:'TEST',id:'validate-only',at:Date.now()},true);
  return {ready:!!p.getProperty(taproNativeProperty_('STARTED')),senderAuthorization:result.code===400?'verified-invalid-test-token':result.ok?'verified':result.error||String(result.code),devices:taproNativeDevices_(p.getProperties()).filter(function(d){return d.enabled;}).length};
}
