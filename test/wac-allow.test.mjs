import assert from 'node:assert/strict';
import test from 'node:test';
import { reportedWriteAccess } from '@muze-labs/solid-app-data/wac-allow.mjs';

for (const [label, header, add, replace] of [
  ['missing', null, null, null],
  ['malformed', 'user="write", public=read', null, null],
  ['write for the user', 'user="read write"', true, true],
  ['read for the user', 'user="read", public=""', false, false],
  ['write for the public', 'public="read write"', true, true],
  ['read for the public', 'public="read"', null, null],
  ['append for the user', 'user="read append"', true, false],
  ['public append, user read', 'user="read", public="append"', true, false],
  ['unknown grants', 'group="write", user="read unknown-mode"', false, false],
  ['empty grant', 'user="  "', false, false]
]) {
  test('WAC-Allow reports separate add and replace access for ' + label, () => {
    assert.equal(reportedWriteAccess(header, 'add-member'), add);
    assert.equal(reportedWriteAccess(header, 'replace'), replace);
  });
}
