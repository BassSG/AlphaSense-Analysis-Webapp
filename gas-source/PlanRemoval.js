// User-requested exclusions are separate from trade outcomes and cannot become SL.
const TAPRO_REMOVAL_PREFIX='TAPRO_REMOVED_V1_';
const TAPRO_REMOVED_SEED={'RUN-1794517546507-29':'2-more-google/6.1-sol-pro'};
function taproRemovalKey_(runId,username){return TAPRO_REMOVAL_PREFIX+taproCommandHash_(String(username).toLowerCase()+'|'+runId);}
function taproPlanRemoved_(runId,username){
  if(TAPRO_REMOVED_SEED[String(runId)]===String(username).toLowerCase())return true;
  return !!PropertiesService.getScriptProperties().getProperty(taproRemovalKey_(runId,username));
}
function taproRememberRemoval_(runId,username){
  if(!/^RUN-[A-Za-z0-9-]{1,60}$/.test(String(runId))||!username)throw Error('REMOVAL_ID_REQUIRED');
  const p=PropertiesService.getScriptProperties();p.setProperty(taproRemovalKey_(runId,username),JSON.stringify({runId,username,at:Date.now()}));
  const all=p.getProperties();Object.keys(all).filter(k=>k.indexOf('TAPRO_NATIVE_V1_QUEUE_')===0).forEach(k=>{try{const x=JSON.parse(all[k]);if(x.row?.['Run ID']===runId&&x.row?.Username===username&&x.kind!=='DELETE')p.deleteProperty(k);}catch(_){}});
}
function taproSendRemovalNotice_(runId,username,notice){
  const row={'Run ID':runId,Username:username,Symbol:'XAU/USD',Outcome:'DELETED','Exit Status':'','Entry Status':'',Entry:'',SL:'',TP1:'','Realized R':''};
  const event={id:taproNativeHash_(runId+'|'+username+'|DELETE'),kind:'DELETE',row,at:Date.now(),
    title:notice?.title||'แก้ไขแล้ว · ลบแผน 3883.02',body:notice?.body||'แผน Sell 3883.02 ถูกนำออกจากประวัติและสถิติแล้ว ไม่บันทึกเป็น SL กรุณารีเฟรชข้อมูลในแอป'};
  const devices=taproNativeDevices_(PropertiesService.getScriptProperties().getProperties()).filter(d=>d.enabled&&(d.model==='ALL'||d.model===username||(d.widgetModels||[]).includes(username)));
  let accepted=0,failed=0;for(const device of devices){try{const r=taproNativeSend_(device,event,false);if(r.ok)accepted++;else failed++;}catch(_){failed++;}}
  return {devices:devices.length,accepted,failed};
}
