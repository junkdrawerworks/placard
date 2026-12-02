import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLLS, look } from '../js/attention.js';
import { SAMPLE } from '../js/starter.js';

// Switchboard's read(coll): the collection's records as the ledger lists them, deleted ones left out.
const reader = data => coll => (data[coll] || []).filter(d => !d._deleted);
const data = Object.fromEntries(COLLS.map(c => [c, SAMPLE['placard.' + c]]));
const nov = new Date(2026, 10, 26, 15, 30);

test('reads the manual and the reports', () => {
  assert.deepEqual(COLLS, ['site', 'reports']);
});

test('Needs a look: the new reports, then the jobs due, in the slip\'s words', () => {
  assert.deepEqual(look(reader(data), nov), [{ text: 'Rental: 1 new report', href: '#/reports' },
    { text: 'Rental: Air handler, upstairs - filter change due', href: '#air-handler-up' }]);
  assert.deepEqual(look(reader(data), new Date(2026, 10, 1)), [{ text: 'Rental: 1 new report', href: '#/reports' }], 'the filter change comes due on Nov 2');
});

test('reports counted as the Reports screen\'s cards: the same words sent twice are one, a handled one is none', () => {
  const r = (id, at, text, more = {}) => ({ id, system: 'water-heater', text, at, status: 'new', ...more });
  const reports = [r('a', '2026-11-25T10:00:00Z', 'Drip'), r('b', '2026-11-25T10:05:00Z', 'Drip'), r('c', '2026-11-24T09:00:00Z', 'No heat'),
    r('d', '2026-11-20T09:00:00Z', 'Fixed now', { status: 'handled', handledAt: 1 }), r('e', '2026-11-26T09:00:00Z', 'Gone', { _deleted: true })];
  assert.deepEqual(look(reader({ reports }), nov), [{ text: 'Rental: 2 new reports', href: '#/reports' }]);
});

test('several jobs due: the longest overdue first, on the owner\'s list; the front page and a sent-on sticker aren\'t pages', () => {
  const site = [{ id: 'house', task: 'x', every: 1, lastDone: '2026-01-01' }, { id: 'old-heater', to: 'water-heater', task: 'x', every: 1, lastDone: '2026-01-01' },
    { id: 'water-heater', name: 'Water heater', task: 'Flush', every: 12, lastDone: '2025-11-01' }, { id: 'crawl-space', every: 6, lastDone: '2026-04-30' },
    { id: 'furnace', name: 'Furnace', task: 'HVAC service', every: 12, lastDone: '2025-12-15' }];
  assert.deepEqual(look(reader({ site }), nov), [{ text: 'Rental: Crawl space due; Water heater - flush due', href: '#/owner' }]);
  assert.deepEqual(look(reader({}), nov), []);
});

test('Find anything: every page in the manual\'s order, by name and where it is', async () => {
  const { things } = await import('../js/attention.js');
  const { found } = await import('../js/kit/find.js');
  const all = things(reader(data));
  assert.deepEqual(all.map(t => t.href), ['#water-shutoff', '#water-heater', '#panel-main', '#air-handler-up', '#smoke-co']);
  assert.deepEqual(all[1], { name: 'Water heater', where: 'Basement, beside the furnace room door.', href: '#water-heater', texts: ['Water heater', 'Basement, beside the furnace room door.'] });
  const hits = q => all.filter(t => found(q, ...t.texts)).map(t => t.href);
  assert.deepEqual(hits('basement'), ['#water-shutoff', '#water-heater', '#smoke-co']);
  assert.deepEqual(hits('attic'), ['#air-handler-up']);
  const site = [{ id: 'house', title: 'Sample house' }, { id: 'crawl-space', kind: 'other' }, { id: 'old', to: 'crawl-space' }];
  assert.deepEqual(things(reader({ site })), [{ name: 'Crawl space', where: 'Everything else', href: '#crawl-space', texts: ['Crawl space', undefined] }],
    'a page with no name or place goes by its id and its group; the front page and a sent-on sticker aren\'t pages');
});

test('Check a tag: a page\'s sticker names the page; the front page\'s the manual; a sent-on sticker the page it lands on', async () => {
  const { tags } = await import('../js/attention.js');
  const t = tags(reader(data));
  assert.deepEqual(t['water-heater'], { name: 'Water heater', where: 'Basement, beside the furnace room door.' });
  assert.deepEqual(t.house, { name: 'House manual', where: 'Front page' });
  assert.deepEqual(t.home, t.house);
  const site = [{ id: 'furnace', name: 'Furnace', where: 'Basement' }, { id: 'old-furnace', to: 'furnace' }, { id: 'older', to: 'old-furnace' },
    { id: 'loop-a', to: 'loop-b' }, { id: 'loop-b', to: 'loop-a' }, { id: 'nowhere', to: 'gone' }];
  const s = tags(reader({ site }));
  assert.deepEqual([s['old-furnace'], s.older], [s.furnace, s.furnace]);
  assert.deepEqual([s['loop-a'], s.nowhere, s.gone], [undefined, undefined, undefined]);
  assert.deepEqual(s.house, { name: 'House manual', where: 'Front page' });
  assert.deepEqual(tags(reader({})), {}, 'no manual yet: no sticker is set up');
  // sent on to an id that's no page but is a name every object has: not set up, as Placard says, not 'Object'
  const odd = tags(reader({ site: [{ id: 'furnace', name: 'Furnace' }, { id: 'old-boiler', to: 'constructor' }, { id: 'old-tank', to: 'toString' }] }));
  assert.deepEqual([odd['old-boiler'], odd['old-tank']], [undefined, undefined]);
});
