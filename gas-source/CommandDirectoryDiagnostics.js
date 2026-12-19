// Owner-run diagnostic. Logs counts and command metadata without contacting any service.
function diagnoseCommandDirectory() {
  const all = PropertiesService.getScriptProperties().getProperties();
  const now = Math.floor(Date.now() / 1000);
  const stats = {nowUtc:new Date(now * 1000).toISOString(),entries:0,acks:0,
    storedBytes:0,malformed:0,byAction:{},pendingErrors:{}};
  const ackByCommand = new Map();
  const prefix = 'C2P_OUT_';
  for (const [key,raw] of Object.entries(all)) {
    // Apps Script quotas count bytes. This reports one aggregate and no property values.
    stats.storedBytes += Utilities.newBlob(key + raw).getBytes().length;
    if (!key.startsWith('C2P_ACK_')) continue;
    stats.acks++;
    try {
      const ack = JSON.parse(raw);
      if (!ackByCommand.has(ack.runKey)) ackByCommand.set(ack.runKey, {});
      ackByCommand.get(ack.runKey)[ack.consumer] = ack.eventId;
    } catch (err) { stats.malformed++; }
  }
  for (const [key,raw] of Object.entries(all)) {
    if (!key.startsWith(prefix)) continue;
    stats.entries++;
    try {
      const record = JSON.parse(raw), command = record.command;
      const lane = stats.byAction[command.action] || {total:0,delivered:0,acked:0,allAcked:0,expired:0,older7d:0,older14d:0,oldestAgeDays:0};
      const age = (now - command.publishedAt) / 86400;
      const consumers = Object.keys(record.consumers || {});
      const acks = ackByCommand.get(key) || {};
      lane.total++;
      if (record.deliveredAt) lane.delivered++;
      if (record.acknowledgedAt) lane.acked++;
      if (consumers.length && consumers.every(name => acks[name] === command.eventId)) lane.allAcked++;
      if (command.expiresAt <= now) lane.expired++;
      if (age >= 7) lane.older7d++;
      if (age >= 14) lane.older14d++;
      lane.oldestAgeDays = Math.max(lane.oldestAgeDays, Math.floor(age));
      stats.byAction[command.action] = lane;
      if (!record.deliveredAt && typeof record.lastError==='string') {
        const code=record.lastError;
        stats.pendingErrors[code]=(stats.pendingErrors[code]||0)+1;
      }
    } catch (err) { stats.malformed++; }
  }
  console.log('COMMAND_DIRECTORY ' + JSON.stringify(stats));
  return stats;
}
