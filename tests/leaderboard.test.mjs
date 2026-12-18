import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { localWorker, origin } from './local-worker.mjs';
import { leaderboard, newCard } from '../src/leaderboard.mjs';
import { scoreSeries, validAlias } from '../src/scorecard.mjs';

const first = '1'.repeat(32);
const other = '2'.repeat(32);
const card = { athlete: 'custom', alias: 'Stjärna', level: 0, scores: [283, 269, 245, 220] };
const empty = { alias: null, boards: [[], [], [], [], []] };

test('tävlingspoäng ger högst 240 för tajming och 60 för snabbhet på Svår', () => {
  const perfect = [{ score: 100 }, { score: 100 }];
  const mixed = [{ score: 80 }, { score: 95 }, { score: 92 }, { score: 93 }];
  assert.deepEqual(scoreSeries(perfect), { timing: 300, speed: 0, total: 300 });
  assert.deepEqual(scoreSeries(mixed), { timing: 270, speed: 0, total: 270 });
  for (const [seconds, speed] of [[0, 60], [0.5, 60], [0.75, 50], [1, 40], [1.5, 20], [1.95, 2]]) {
    for (const count of [2, 5, 9]) {
      assert.deepEqual(scoreSeries(perfect, Array(count).fill(seconds)), { timing: 240, speed, total: 240 + speed });
    }
  }
  // Cap each answer before averaging. A very early tap cannot offset a late one.
  assert.deepEqual(scoreSeries(mixed, [0.1, 0.5, 1, 1.5, 1.9]), { timing: 216, speed: 37, total: 253 });
  assert.deepEqual(scoreSeries(perfect, [0.12, 2]), { timing: 0, speed: 0, total: 0 });
});

function service(t, options) {
  const worker = localWorker(options);
  t.after(() => worker.dispose());
  const fetch = (key, data, method = data ? 'POST' : 'GET', level = 0, headers = {}) =>
    worker.dispatchFetch('https://lists.example/v1/results?level=' + level, {
      method,
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        ...(key && { Authorization: 'Bearer ' + key }),
        ...headers,
      },
      body: typeof data === 'string' ? data : JSON.stringify(data),
    });
  return { fetch, worker };
}

test('varje tävling får fem placeringar på sin nivå, även vid lika eller lägre poäng', async (t) => {
  const { fetch } = service(t);
  const post = (body) => fetch(first, body).then((r) => r.json());
  assert.deepEqual(await (await fetch()).json(), empty);
  const result = await post({ ...card, total: 1200 });
  assert.equal(result.alias, card.alias);
  assert.deepEqual(result.boards.map(([r]) => r.score), [283, 269, 245, 220, 1017]);
  const next = { ...card, ...newCard(0, [249, 298, 259, 274]) };
  await Promise.all([post(next), post({ ...card, ...newCard(0, next.scores) }), post(next)]);
  const final = await post({ ...card, scores: [0, 0, 0, 0] });
  assert.deepEqual(final.boards.map((board) => board.map((r) => r.score)), [
    [283, 249, 249, 0], [298, 298, 269, 0], [259, 259, 245, 0], [274, 274, 220, 0], [1080, 1080, 1017, 0],
  ]);
  assert.deepEqual(final.boards[4].map((r) => r.place), [1, 1, 3, 4]);
  assert.ok(final.boards.flat().every((r) => r.mine && r.alias === card.alias));
  assert.ok(final.boards.every((b) => b.filter((r) => r.attempt === next.attempt).length === 1));
  assert.deepEqual(await post({ ...next, scores: [300, 300, 300, 300] }), final);
  assert.deepEqual(await (await fetch(first, undefined, 'GET', 1)).json(), { ...empty, alias: card.alias });
  await post({ ...card, level: 2, scores: [300, 300, 300, 300] });
  assert.deepEqual(await (await fetch(first)).json(), final);
  assert.equal((await (await fetch(first, undefined, 'GET', 2)).json()).boards[4][0].score, 1200);
});

test('delad placering, rätt spelare markeras och inga nycklar visas', async (t) => {
  const { fetch } = service(t);
  await fetch(first, card);
  await fetch(other, { ...card, alias: 'Fjäril' });
  await fetch('3'.repeat(32), { ...card, alias: 'Sol', scores: [256, 258, 0, 300] });
  const result = await (await fetch(first)).json();
  assert.deepEqual(result.boards[4].map((r) => [r.alias, r.place, r.mine]),
    [['Fjäril', 1, false], ['Stjärna', 1, true], ['Sol', 3, false]]);
  assert.equal(result.boards[3][0].alias, 'Sol');
  const publicView = await (await fetch()).json();
  assert.equal(publicView.alias, null);
  assert.ok(publicView.boards.flat().every((r) => !r.mine));
  assert.deepEqual(Object.keys(publicView.boards[0][0]).sort(), ['alias', 'mine', 'place', 'score']);
  assert.ok(!JSON.stringify(publicView).includes(first));
});

test('samma smeknamn på två enheter, bara egna resultat byter namn och raderas', async (t) => {
  const { fetch } = service(t);
  const same = { ...card, attempt: 'a'.repeat(32) };
  await fetch(first, same);
  await fetch(first, card);
  assert.equal((await fetch(other, same)).status, 200);
  const shared = await (await fetch(first)).json();
  assert.ok(shared.boards.every((b) => b.length === 3 && b.every((r) => r.alias === card.alias)));
  assert.ok(shared.boards.every((b) => b.filter((r) => r.mine).length === 2));
  assert.ok(shared.boards.flat().every((r) => r.mine === ('attempt' in r)));
  assert.equal((await fetch(other, { alias: 'STJÄRNA' }, 'PATCH')).status, 200);
  assert.equal((await fetch(first, { alias: 'Snö' }, 'PATCH')).status, 200);
  await fetch(first, { ...card, level: 2 });
  assert.deepEqual((await (await fetch(other)).json()).boards[0].map((r) => r.alias), ['Snö', 'Snö', 'STJÄRNA']);
  assert.equal((await (await fetch(first, undefined, 'GET', 2)).json()).boards[4][0].alias, 'Snö');
  assert.equal((await fetch(first, undefined, 'DELETE')).status, 200);
  assert.deepEqual(await (await fetch(first, undefined, 'GET', 2)).json(), empty);
  assert.deepEqual((await (await fetch(other)).json()).boards[4].map((r) => r.alias), ['STJÄRNA']);
});

test('gamla grenrekord och den sparade totalen följer med exakt en gång vid uppgradering', async (t) => {
  const { fetch, worker } = service(t, { unsafeInspectDurableObjects: true });
  const object = ['', 'Rankings', { name: 'gympa-v1' }];
  const sql = await worker.unsafeGetDurableObjectStorage(...object);
  const id = createHash('sha256').update(first).digest('hex');
  await sql.exec(`
    DROP TABLE results;
    DROP TABLE profiles;
    CREATE TABLE players (id TEXT PRIMARY KEY, alias TEXT NOT NULL, folded TEXT NOT NULL UNIQUE);
    CREATE TABLE records (
      player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      level INTEGER NOT NULL, event INTEGER NOT NULL, score INTEGER NOT NULL,
      PRIMARY KEY (level, event, player)
    );
    INSERT INTO players VALUES ('${id}', 'Stjärna', 'stjärna');
    INSERT INTO records VALUES
      ('${id}',0,0,300), ('${id}',0,1,290), ('${id}',0,2,288), ('${id}',0,3,277),
      ('${id}',0,4,1050), ('${id}',1,4,968);
  `);
  await worker.unsafeEvictDurableObject(...object);
  const old = await (await fetch(first)).json();
  assert.deepEqual(old.boards.map(([r]) => r.score), [300, 290, 288, 277, 1050]);
  assert.ok(old.boards.flat().every((r) => r.mine && r.alias === 'Stjärna'));
  await fetch(first, card);
  await fetch(other, card);
  await worker.unsafeEvictDurableObject(...object);
  assert.deepEqual((await (await fetch(first)).json()).boards[4].map((r) => r.score), [1050, 1017, 1017]);
  assert.equal((await (await fetch(first, undefined, 'GET', 1)).json()).boards[4][0].score, 968);
  await fetch(first, undefined, 'DELETE');
  assert.deepEqual((await (await fetch(other)).json()).boards[4].map((r) => r.score), [1017]);
});

test('ingen delpoäng, otillåten nivå, förvald gymnast eller olämplig namnform sparas', async (t) => {
  const { fetch } = service(t);
  for (const change of [
    { attempt: null }, { attempt: 'x' }, { attempt: 123 },
    { athlete: 'Mira' }, { athlete: undefined }, { level: -1 }, { level: 3 }, { level: '1' },
    { scores: [] }, { scores: [250, 230] }, { scores: [0, 0, 0, 0, 0] },
    { scores: [301, 0, 0, 0] }, { scores: [0, -1, 0, 0] }, { scores: [0, 0, '300', 0] },
    { scores: [0, 0, null, 0] }, { scores: [0.1, 0, 0, 0] }, { scores: null },
    ...['', 'leo', 'MiRa', 'AYLA', 'Förnamn Efternamn', '00123456789', 'x@y.se', '<img>', 'M'.repeat(17)].map((alias) => ({ alias })),
  ]) {
    assert.equal((await fetch(first, { ...card, ...change })).status, 400, JSON.stringify(change));
  }
  assert.ok(validAlias('Åskan23'));
  assert.equal((await fetch(first, '{')).status, 400);
  assert.equal((await fetch(first, '1'.repeat(1025))).status, 413);
  assert.equal((await fetch(first, card, 'POST', 0, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await fetch(undefined, card)).status, 401);
  assert.equal((await fetch('bad', undefined, 'DELETE')).status, 401);
  assert.equal((await fetch(undefined, undefined, 'GET', 3)).status, 400);
  assert.deepEqual(await (await fetch()).json(), empty);
});

test('tillåt bara spelets webbplats i webbläsaren och begränsa täta skrivningar', async (t) => {
  const { fetch } = service(t, { ratelimits: { WRITES: { namespace_id: '31826', simple: { limit: 1, period: 60 } } } });
  assert.equal((await fetch(first, card, 'POST', 0, { Origin: 'https://other.invalid' })).status, 403);
  const preflight = await fetch(undefined, undefined, 'OPTIONS');
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  assert.equal((await fetch(first, card)).status, 200);
  assert.equal((await fetch(first, card)).status, 429);
  const read = await fetch();
  assert.equal(read.status, 200);
  assert.equal(read.headers.get('Cache-Control'), 'no-store');
});

function savedLists(t, initial) {
  let saved = JSON.stringify(initial);
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: () => saved, setItem: (_, value) => { saved = value; } },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  return () => JSON.parse(saved);
}

test('lokala topplistor behåller varje hel tävling och ger delad plats även efter omladdning', async (t) => {
  savedLists(t, { local: [null, {}, card] });
  const scores = leaderboard('');
  await scores.record(newCard(0, card.scores), false);
  await scores.record(newCard(0, [250, 300, 0, 0]), false);
  await scores.record(newCard(0, [200]), false);
  await scores.record(newCard(1, [300, 300, 300, 300]), false);
  const boards = await leaderboard('').read(0, card.alias);
  assert.deepEqual(boards[4].map((r) => [r.score, r.place]), [[1017, 1], [1017, 1], [550, 3]]);
  assert.deepEqual(boards[1].map((r) => [r.score, r.place]), [[300, 1], [269, 2], [269, 2]]);
  assert.ok(boards.every((b) => b.length === 3 && b.every((r) => r.mine && r.alias === card.alias)));
});

test('kön överlever tappat svar och omladdning utan dubbletter eller förlorade tävlingar', async (t) => {
  const { worker } = service(t);
  const endpoint = (await worker.ready).origin + '/v1/results';
  const saved = savedLists(t, { key: first, alias: card.alias, pending: [null, {}, card] });
  const scores = leaderboard(endpoint);
  const original = globalThis.fetch;
  let delivered = false;
  const offline = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (!delivered) {
      // The service saves this legacy card, but the client never receives the reply.
      const response = await original(url, options);
      delivered = true;
      await response.body.cancel();
    }
    throw new Error('offline');
  });
  await scores.sync();
  const [submitted] = saved().pending;
  assert.match(submitted.attempt, /^[a-f0-9]{32}$/);
  assert.equal((await (await original(endpoint + '?level=0')).json()).boards[4].length, 1);
  for (let i = 0; i < 8; i++) await scores.record(newCard(0, [100, 0, 0, 0]), true);
  await scores.record(newCard(0, [300, 300, 300, 300]), false);
  assert.equal(scores.pending, 9);
  offline.mock.restore();
  const reloaded = leaderboard(endpoint);
  const boards = await reloaded.read(0, card.alias);
  assert.equal(reloaded.pending, 0);
  assert.deepEqual(saved().pending, []);
  assert.ok(boards.every((b) => b.length === 9 && new Set(b.map((r) => r.attempt)).size === 9));
  assert.equal(boards[4][0].attempt, submitted.attempt);
  assert.deepEqual(boards[4].map((r) => r.score), [1017, ...Array(8).fill(100)]);
});

test('samma namn kan fylla topplistan och alla egna placeringar syns även utanför de första hundra', async (t) => {
  const { fetch } = service(t, { ratelimits: { WRITES: { namespace_id: '31826', simple: { limit: 150, period: 60 } } } });
  for (let n = 0; n < 100; n++) {
    const r = await fetch(other, { ...card, attempt: n.toString(16).padStart(32, '0') });
    assert.equal(r.status, 200);
    await r.body.cancel();
  }
  const lower = { ...card, scores: [223, 210, 218, 0] };
  await fetch(first, lower);
  const personal = await (await fetch(first, lower)).json();
  assert.ok(personal.boards.every((rows) => rows.length === 102 && rows.slice(100).every((r) => r.place === 101 && r.mine)));
  const visitor = await (await fetch()).json();
  assert.ok(visitor.boards.every((rows) => rows.length === 100 && rows.every((row) => row.place === 1)));
});
