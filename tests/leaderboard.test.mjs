import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localWorker, origin } from './local-worker.mjs';
import { bestCards, points, scoreSeries, validAlias } from '../src/scorecard.mjs';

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
  return (key, data, method = data ? 'POST' : 'GET', level = 0, headers = {}) =>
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
}

test('fem listor med personbästa per nivå och summan från en enda tävling', async (t) => {
  const fetch = service(t);
  const post = (body) => fetch(first, body).then((r) => r.json());
  assert.deepEqual(await (await fetch()).json(), empty);
  const result = await post({ ...card, total: 1200 });
  assert.equal(result.alias, card.alias);
  assert.deepEqual(result.boards.map(([r]) => r.score), [283, 269, 245, 220, 1017]);
  const next = { ...card, scores: [249, 298, 259, 274] };
  await Promise.all([post(next), post({ ...card, scores: [300, 240, 0, 0] }), post(next)]);
  const final = await post({ ...card, scores: [0, 0, 0, 0] });
  assert.deepEqual(final.boards.map(([r]) => r.score), [300, 298, 259, 274, 1080]);
  assert.ok(final.boards.every((b) => b.length === 1 && b[0].mine));
  assert.deepEqual(await (await fetch(first, undefined, 'GET', 1)).json(), { ...empty, alias: card.alias });
  await post({ ...card, level: 2, scores: [300, 300, 300, 300] });
  assert.deepEqual(await (await fetch(first)).json(), final);
  assert.equal((await (await fetch(first, undefined, 'GET', 2)).json()).boards[4][0].score, 1200);
});

test('delad placering, rätt spelare markeras, inga nycklar visas och bara egna rekord raderas', async (t) => {
  const fetch = service(t);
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
  assert.equal((await fetch('4'.repeat(32), { ...card, alias: 'STJÄRNA' })).status, 409);
  assert.equal((await fetch(other, { alias: 'STJÄRNA' }, 'PATCH')).status, 409);
  assert.equal((await fetch(first, { alias: 'Snö' }, 'PATCH')).status, 200);
  await fetch(first, { ...card, level: 2 });
  assert.equal((await (await fetch(other)).json()).boards[0][1].alias, 'Snö');
  assert.equal((await fetch(first, undefined, 'DELETE')).status, 200);
  assert.deepEqual(await (await fetch(first, undefined, 'GET', 2)).json(), empty);
  assert.deepEqual((await (await fetch(other)).json()).boards[4].map((r) => r.alias), ['Fjäril', 'Sol']);
});

test('ingen delpoäng, otillåten nivå, förvald gymnast eller olämplig namnform sparas', async (t) => {
  const fetch = service(t);
  for (const change of [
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
  const fetch = service(t, { ratelimits: { WRITES: { namespace_id: '31826', simple: { limit: 1, period: 60 } } } });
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

test('vid nätavbrott sparas endast riktiga tävlingar som behövs för något rekord', () => {
  const cards = Array.from({ length: 60 }, (_, i) => ({
    ...card, level: i % 3, scores: [300 - i, 210 + i, 220 + i % 17, 211 + i % 13],
  }));
  const kept = bestCards([null, {}, ...cards]);
  assert.ok(kept.length <= 15);
  assert.ok(kept.every((entry) => cards.includes(entry)));
  for (let level = 0; level < 3; level++) {
    const best = (entries) => [0, 1, 2, 3, 4].map((column) =>
      Math.max(...entries.filter((c) => c.level === level).map((c) => points(c.scores)[column])));
    assert.deepEqual(best(kept), best(cards));
  }
});

test('den egna placeringen visas också utanför de första hundra raderna', async (t) => {
  const fetch = service(t, { ratelimits: { WRITES: { namespace_id: '31826', simple: { limit: 150, period: 60 } } } });
  for (let n = 0; n < 100; n++) {
    const key = n.toString(16).padStart(32, '0');
    const r = await fetch(key, { ...card, alias: 'Stjärna' + n });
    assert.equal(r.status, 200);
    await r.body.cancel();
  }
  const personal = await (await fetch(first, { ...card, scores: [223, 210, 218, 0] })).json();
  assert.ok(personal.boards.every((rows) => rows.length === 101 && rows.at(-1).place === 101 && rows.at(-1).mine));
  const visitor = await (await fetch()).json();
  assert.ok(visitor.boards.every((rows) => rows.length === 100 && rows.every((row) => row.place === 1)));
});
