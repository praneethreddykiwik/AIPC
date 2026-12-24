import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { Person } from './help.ts';

test('accessibility: public pages, first half', async () => { const p = new Person(); assert.deepEqual(await check(['/', '/help', '/help/starting-a-home-business-in-telangana', '/chapters', '/chapters/hyderabad', '/chapters?state=Goa', '/chapters?state=Telangana&district=Hyderabad', '/story', '/respect', '/leaders', '/updates', '/about'].map(u => [p, u])), []) });
