import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { Person } from './help.ts';

test('accessibility: public pages, second half', async () => { const p = new Person(); assert.deepEqual(await check(['/contact', '/gallery', '/search?q=rent', '/join', '/ask', '/complaints', '/signin', '/signin/backup', '/privacy', '/terms', '/accessibility', '/schemes', '/professions', '/professions/lawyer'].map(u => [p, u])), []) });
