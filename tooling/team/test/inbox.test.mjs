import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tempDir, exampleConfig } from './helpers.mjs';
import { TeamStore } from '../lib/store.mjs';
import { createTeamState, addInitialMembers } from '../lib/team.mjs';
import { writeEvent } from '../lib/outbox.mjs';
import { register, loadDelivery } from '../lib/sender.mjs';
import { main } from '../cli.mjs';

test('PM can read and explicitly receive queued outbox events without pane delivery', () => tempDir(async dir => {
  const teamDir = path.join(dir, 'team');
  const store = new TeamStore(teamDir);
  store.create(createTeamState(exampleConfig(), { teamId: 'team-inbox', taskName: 'inbox', cwd: dir }));
  store.update(s => { addInitialMembers(s, ['SA1']); });
  const status = await main(['status', '--team-dir', teamDir]);
  assert.equal(status.pmLaunchIssue.code, 'PM_LAUNCH_INCOMPLETE');
  assert.equal(status.pmLaunchIssue.step, 'planned');
  const event = writeEvent(teamDir, 'team-inbox', 'SA1-1', { eventId: 'ev-inbox-001', type: 'completed', summary: '完成設計' });
  register(teamDir, [{ id: event.eventId, kind: 'event', memberId: 'SA1-1', type: 'completed', to: 'pm' }], new Date().toISOString());
  const inbox = await main(['inbox', '--team-dir', teamDir]);
  assert.equal(inbox.pending.length, 1);
  assert.equal(inbox.pending[0].summary, '完成設計');
  assert.equal(inbox.pending[0].delivery, 'queued');
  const ordinary = await main(['ack', '--team-dir', teamDir, '--events', event.eventId]);
  assert.deepEqual(ordinary.needsInbox, [event.eventId]);
  assert.equal(loadDelivery(teamDir).records[event.eventId].state, 'queued');
  const manual = await main(['ack', '--team-dir', teamDir, '--events', event.eventId, '--via-inbox']);
  assert.deepEqual(manual.received, [event.eventId]);
  const record = loadDelivery(teamDir).records[event.eventId];
  assert.equal(record.state, 'received');
  assert.equal(record.receivedVia, 'inbox');
  assert.equal(record.sentAt, undefined, 'manual reading does not pretend a pane send occurred');
  assert.equal((await main(['inbox', '--team-dir', teamDir])).pending.length, 0);
}));

test('inbox receipt refuses a non-PM message and a fabricated delivery record', () => tempDir(async dir => {
  const teamDir = path.join(dir, 'team');
  const store = new TeamStore(teamDir);
  store.create(createTeamState(exampleConfig(), { teamId: 'team-inbox', taskName: 'inbox', cwd: dir }));
  store.update(s => { addInitialMembers(s, ['SA1', 'SA2']); });
  const event = writeEvent(teamDir, 'team-inbox', 'SA1-1', { eventId: 'ev-inbox-002', type: 'message', to: 'SA2-1', summary: '給 SA2' });
  register(teamDir, [{ id: event.eventId, kind: 'event', memberId: 'SA1-1', type: 'message', to: 'SA2-1' }], new Date().toISOString());
  assert.equal((await main(['inbox', '--team-dir', teamDir])).pending.length, 0);
  const result = await main(['ack', '--team-dir', teamDir, '--events', event.eventId, '--via-inbox']);
  assert.deepEqual(result.needsInbox, [event.eventId]);
  assert.equal(loadDelivery(teamDir).records[event.eventId].state, 'queued');
}));

test('PM can receive an event saved while the watcher is down; heartbeat remains local', () => tempDir(async dir => {
  const teamDir = path.join(dir, 'team');
  const store = new TeamStore(teamDir);
  store.create(createTeamState(exampleConfig(), { teamId: 'team-inbox', taskName: 'inbox', cwd: dir }));
  store.update(s => { addInitialMembers(s, ['SA1']); });
  writeEvent(teamDir, 'team-inbox', 'SA1-1', { eventId: 'ev-inbox-offline', type: 'blocked', summary: '需要協助' });
  writeEvent(teamDir, 'team-inbox', 'SA1-1', { eventId: 'ev-inbox-heartbeat', type: 'heartbeat', summary: '仍在工作' });
  const inbox = await main(['inbox', '--team-dir', teamDir]);
  assert.deepEqual(inbox.pending.map(e => e.eventId), ['ev-inbox-offline']);
  assert.equal(inbox.pending[0].delivery, 'unregistered');
  const receipt = await main(['ack', '--team-dir', teamDir, '--events', 'ev-inbox-offline', '--via-inbox']);
  assert.deepEqual(receipt.received, ['ev-inbox-offline']);
  assert.equal(loadDelivery(teamDir).records['ev-inbox-offline'].receivedVia, 'inbox');
  assert.equal(loadDelivery(teamDir).records['ev-inbox-heartbeat'], undefined);
}));
