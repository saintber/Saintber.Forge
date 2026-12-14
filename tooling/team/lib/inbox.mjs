// Durable PM inbox. Reading this does not submit a prompt or claim delivery.
import { scanOutboxes } from './outbox.mjs';
import { loadDelivery } from './sender.mjs';
import { currentPm } from './team.mjs';

export function readPmInbox(teamDir, state) {
  const pm = currentPm(state);
  const { events, invalid } = scanOutboxes(teamDir, { teamId: state.teamId, members: state.members });
  const records = loadDelivery(teamDir).records;
  const pending = events.filter(event => {
    if (event.type === 'heartbeat') return false; // local-only telemetry, never a PM message
    const to = event.type === 'message' ? event.to : 'pm';
    if (to !== 'pm' && to !== pm?.memberId) return false;
    return records[event.eventId]?.state !== 'received';
  }).map(event => {
    const record = records[event.eventId];
    return { eventId: event.eventId, memberId: event.memberId, type: event.type,
      to: event.type === 'message' ? event.to : 'pm',
      taskId: event.taskId ?? null, summary: event.summary, paths: event.paths ?? [],
      createdAt: event.createdAt, delivery: record?.state ?? 'unregistered',
      receivedByController: record?.receivedByController ?? null, sentAt: record?.sentAt ?? null };
  });
  return { pm: pm?.memberId ?? null, pending, invalid,
    note: '此命令只讀持久 outbox；pending 不代表 pane 已收到。逐筆閱讀後，用 ack --via-inbox --events <id...> 確認。' };
}
