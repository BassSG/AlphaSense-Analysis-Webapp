/* Pure source-event rules. Loaded by Google Apps Script and tested locally. */
var TAProNativeCore = (function () {
  var fields = ['Run ID','Username','CreatedAt','UpdatedAt','Symbol','Trade Type','Entry','SL','TP1','TPMost','Planned RR','Realized R','Entry Status','Exit Status','Outcome','Entry TriggeredAt','Exit TriggeredAt','Phase'];
  function number(v) { if(v==null||String(v).trim()==='')return null;var n=Number(String(v).replace(/,/g,''));return isFinite(n)?n:null; }
  function status(r) {
    var outcome=String(r.Outcome||'').toUpperCase(),exit=String(r['Exit Status']||'').toUpperCase();
    if(outcome==='WIN'||exit==='TP1')return 'WIN';if(outcome==='LOSS'||exit==='SL')return 'LOSS';
    if(['NO_TRADE','CANCELLED','NOT_FILLED_MISSED'].indexOf(outcome)>=0||['ตกรถ','EXPIRED','CANCELLED'].indexOf(exit)>=0)return 'MISSED';
    if(r['Entry Status']==='Triggered'&&(outcome==='OPEN'||exit==='WAITING'))return 'LIVE';
    return r['Entry Status']==='Active'||r.Phase==='WAITING'?'WAIT':'REVIEW';
  }
  function plan(r) { var e=number(r.Entry),s=number(r.SL),t=number(r.TP1);return e>0&&s>0&&t>0&&(s-e)*(t-e)<0; }
  function mask(r) { var s=status(r),entered=r['Entry Status']==='Triggered'&&['LIVE','WIN','LOSS'].indexOf(s)>=0;return (plan(r)&&(s==='WAIT'||entered)||s==='MISSED'?1:0)|(entered?2:0)|(entered&&(s==='WIN'||s==='LOSS')?12:0); }
  function observe(r,previous,startedAt) {
    var old=previous==null?0:Number(previous)||0,state=status(r),current=mask(r),next=old|current,events=[];
    var created=Date.parse(String(r.CreatedAt||'').replace(' ','T')+'+07:00');
    var historical=previous==null&&(current&12)!==0&&(!isFinite(created)||created<startedAt-10000);
    if(!historical) {
      if((current&1)&&!(old&1)&&!(old&12)&&state!=='MISSED')events.push('NEW_ORDER');
      if((current&2)&&!(old&2)&&!(old&12))events.push('ENTRY');
      if((current&12)&&!(old&12))events.push(state==='WIN'?'TP':'SL');
    }
    return {mask:next,events:events};
  }
  function project(r) { var result={};fields.forEach(function(k){result[k]=r[k]==null?'':String(r[k]).trim();});return result; }
  function validKind(kind) {return ['NEW_ORDER','ENTRY','TP','SL'].indexOf(kind)>=0;}
  function closeStats(rows,current) {
    var username=String(current.Username||'').trim(),orders=Object.create(null),wins=0,losses=0,total=0,missing=0;
    rows.concat([current]).forEach(function(r){var id=String(r['Run ID']||'').trim();if(id&&String(r.Username||'').trim()===username)orders[id]=r;});
    Object.keys(orders).forEach(function(id){var r=orders[id],state=status(r);if(r['Entry Status']!=='Triggered'||['WIN','LOSS'].indexOf(state)<0)return;
      if(state==='WIN')wins++;else losses++;var realized=number(r['Realized R']);if(realized===null)missing++;else total+=realized;
    });
    return {schema:'tapro.stats.v1',scope:'USER_ALL_CLOSED',username:username,asOfRunId:String(current['Run ID']||''),wins:wins,losses:losses,closed:wins+losses,missingR:missing,totalR:missing||wins+losses===0?null:total};
  }
  return {fields:fields,mask:mask,observe:observe,project:project,status:status,validKind:validKind,closeStats:closeStats};
})();
