import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, firefox } from 'playwright';
import { localWorker } from './local-worker.mjs';
import {
  vaultShapes,
  allowedTwists,
  describe,
  bounceGroup,
  bounceGroups,
  twistLabels,
} from '../src/program.mjs';
import { courses } from '../src/rounds.mjs';

const engine = process.env.ENGINE || 'chromium';
const file = process.env.GAME_FILE || 'index.html';
const url = new URL('../' + file, import.meta.url).href;
let browser;
before(async () => {
  // Use the Mac's normal hardware backend instead of emulating every
  // WebGL draw on the CPU. The canvas-only test still forces its fallback.
  const metal = engine === 'chromium' && process.platform === 'darwin' && !process.env.SOFTWARE;
  browser = await { chromium, webkit, firefox }[engine].launch(
    metal ? { args: ['--enable-gpu', '--use-angle=metal'] } : {}
  );
});
after(async () => {
  await browser?.close();
});

// Drive animation frames at a fixed 20 Hz. This tests the real user
// interface on slow and fast machines, even for the minified offline build.
async function openGame(t, width = 938, height = 560, touch = false, init, reducedMotion = 'reduce', server) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: touch,
    reducedMotion,
  });
  // SwiftShader may still be drawing many simulated frames when the next
  // locator runs in headless Chromium. In-game deadlines use advance(), not
  // this wall-clock limit for the browser to answer a Playwright command.
  page.setDefaultTimeout(engine === 'chromium' ? 20000 : 8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const api = (path) => server && path.startsWith(server + '/v1/results');
  page.on('console', (m) => {
    if (m.type() === 'error' && !api(m.location().url)) errors.push(m.text().slice(0, 200));
  });
  page.on('requestfailed', (r) => {
    if (!api(r.url())) errors.push('Failed ' + r.url().slice(0, 100));
  });
  page.on('request', (r) => {
    if (server && (r.url() === server + '/' || api(r.url()))) return;
    if (/^https?:/.test(r.url())) errors.push('Extern anslutning till ' + r.url().split('/')[2]);
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.addInitScript(() => {
    // Keep sound controls, scheduling and the native media clock testable
    // without sending a burst of accelerated game sounds to the speakers.
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...args) {
      if (target === this.context.destination) return target;
      return connect.call(this, target, ...args);
    };
    document.addEventListener('DOMContentLoaded', () => {
      for (const media of document.querySelectorAll('audio,video')) media.volume = 0;
    });
    let clock = 5000,
      id = 0;
    const queue = new Map();
    window.requestAnimationFrame = (callback) => {
      queue.set(++id, callback);
      return id;
    };
    window.cancelAnimationFrame = (handle) => queue.delete(handle);
    window.frameTime = () => clock;
    window.advance = (ms, selector, interval = 50) => {
      for (let elapsed = 0; elapsed < ms; elapsed += interval) {
        if (selector && document.querySelector(selector)) break;
        clock += Math.min(interval, ms - elapsed);
        const snapshot = [...queue.values()];
        queue.clear();
        snapshot.forEach((frame) => frame(clock));
      }
      return document.querySelector('#arena').dataset.phase;
    };
  });
  if (init) await page.addInitScript(init);
  if (server) {
    // Serve only the built HTML here. All API requests go to real workerd
    // with an isolated, in-memory SQLite database, never to the live lists.
    await page.route(server + '/', (route) => route.fulfill({
      path: fileURLToPath(new URL('../Gympastjarnan.html', import.meta.url)),
    }));
  }
  await page.goto(server || url);
  await page.evaluate(() => window.Gymnast.ready);
  assert.deepEqual(await page.locator('audio').evaluateAll((nodes) => nodes.map((a) => a.volume)), [0, 0]);
  return page;
}
const current = (p) => p.locator('#arena').getAttribute('data-phase');
const stars = (p) => p.locator('.branch .earned').count();
const skip = (p, ms, interval) => p.evaluate(([ms, interval]) => window.advance(ms, null, interval), [ms, interval]);
async function until(p, selector, limit = 6200) {
  const phase = await p.evaluate(([ms, s]) => window.advance(ms, s), [limit, selector]);
  assert.ok(await p.locator(selector).count(), selector + ' saknas i ' + phase);
}
const phase = (p, label, limit) => until(p, '#arena[data-phase="' + label + '"]', limit);
async function branch(p, index, level = 0, touch = false, mode = 'plan') {
  const action = touch ? 'tap' : 'click';
  await p.locator('.event').nth(index)[action]();
  assert.equal(await current(p), 'ready');
  if (index !== 2) await p.locator('[data-mode="' + mode + '"]')[action]();
  await p.locator('[data-level]').nth(level)[action]();
}
async function start(p, index, level = 0, touch = false, mode = 'plan') {
  await branch(p, index, level, touch, mode);
  await p.locator('#start')[touch ? 'tap' : 'click']();
}
async function timeAction(p, label, touch = false) {
  await until(p, '#now.hit-zone:enabled');
  assert.match(await p.locator('#now').textContent(), new RegExp(label));
  if (touch) await p.tap('#now');
  else await p.keyboard.press('Space');
  assert.ok(await p.locator('#now.success').count());
}
async function pick(p, label, touch = false) {
  await until(p, '[data-choice]:enabled');
  const button = p.locator('[data-choice]').filter({ hasText: label }).first();
  if (touch) await button.tap();
  else await button.click();
  assert.ok(await p.locator('[data-choice].chosen').count());
}

test('klubb, gymnastval, ljud, hjälp, lokala inställningar och tangentbord', async (t) => {
  const p = await openGame(t);
  const ids = await p.locator('[id]').evaluateAll((nodes) => nodes.map((el) => el.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.match(await p.textContent('.club'), /Vendelsö GF.*TM 1/);
  await p.click('#athletes');
  await p.getByRole('button', { name: 'Ayla' }).click();
  await p.click('#sound');
  await p.reload();
  await p.evaluate(() => window.Gymnast.ready);
  assert.match(await p.getAttribute('#athletes', 'aria-label'), /Ayla/);
  assert.match(await p.getAttribute('#sound', 'aria-label'), /Slå på/);
  await p.click('#help');
  assert.equal(await p.locator('.rule').count(), 4);
  assert.match(await p.textContent('#modal'), /30 sekunders defilering/);
  await p.click('#understood');
  await p.click('#trophies');
  assert.equal(await p.locator('.locked').count(), 4);
  await p.keyboard.press('Escape');
  await p.keyboard.press('1');
  assert.equal(await current(p), 'ready');
  await p.keyboard.press('Escape');
  assert.ok(await p.locator('#menu').isVisible());
});
test('TM 1-serien, paus, poäng, repris och ändrat tempo', async (t) => {
  const p = await openGame(t);
  await start(p, 0);
  assert.ok(await p.locator('#action').evaluate((el) => el.width > 200 && el.height > 200));
  await skip(p, 550);
  assert.match(await p.textContent('#instruction'), /gröna/);
  const pos = await p.getAttribute('.marker', 'style');
  await p.keyboard.press('p');
  await skip(p, 850);
  assert.equal(await p.getAttribute('.marker', 'style'), pos);
  await p.click('#resume');
  for (const name of ['Rondat', 'Flickis', 'Grupperad salto', 'Landa!']) await timeAction(p, name);
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.match(await p.textContent('.result-list'), /Rondat → Flickis → Grupperad salto/);
  await p.click('#replay');
  await skip(p, 2000);
  assert.match(await p.textContent('#timestamp'), /1,0 s/);
  await p.click('#video');
  const paused = await p.inputValue('#scrub');
  await skip(p, 450);
  assert.equal(await p.inputValue('#scrub'), paused);
  for (const label of ['Från sidan', 'Snett framifrån', 'Uppifrån', 'Andra sidan', 'Följ']) {
    await p.click('#angle');
    assert.equal(await p.textContent('#angle span'), label);
  }
  await p.click('#speed');
  assert.equal(await p.textContent('#speed'), '1×');
  await p.click('#speed');
  assert.equal(await p.textContent('#speed'), '0,25×');
  await p.locator('#scrub').evaluate((input) => {
    input.value = 3.12;
    input.dispatchEvent(new Event('input'));
  });
  assert.match(await p.textContent('#instruction'), /Flickis/);
  await p.keyboard.press('ArrowRight');
  assert.ok(Number(await p.inputValue('#scrub')) > 3.12);
  await p.click('#restart-video');
  assert.equal(Number(await p.inputValue('#scrub')), 0);
  await p.click('#back-result');
  await p.click('#menu-link');
  assert.equal(await p.textContent('#score'), '3');
  await p.reload();
  assert.equal(await p.textContent('#score'), '3');
});
test('fritt mattvarv på telefon med två flickisar och pikerad salto', async (t) => {
  const p = await openGame(t, 390, 844, true);
  await start(p, 0, 1, true, 'free');
  await skip(p, 4000);
  assert.equal(await current(p), 'free-floor');
  assert.ok(await p.isHidden('#choice-timer'));
  for (const label of ['Hjulning', 'Flickis', 'Flickis', 'Salto']) {
    await pick(p, label, true);
    await timeAction(p, label, true);
  }
  await pick(p, 'Pikerad salto', true);
  await pick(p, 'Halvskruv', true);
  await timeAction(p, 'Landa!', true);
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.match(
    await p.textContent('.result-list'),
    /Hjulning → Flickis → Flickis → Pikerad salto med halvskruv/
  );
  await p.tap('#retry');
  assert.equal(await current(p), 'free-floor');
  assert.ok(await p.isHidden('#choice-timer'));
  await p.tap('#home');
  await p.tap('[data-event="0"]');
  assert.equal(await p.getAttribute('[data-mode="rounds"]', 'aria-pressed'), 'true');
});
test('redigera, ångra och spara ett eget mattvarv samt landa efter sista rörelsen', async (t) => {
  const p = await openGame(t, 812, 375, true);
  await branch(p, 0, 2, true);
  await p.tap('#edit-plan');
  await p.tap('#reset-plan');
  assert.ok(await p.isDisabled('#confirm-plan'));
  assert.equal(await p.locator('[data-add="flick"]').count(), 0);
  for (const move of ['spring', 'roundoff', 'flick', 'flip']) await p.tap('[data-add="' + move + '"]');
  await p.tap('[data-shape="layout"]');
  await p.tap('[data-twist="2"]');
  assert.match(await p.textContent('.planned-list'), /Sträckt salto med helskruv/);
  await p.tap('#undo');
  await p.tap('#confirm-plan');
  await p.reload();
  await p.tap('[data-event="0"]');
  await p.tap('[data-mode="plan"]');
  assert.equal(await p.locator('.trail span').count(), 3);
  await p.tap('#start');
  for (const move of ['Handvolt', 'Rondat', 'Flickis', 'Landa!']) await timeAction(p, move, true);
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  await p.tap('#new-plan');
  await p.tap('#edit-plan');
  await p.tap('#template');
  await p.tap('[data-modify="1"]');
  assert.equal(await p.locator('.planned-list button').count(), 1);
  await p.tap('#template');
  await p.tap('#confirm-plan');
  assert.match(await p.textContent('.trail'), /Grupperad salto/);
});
test('planerat hopp med alla val, missat försök och sträckt volt med helskruv', async (t) => {
  const p = await openGame(t);
  await branch(p, 1, 2);
  assert.match(await p.textContent('#program'), /Sträckt volt framåt med helskruv/);
  await p.click('#edit-plan');
  for (const shape of vaultShapes) {
    await p.click('[data-shape="' + shape + '"]');
    const all = await p
      .locator('[data-twist]')
      .evaluateAll((group) => group.map((b) => Number(b.dataset.twist)));
    assert.deepEqual(all, allowedTwists(shape));
  }
  await p.click('[data-shape="layout"]');
  await p.click('[data-twist="2"]');
  await p.click('#confirm-plan');
  await p.click('#start');
  await phase(p, 'result', 8400);
  assert.equal(await stars(p), 0);
  await p.click('#retry');
  for (const action of ['Hoppa!', 'Helskruv', 'Landa!']) await timeAction(p, action);
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.equal(await p.textContent('.result-list'), 'Sträckt volt framåt med helskruv');
});
test('fritt hopp, egen skruv i luften och paus när fönstret lämnas', async (t) => {
  const p = await openGame(t, 375, 710, true);
  await start(p, 1, 1, true, 'free');
  await timeAction(p, 'Hoppa!', true);
  await phase(p, 'shape');
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.ok(await p.isVisible('#resume'));
  await p.tap('#resume');
  await skip(p, 3200);
  await pick(p, 'Pikvolt', true);
  await pick(p, 'Halvskruv', true);
  await timeAction(p, 'Landa!', true);
  await phase(p, 'result');
  assert.equal(await p.textContent('.result-list'), 'Pikvolt med halvskruv');
  await p.tap('#retry');
  await timeAction(p, 'Hoppa!', true);
  await pick(p, 'Rakt hopp', true);
  await pick(p, 'Helskruv', true);
  await timeAction(p, 'Landa!', true);
  await phase(p, 'result');
  assert.equal(await p.textContent('.result-list'), 'Rakt hopp med helskruv');
});
async function playBalance(p, level = 0, tap = false) {
  await start(p, 2, level, tap);
  await holdBalance(p, tap);
}
async function holdBalance(p, tap = false) {
  await phase(p, 'balance');
  let held = '';
  for (let j = 0; j < 330 && (await current(p)) === 'balance'; j++) {
    const relative = await p.evaluate(() => {
      const a = document.querySelector('.balance-star').getBoundingClientRect();
      const b = document.querySelector('.target').getBoundingClientRect();
      return (a.x + a.width / 2 - b.x - b.width / 2) / (b.width / 2);
    });
    const wanted = relative > 0.47 ? 'ArrowLeft' : relative < -0.47 ? 'ArrowRight' : '';
    if (tap) {
      if (wanted) await p.locator(wanted === 'ArrowLeft' ? '#left' : '#right-key').tap();
    } else if (held !== wanted) {
      if (held) await p.keyboard.up(held);
      if (wanted) await p.keyboard.down(wanted);
      held = wanted;
    }
    await skip(p, tap ? 360 : 155);
  }
  if (held) await p.keyboard.up(held);
  await phase(p, 'result', 2700);
  assert.equal(await stars(p), 3);
}

test('handstående med tangentbord, balansens repris och ny nivå', async (t) => {
  const p = await openGame(t);
  await playBalance(p, 1, false);
  await p.click('#replay');
  await skip(p, 3500);
  assert.match(await p.textContent('#instruction'), /Handstående/);
  await p.click('#video');
  await p.click('#angle');
  await p.keyboard.press('Escape');
  await p.click('#new-plan');
  assert.equal(await current(p), 'ready');
  assert.equal(await p.getAttribute('[data-level="1"]', 'aria-pressed'), 'true');
});
test('nio av tolv stjärnor låser upp Min show med pekstyrning och sparat program', async (t) => {
  const p = await openGame(t, 375, 755, true, () => {
    if (!localStorage.getItem('gympastjarnan-1')) {
      const r = [{ stars: 3, points: 255 }];
      localStorage.setItem('gympastjarnan-1', JSON.stringify({ results: [r, r, []] }));
    }
  });
  assert.equal(await p.textContent('#score'), '6');
  await playBalance(p, 0, true);
  await p.tap('#unlocked');
  for (let i = 0; i < 4; i++) await p.locator('.tricks button').nth(i).tap();
  await p.locator('button.slot').first().tap();
  await p.locator('.tricks button').first().tap();
  await p.tap('#perform');
  await phase(p, 'show');
  await skip(p, 1300);
  await p.tap('#pause');
  await p.tap('#resume');
  await phase(p, 'finale', 15500);
  await p.tap('#encore');
  await p.tap('#home');
  await p.reload();
  assert.equal(await p.textContent('#score'), '9');
  await p.tap('#show');
  assert.equal(await p.locator('button.slot').count(), 4);
});
test('minnesläge när webbläsaren spärrar lagring', async (t) => {
  const p = await openGame(t, 700, 460, false, () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('spärrad');
      },
    });
  });
  await p.click('#trophies');
  assert.match(await p.textContent('.dialog-body'), /så länge spelet är öppet/);
  await p.keyboard.press('Escape');
  await p.click('#custom');
  assert.match(await p.textContent('#local-name'), /tills du stänger/);
  await p.fill('#nickname', 'Hugo');
  await p.click('#save-avatar');
  assert.equal(await p.textContent('#athletes span'), 'Hugo');
  await start(p, 1);
  await phase(p, 'approach');
  await p.click('#pause');
  await p.click('#restart');
  assert.equal(await current(p), 'ready');
  await p.click('#home');
  assert.ok(await p.isVisible('#menu'));
  assert.equal(await p.textContent('#athletes span'), 'Hugo');
  await p.reload();
  assert.equal(await p.textContent('#custom span'), 'Skapa egen');
});
// Media playback is native. Only the renderer uses the synthetic clock.
const waitForMusic = (p, after, id = 'dance-audio') => p.waitForFunction(([start, id]) => {
  const music = document.getElementById(id);
  return !music.paused && !music.seeking && music.currentTime > start;
}, [after, id], { polling: 25 });

test('fristående använder filmens ljudklocka, spelar till slut och lämnar stjärnorna ifred', async (t) => {
  const p = await openGame(t, 1024, 768, true);
  const audio = p.locator('#dance-audio');
  await p.tap('[data-event="4"]');
  assert.equal(await current(p), 'ready');
  assert.equal(await p.textContent('.branch span'), 'Fristående');
  assert.equal(await p.textContent('#dancer'), 'Mira');
  assert.ok(await audio.evaluate((a) => a.paused));
  await p.tap('#start');
  await waitForMusic(p, 0.1);
  assert.ok(await audio.evaluate((a) => a.duration > 131 && a.duration < 131.3 && !a.muted));
  await p.tap('#speed');
  assert.equal(await p.textContent('#speed'), '0,75×');
  assert.equal(await audio.evaluate((a) => a.playbackRate), 0.75);
  await p.tap('#sound');
  assert.ok(await audio.evaluate((a) => a.muted && !a.paused));
  await audio.evaluate((a) => { a.currentTime = 61; });
  await waitForMusic(p, 61);
  const difference = await audio.evaluate((a) => {
    const time = a.currentTime;
    window.advance(50);
    return Math.abs(time - Number(document.querySelector('#scrub').value));
  });
  assert.ok(difference < 0.05);
  assert.equal(await p.textContent('#instruction'), 'Grodstående');
  await p.tap('#sound');
  assert.ok(await audio.evaluate((a) => !a.muted && !a.paused));
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.ok(await audio.evaluate((a) => a.paused));
  await p.keyboard.press('k');
  assert.equal(await p.textContent('#angle span'), 'Som i filmen');
  await p.locator('#scrub').evaluate((input) => {
    input.value = 130.9;
    input.dispatchEvent(new Event('input'));
  });
  assert.equal(await p.textContent('#instruction'), 'Slutpose');
  await p.keyboard.press('p');
  await p.waitForFunction(() => document.querySelector('#dance-audio').ended, null, { polling: 25 });
  await skip(p, 50);
  assert.equal(await p.textContent('#timestamp'), '2:11 / 2:11');
  assert.equal(await p.getAttribute('#video', 'data-playing'), 'false');
  await p.tap('#video');
  await waitForMusic(p, 0.05);
  assert.ok(await audio.evaluate((a) => a.currentTime < 2));
  await p.tap('#home');
  assert.ok(await audio.evaluate((a) => a.paused));
  assert.equal(await p.textContent('#score'), '0');
  assert.equal(await p.textContent('.denominator'), '/ 12');
});

test('öva på en del med egen gymnast, repetera, stega och byt till hela programmet', async (t) => {
  const p = await openGame(t, 390, 844, true, () => {
    localStorage.setItem('gympastjarnan-1', JSON.stringify({ id: 3, avatar: { name: 'Ebba' } }));
  });
  await p.keyboard.press('5');
  assert.equal(await p.textContent('#dancer'), 'Ebba');
  await p.tap('#parts');
  await p.tap('[data-part="7"]');
  await waitForMusic(p, 55.3);
  await skip(p, 50);
  assert.equal(await p.textContent('#instruction'), 'Grodstående');
  assert.equal(await p.getAttribute('#scrub', 'min'), '55.3');
  assert.equal(await p.getAttribute('#scrub', 'max'), '63.5');
  await p.locator('#dance-audio').evaluate((a) => { a.currentTime = 63.55; });
  await waitForMusic(p, 63.5);
  await skip(p, 50);
  assert.equal(Number(await p.inputValue('#scrub')), 55.3);
  await waitForMusic(p, 55.3);
  assert.ok(await p.locator('#dance-audio').evaluate((a) => a.currentTime < 57));
  await p.tap('#video');
  await p.tap('#restart-video');
  await p.keyboard.press('ArrowRight');
  assert.ok(Math.abs(Number(await p.inputValue('#scrub')) - 55.3 - 1 / 30) < 0.002);
  await p.keyboard.press('ArrowLeft');
  assert.equal(Number(await p.inputValue('#scrub')), 55.3);
  await p.tap('#speed');
  await p.tap('#speed');
  assert.equal(await p.textContent('#speed'), '0,5×');
  await p.tap('#parts');
  await p.tap('[data-part="-1"]');
  assert.equal(await p.getAttribute('#scrub', 'min'), '0');
  assert.equal(await p.textContent('#speed'), '0,5×');
  await waitForMusic(p, 0.04);
  await p.keyboard.press('Escape');
  assert.equal(await current(p), 'ready');
  assert.ok(await p.locator('#dance-audio').evaluate((a) => a.paused));
  await p.keyboard.press('Escape');
  assert.ok(await p.isVisible('#menu'));
  await branch(p, 2);
  assert.equal(await p.textContent('.branch span'), 'Handstående');
  assert.equal(await p.locator('.branch .stars svg').count(), 3);
});

test('kontroller ryms i mobil, surfplatta, dator och bredbild', async (t) => {
  const p = await openGame(t, 1024, 768, false, () => {
    const medals = [{ stars: 3, points: 241 }];
    localStorage.setItem(
      'gympastjarnan-1',
      JSON.stringify({
        id: 3,
        avatar: { name: 'MMMMMMMMMMMMMMMM', hair: 7, glasses: true },
        results: [medals, medals, medals],
        roundScores: [Array(7).fill(263), [], [], Array(7).fill(254)],
        bounces: Array(3).fill({ shape: 'doublePike', back: true, twist: 2 }),
      })
    );
  });
  const screens = [
    [320, 480],
    [320, 568],
    [360, 640],
    [390, 844],
    [430, 932],
    [600, 680],
    [768, 1024],
    [820, 1180],
    [480, 480],
    [768, 768],
    [1024, 1024],
    [568, 320],
    [640, 360],
    [844, 390],
    [926, 428],
    [780, 550],
    [1024, 768],
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [2560, 1080],
  ];
  const errors = [];
  for (const stage of [
    'menu',
    'parade',
    'competition-ready',
    'competition-hold',
    'competition-result',
    'competition-finale',
    'dance-ready',
    'dance',
    'setup',
    'timing',
    'shape',
    'balance',
    'bounce',
    'course',
    'longest',
    'route',
  ]) {
    if (stage === 'parade') await p.click('[data-event="5"]');
    if (stage === 'competition-ready') await p.click('#skip-parade');
    if (stage === 'competition-hold') {
      await p.click('#start');
      for (let i = 0; i < 2; i++) {
        await p.click('#now');
        await phase(p, 'result');
        await p.click('#next-event');
      }
      await phase(p, 'balance');
    }
    if (stage === 'competition-result') await phase(p, 'result');
    if (stage === 'competition-finale') {
      await p.click('#next-event');
      await phase(p, 'result');
    }
    if (stage === 'dance-ready') {
      await p.click('#menu-link');
      await p.click('[data-event="4"]');
    }
    if (stage === 'dance') {
      await p.click('#start');
      await p.click('#video');
      await p.click('#angle');
    }
    if (stage === 'setup') {
      await p.click('#home');
      await branch(p, 1, 2);
    }
    if (stage === 'timing') {
      await p.click('[data-mode="free"]');
      await p.click('#start');
      await skip(p, 300);
    }
    if (stage === 'shape') {
      await timeAction(p, 'Hoppa!');
      await phase(p, 'shape');
    }
    if (stage === 'balance') {
      await p.click('#home');
      await start(p, 2);
      await phase(p, 'balance');
      await skip(p, 1800);
    }
    if (stage === 'bounce') {
      await p.click('#home');
      await start(p, 3);
      await until(p, '#now.hit-zone:enabled');
    }
    if (stage === 'course') {
      await p.click('#home');
      await p.click('[data-event="3"]');
      await p.click('[data-mode="rounds"]');
    }
    if (stage === 'longest') {
      await p.click('[data-round="3"]');
      await p.click('#start');
      await timeAction(p, 'Hoppa!');
      for (const [direction, shape] of [
        ['Hopp', 'Stjärnhopp'],
        ['Volt framåt', 'Grupperad volt'],
      ]) {
        await pick(p, direction);
        await pick(p, shape);
        await pick(p, 'Ingen skruv');
        await timeAction(p, 'Studsa!');
      }
      await pick(p, 'Salto bakåt');
      await phase(p, 'shape');
    }
    if (stage === 'route') {
      await p.click('#home');
      await p.click('[data-event="0"]');
      await p.click('[data-mode="rounds"]');
      await p.click('#start');
    }
    for (const [width, height] of screens) {
      await p.setViewportSize({ width, height });
      const issues = await p.evaluate(() => {
        const issue = [];
        const shown = Array.from(
          document.querySelectorAll(
            'button,.branch,#instruction:not(:empty),#sequence,#feedback:not(:empty),#choose,.club,.wordmark,.timing-box,#choice-timer'
          )
        ).filter((el) => el.offsetWidth && el.offsetHeight);
        const timer = document.querySelector('#choice-timer');
        if (
          timer &&
          timer.getBoundingClientRect().top < innerHeight * (innerHeight >= innerWidth ? 0.673 : 0.73)
        )
          issue.push('Nedräkningen täcker spelytan');
        for (const [i, el] of shown.entries()) {
          const a = el.getBoundingClientRect(),
            name = el.id || el.className;
          if (a.left < -0.5 || a.right > innerWidth + 0.5 || a.top < -0.5 || a.bottom > innerHeight + 0.5)
            issue.push(name + ' utanför skärmen');
          for (const other of shown.slice(i + 1)) {
            if (other.contains(el) || el.contains(other)) continue;
            const b = other.getBoundingClientRect();
            const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (x > 1 && y > 1) issue.push(name + ' överlappar ' + (other.id || other.className));
          }
        }
        for (const el of document.querySelectorAll('.event')) {
          if (!el.offsetWidth) continue;
          const name = el.querySelector('.event-name').getBoundingClientRect();
          const chevron = el.querySelector('.chevron').getBoundingClientRect();
          if (name.right > chevron.left) issue.push(el.textContent.trim() + ' överlappar pilen');
          const button = el.getBoundingClientRect();
          if (name.top < button.top || name.bottom > button.bottom) issue.push('Grenens namn får inte plats');
        }
        for (const item of document.querySelectorAll('.competition-path li')) {
          if (item.offsetWidth && item.scrollWidth > item.clientWidth + 1) issue.push('Grentext för bred');
        }
        const dialog = document.querySelector('.competition-result[open]');
        if (dialog && dialog.scrollHeight > dialog.clientHeight + 1) {
          issue.push('Tävlingsresultatet kräver skrollning');
        }
        return issue;
      });
      if (issues.length) errors.push([stage, width, height, ...issues].join(' '));
    }
  }
  assert.deepEqual(errors, []);
});
test('spelet och reprisen kan köras även när WebGL 2 är avstängt', async (t) => {
  const p = await openGame(t, 812, 550, false, () => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : native.call(this, type, ...args);
    };
  });
  await p.click('#custom');
  await p.fill('#nickname', 'Lilly');
  await p.click('.option-glasses');
  await p.click('.option-cut[data-value="5"]');
  await p.click('#spin-right');
  await p.click('#zoom');
  assert.ok(await p.locator('#look-picture').evaluate((canvas) => canvas.toDataURL().length > 10000));
  await p.click('#save-avatar');
  await start(p, 1, 1);
  assert.equal(await p.getAttribute('#action', 'data-graphics'), 'canvas');
  for (const name of ['Hoppa!', 'Helskruv', 'Landa!']) await timeAction(p, name);
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.equal(await p.textContent('#modal-heading'), 'Snyggt jobbat, Lilly!');
  await p.click('#replay');
  await skip(p, 6150);
  assert.match(await p.textContent('#instruction'), /Sträckt volt/);
  await p.click('#angle');
  await p.click('#back-result');
});

test('egen gymnast på iPad, byta lagkamrat, redigera, ångra och spela med samma rekord', async (t) => {
  const p = await openGame(t, 1024, 768, true, () => {
    if (!localStorage.getItem('gympastjarnan-1')) {
      localStorage.setItem(
        'gympastjarnan-1',
        JSON.stringify({ results: [[], [], [], [{ stars: 3, points: 273 }]] })
      );
    }
  });
  const stored = () => p.evaluate(() => JSON.parse(localStorage.getItem('gympastjarnan-1')));
  const attr = (name, value) => '.option-' + name + '[data-value="' + value + '"]';
  const selected = async (name, value) =>
    assert.equal(await p.getAttribute(attr(name, value), 'aria-pressed'), 'true');
  const choose = async (name, value) => {
    await p.tap(attr(name, value));
    await selected(name, value);
  };
  await p.tap('#custom');
  await p.fill('#nickname', '   ');
  await p.tap('#save-avatar');
  assert.equal(await p.getAttribute('#nickname', 'aria-invalid'), 'true');
  await p.fill('#nickname', '  Åsa   1  ');
  await p.keyboard.press('Enter');
  const portrait = () => p.locator('#look-picture').evaluate((el) => el.toDataURL());
  const first = await portrait();
  await choose('skin', 4);
  await choose('cut', 5);
  await choose('hair', 7);
  await choose('eyes', 2);
  await choose('glasses', 1);
  await choose('freckles', 1);
  const customized = await portrait();
  assert.ok(first !== customized);
  await p.tap('#spin-left');
  assert.ok((await portrait()) !== customized);
  await p.tap('#spin-right');
  await p.tap('#zoom');
  assert.ok((await portrait()) !== customized);
  await p.tap('#save-avatar');
  assert.equal(await p.textContent('#athletes span'), 'Åsa 1');
  const girl = { name: 'Åsa 1', style: 0, cut: 5, hair: 7, skin: 4, eyes: 2, glasses: true, freckles: true };
  assert.deepEqual((await stored()).avatar, girl);
  await p.reload();
  assert.ok(await p.isVisible('.athlete-art[data-id="3"] canvas'));
  assert.equal(await p.textContent('#athletes span'), 'Åsa 1');
  await p.tap('#athletes');
  await p.tap('#my-gymnast');
  await p.tap('#shuffle');
  await p.fill('#nickname', 'Sparas ej');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.person').count(), 4);
  await p.getByRole('button', { name: 'Leo', exact: true }).tap();
  assert.ok(await p.isHidden('.athlete-art canvas'));
  assert.deepEqual((await stored()).avatar, girl);
  await p.tap('#athletes');
  await p.getByRole('button', { name: 'Åsa 1', exact: true }).tap();
  assert.ok(await p.isVisible('.athlete-art[data-id="3"] canvas'));
  await p.tap('#custom');
  assert.equal(await p.inputValue('#nickname'), 'Åsa 1');
  await selected('hair', 7);
  await choose('style', 1);
  await choose('cut', 2);
  await p.fill('#nickname', 'Alex <b>4</b>');
  await p.tap('#save-avatar');
  assert.equal(await p.locator('#athletes b').count(), 0);
  assert.equal(await p.textContent('#athletes span'), 'Alex <b>4</b>');
  await start(p, 3, 0, true);
  await until(p, '#now:enabled');
  await p.tap('#now');
  await phase(p, 'result');
  assert.equal(await stars(p), 0);
  await p.tap('#replay');
  await skip(p, 900);
  await p.tap('#back-result');
  await p.tap('#menu-link');
  await p.reload();
  const saved = await stored();
  assert.equal(saved.id, 3);
  assert.deepEqual(saved.avatar, { ...girl, name: 'Alex <b>4</b>', style: 1, cut: 2 });
  assert.deepEqual(saved.results[3][0], { stars: 3, points: 273 });
  assert.equal(await p.textContent('#score'), '3');
});

test('trampolinens tangent och tidtagning fungerar även med en äldre skadad profil', async (t) => {
  const p = await openGame(t, 820, 1180, false, () => {
    localStorage.setItem(
      'gympastjarnan-1',
      JSON.stringify({ id: 3, avatar: { name: 11 }, bounces: [{ shape: 'okänd' }] })
    );
  });
  assert.equal(await p.getAttribute('.athlete-art', 'data-id'), '0');
  await p.keyboard.press('4');
  assert.equal(await current(p), 'ready');
  assert.equal(await p.getAttribute('[data-mode="rounds"]', 'aria-pressed'), 'true');
  await p.click('[data-mode="plan"]');
  assert.match(await p.textContent('#program'), /Stjärnhopp/);
  await p.click('[data-level="2"]');
  await p.click('#start');
  await until(p, '#now:enabled');
  const offset = () =>
    p.evaluate(() => {
      const pointer = document.querySelector('.marker').getBoundingClientRect();
      const field = document.querySelector('.safe').getBoundingClientRect();
      return (pointer.left + pointer.width / 2 - field.left) / field.width;
    });
  assert.ok((await offset()) < 0);
  await p.keyboard.press('ArrowUp');
  assert.equal(await current(p), 'fall');
  await phase(p, 'result');
  await p.click('#retry');
  for (const name of ['Stjärnhopp', 'Grupperad volt', 'Grupperad salto', 'Landa!']) {
    await until(p, '#now.hit-zone:enabled');
    const position = await offset();
    assert.ok(position >= -0.001 && position <= 1.001);
    await timeAction(p, name);
  }
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
});

test('för tidig tajming eller uteblivet tryck ger fall, en repris och inga nya poäng', async (t) => {
  const p = await openGame(t, 1024, 768, true, () => {
    localStorage.setItem('gympastjarnan-1', JSON.stringify({ results: [[{ stars: 2, points: 171 }]] }));
  });
  await start(p, 0, 0, true);
  await skip(p, 400);
  await p.tap('#now');
  assert.equal(await current(p), 'fall');
  await phase(p, 'result');
  assert.match(await p.textContent('.results'), /Du ramlade!.*För tidigt/);
  assert.equal(await stars(p), 0);
  assert.equal(await p.textContent('#score'), '2');
  await p.tap('#replay');
  await skip(p, 4500);
  assert.match(await p.textContent('#instruction'), /Fall/);
  await p.tap('#back-result');
  await p.tap('#retry');
  await timeAction(p, 'Rondat', true);
  await phase(p, 'fall', 5000);
  await phase(p, 'result');
  assert.match(await p.textContent('.results'), /Flickis.*För sent/);
  await p.tap('#new-plan');
  assert.match(await p.textContent('#best'), /171/);
  await p.tap('#home');
  await start(p, 1, 0, true);
  await timeAction(p, 'Hoppa!', true);
  await timeAction(p, 'Helskruv', true);
  await phase(p, 'land');
  await p.tap('#now');
  await phase(p, 'result');
  assert.equal(await stars(p), 0);
  assert.match(await p.textContent('.results'), /Landa!/);
});

test('handstående slutar med ett fall så fort stjärnan går utanför', async (t) => {
  const p = await openGame(t);
  await start(p, 2);
  await phase(p, 'balance');
  await phase(p, 'fall', 3100);
  await phase(p, 'result');
  assert.equal(await stars(p), 0);
  assert.match(await p.textContent('.results'), /balans/);
  await p.click('#replay');
  await p.locator('#scrub').evaluate((input) => {
    input.value = Number(input.max) - 0.25;
    input.dispatchEvent(new Event('input'));
  });
  await p.click('#video');
  await skip(p, 650);
  assert.equal(await p.getAttribute('#video', 'aria-label'), 'Spela repris');
  assert.match(await p.textContent('#instruction'), /Fall/);
});

test('trampolin, ändra alla tre hopp, nå tolv stjärnor och se om serien', async (t) => {
  const p = await openGame(t, 1024, 768, true, () => {
    if (!localStorage.getItem('gympastjarnan-1')) {
      const r = [{ stars: 3, points: 258 }];
      localStorage.setItem('gympastjarnan-1', JSON.stringify({ results: [r, r, r] }));
    }
  });
  assert.equal(await p.textContent('#score'), '9');
  assert.ok(await p.isVisible('#show'));
  await branch(p, 3, 1, true);
  await p.tap('#edit-plan');
  await p.tap('[data-shape="straddle"]');
  await p.tap('[data-twist="1"]');
  await p.tap('[data-slot="1"]');
  await p.tap('[data-group="2"]');
  await p.tap('[data-shape="doublePike"]');
  assert.equal(await p.locator('[data-twist]').count(), 3);
  await p.tap('[data-twist="2"]');
  await p.tap('[data-slot="2"]');
  await p.tap('[data-group="1"]');
  await p.tap('[data-shape="layout"]');
  await p.tap('[data-twist="4"]');
  await p.tap('#confirm-plan');
  await p.reload();
  await start(p, 3, 1, true);
  for (const name of ['Grenhopp', 'Dubbel pikerad salto', 'Sträckt volt', 'Landa!'])
    await timeAction(p, name, true);
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.match(
    await p.textContent('.result-list'),
    /Grenhopp med halvskruv → Dubbel pikerad salto med helskruv → Sträckt volt med dubbelskruv/
  );
  await p.tap('#replay');
  await skip(p, 4400);
  assert.match(await p.textContent('#instruction'), /Grenhopp/);
  await skip(p, 2700);
  assert.match(await p.textContent('#instruction'), /Dubbel pikerad salto med helskruv/);
  for (const [width, height] of [
    [568, 320],
    [390, 844],
    [768, 1024],
    [1080, 810],
    [1024, 768],
  ]) {
    await p.setViewportSize({ width, height });
    const label = await p.locator('#instruction').boundingBox();
    const badge = await p.locator('.branch').boundingBox();
    assert.ok(
      label.x >= badge.x + badge.width || label.y >= badge.y + badge.height,
      'Rubrik bakom gren vid ' + width
    );
    assert.ok(
      label.y + label.height < height * (width > height ? 0.15 : 0.201),
      'Reprisen täcks vid ' + width
    );
  }
  for (let i = 0; i < 5; i++) await p.tap('#angle');
  await p.tap('#back-result');
  await p.tap('#menu-link');
  assert.equal(await p.textContent('#score'), '12');
  await p.tap('#scores');
  assert.match(await p.textContent('.dialog-body'), /Alla tolv/);
  assert.equal(await p.locator('.badge-row').count(), 4);
  await p.tap('#open-studio');
  assert.ok(await p.isVisible('#perform'));
});

test('fria val i luften på trampolin, kontroll på sista landningen och nytt försök', async (t) => {
  const p = await openGame(t, 390, 844, true);
  await start(p, 3, 0, true, 'free');
  await timeAction(p, 'Hoppa!', true);
  await phase(p, 'direction');
  await skip(p, 4500);
  assert.ok(await p.isHidden('#choice-timer'));
  for (const [i, picks] of [
    ['Salto bakåt', 'Grupperad salto', 'Ingen skruv'],
    ['Hopp', 'Stjärnhopp', 'Halvskruv'],
    ['Volt framåt', 'Dubbel pik', 'Helskruv'],
  ].entries()) {
    for (const name of picks) await pick(p, name, true);
    if (i < 2) await timeAction(p, 'Studsa!', true);
  }
  await phase(p, 'land');
  await phase(p, 'fall');
  await phase(p, 'result');
  assert.match(await p.textContent('.results'), /För sent/);
  assert.equal(await stars(p), 0);
  await p.tap('#retry');
  await timeAction(p, 'Hoppa!', true);
  await phase(p, 'direction');
  await p.tap('#pause');
  await p.tap('#resume');
  for (let i = 0; i < 3; i++) {
    for (const name of ['Volt framåt', 'Pikvolt', 'Helskruv']) await pick(p, name, true);
    await timeAction(p, i === 2 ? 'Landa!' : 'Studsa!', true);
  }
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.match(
    await p.textContent('.result-list'),
    /Pikvolt med helskruv → Pikvolt med helskruv → Pikvolt med helskruv/
  );
});

const countdown = (p) => p.textContent('#choice-timer .remaining');
test('Svår på matta ger två sekunder per val, även efter paus, med fall vid noll', async (t) => {
  const p = await openGame(t, 1024, 768, true);
  await branch(p, 0, 2, true, 'free');
  assert.match(await p.textContent('#program'), /2 sekunder per val/);
  await p.tap('[data-level="1"]');
  assert.doesNotMatch(await p.textContent('#program'), /sekunder per val/);
  await p.tap('[data-level="2"]');
  await p.tap('[data-mode="plan"]');
  assert.doesNotMatch(await p.textContent('#program'), /sekunder per val/);
  await p.tap('[data-mode="free"]');
  await p.tap('#start');
  assert.equal(await countdown(p), '2,0 s');
  assert.equal(await p.locator('.choice-guide').count(), 0);
  await skip(p, 750);
  assert.equal(await countdown(p), '1,3 s');
  const fill = () => p.getAttribute('#choice-timer i', 'style');
  const before = await fill();
  await p.tap('#pause');
  await skip(p, 8000);
  assert.equal(await fill(), before);
  await p.tap('#resume');
  await skip(p, 350);
  assert.equal(await countdown(p), '1,0 s');
  assert.ok(await p.isVisible('#choice-timer.urgent'));
  await skip(p, 950);
  assert.equal(await countdown(p), '0,1 s');
  await skip(p, 50);
  assert.equal(await current(p), 'fall');
  assert.match(await p.textContent('#instruction'), /Tiden tog slut/);
  assert.ok(await p.isHidden('#choice-timer'));
  await phase(p, 'result');
  assert.equal(await stars(p), 0);
  assert.match(await p.textContent('.results'), /Du ramlade!.*Välj inom 2 sekunder/);
  await p.tap('#retry');
  assert.equal(await countdown(p), '2,0 s');
  await skip(p, 2000); // First frame starts the animation clock. 50 ms remain.
  await pick(p, 'Rondat', true);
  assert.ok(await p.isHidden('#choice-timer'));
  await timeAction(p, 'Rondat', true);
  await phase(p, 'free-floor');
  assert.equal(await countdown(p), '2,0 s');
  assert.ok(await p.isHidden('#choice-timer.urgent'));
  // Even if only a few frames are drawn, the timer should not get longer.
  await skip(p, 1300, 260);
  assert.equal(await countdown(p), '0,7 s');
  assert.ok(await p.isVisible('#choice-timer.urgent'));
  await skip(p, 700);
  assert.equal(await current(p), 'fall');
  await phase(p, 'result');
  assert.equal(await stars(p), 0);
  await p.tap('#menu-link');
  await skip(p, 5000);
  assert.ok(await p.isVisible('#menu'));
  assert.ok(await p.isHidden('#choice-timer'));
});

test('Svårt hopp, val i luften har egna klockor, sena eller snabba val och en lyckad landning', async (t) => {
  const p = await openGame(t, 768, 1024, true);
  await start(p, 1, 2, true, 'free');
  assert.ok(await p.isHidden('#choice-timer'));
  await timeAction(p, 'Hoppa!', true);
  await phase(p, 'shape');
  assert.equal(await countdown(p), '2,0 s');
  await skip(p, 2000);
  await phase(p, 'result');
  assert.match(await p.textContent('.results'), /Hopp · Val av hopp.*Tiden tog slut/);
  await p.tap('#replay');
  await p.locator('#scrub').evaluate((input) => {
    input.value = Number(input.max) - 1.45;
    input.dispatchEvent(new Event('input'));
  });
  assert.match(await p.textContent('#instruction'), /Rakt hopp/);
  assert.ok(await p.isHidden('#choice-timer'));
  await p.tap('#back-result');
  await p.tap('#retry');
  await timeAction(p, 'Hoppa!', true);
  await phase(p, 'shape');
  await skip(p, 1850);
  await pick(p, 'Pikvolt', true);
  await phase(p, 'twist', 250);
  assert.equal(await countdown(p), '2,0 s');
  await skip(p, 2000);
  await phase(p, 'result');
  assert.match(await p.textContent('.results'), /Skruv.*Tiden tog slut/);
  await p.tap('#retry');
  await timeAction(p, 'Hoppa!', true);
  await phase(p, 'shape');
  await pick(p, 'Sträckt volt', true);
  await phase(p, 'twist', 250);
  await pick(p, 'Helskruv', true);
  await phase(p, 'land', 250);
  assert.ok(await p.isHidden('#choice-timer'));
  await timeAction(p, 'Landa!', true);
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.equal(await p.textContent('.result-list'), 'Sträckt volt framåt med helskruv');
});

test('Svår på trampolin, missad riktning och nio val med tangentbord utan gamla tidsgränser', async (t) => {
  const p = await openGame(t);
  await start(p, 3, 2, false, 'free');
  await timeAction(p, 'Hoppa!');
  await phase(p, 'direction');
  await skip(p, 2000);
  await phase(p, 'result');
  assert.match(await p.textContent('.results'), /Riktning.*Tiden tog slut/);
  await p.click('#retry');
  await timeAction(p, 'Hoppa!');
  for (let n = 0; n < 3; n++) {
    for (const [type, key] of [
      ['direction', '3'],
      ['shape', '1'],
      ['twist', '2'],
    ]) {
      await phase(p, type);
      assert.equal(await countdown(p), '2,0 s');
      await skip(p, 950);
      await p.keyboard.press(key);
      assert.ok(await p.isHidden('#choice-timer'));
    }
    await timeAction(p, n === 2 ? 'Landa!' : 'Studsa!');
  }
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.equal((await p.textContent('.result-list')).split(' → ').length, 3);
  assert.match(await p.textContent('.result-list'), /Grupperad salto med halvskruv/);
});

const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('gympastjarnan-1')));

// Competition uses a fixed series, even if the player edited every training plan.
async function guidedEvent(p, branch, answer = (label) => pick(p, label, true)) {
  if (branch === 2) return holdBalance(p, true);
  const hard = (await saved(p)).competitionLevel === 'Svår';
  let preview;
  const choose = async (label) => {
    await until(p, '[data-choice]:enabled');
    assert.equal(await p.textContent('#instruction'), 'Välj ”' + label + '”');
    if (preview) assert.equal(preview, 'Nästa val ' + label);
    assert.equal(await p.textContent('.choice-guide strong'), label);
    preview = await p.textContent('.choice-guide small');
    assert.ok(await p.isVisible('.choice-guide .pose-icon, .choice-guide .turn-icon svg'));
    if (hard) assert.ok(await p.isVisible('.choice-guide [role="timer"]'));
    else assert.equal(await p.locator('#choice-timer, .choice-clock, .time-track, .remaining, [role="timer"]').count(), 0);
    // The guide sits above the answers without highlighting the correct button.
    const bounds = await p.locator('.choice-guide').boundingBox();
    const row = await p.locator('.move-row').boundingBox();
    assert.ok(bounds.y + bounds.height < row.y);
    const frames = await p.locator('[data-choice]').evaluateAll((buttons) =>
      buttons.map((b) => [getComputedStyle(b).border, getComputedStyle(b).outline].join(' '))
    );
    assert.equal(new Set(frames).size, 1);
    await answer(label);
    assert.ok(await p.isHidden('.choice-guide'));
  };
  const timed = async (label, next) => {
    await until(p, '#now.hit-zone:enabled');
    assert.deepEqual(await p.locator('.next-choice b').allTextContents(), next ? [next] : []);
    await timeAction(p, label, true);
  };
  if (branch === 0) {
    for (const [move, next] of [['Rondat', 'Flickis'], ['Flickis', 'Salto'], ['Salto', 'Grupperad salto']]) {
      await choose(move);
      await timed(move, next);
    }
    await choose('Grupperad salto');
    await choose('Ingen skruv');
  } else if (branch === 1) {
    await timed('Hoppa!', 'Sträckt volt');
    await choose('Sträckt volt');
    await choose('Helskruv');
  } else {
    for (const [direction, shape] of [
      ['Hopp', 'Stjärnhopp'],
      ['Volt framåt', 'Grupperad volt'],
      ['Salto bakåt', 'Grupperad salto'],
    ]) {
      await timed(direction === 'Hopp' ? 'Hoppa!' : 'Studsa!', direction);
      await choose(direction);
      await choose(shape);
      await choose('Ingen skruv');
    }
  }
  assert.equal(preview, 'Sedan Landa');
  await timed('Landa!');
}

// Both the unlock message and the final speed breakdown need to fit.
async function checkFinalLayout(p) {
  for (const [width, height] of [[320, 480], [480, 480], [568, 320], [640, 640], [920, 600], [1280, 720], [1024, 768]]) {
    await p.setViewportSize({ width, height });
    const fits = await p.locator('#modal').evaluate((el) =>
      el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1
    );
    assert.ok(fits, 'Tävlingsresultatet kräver skrollning vid ' + width + '×' + height);
  }
}

test('Lätt tävling har kvar alla förvalda rörelser och ger poäng utan extra val', async (t) => {
  const p = await openGame(t, 768, 1024, true, () => {
    localStorage.setItem('gympastjarnan-1', JSON.stringify({ id: 3, avatar: { name: 'Kim' } }));
  });
  await p.tap('[data-event="5"]');
  await p.tap('#skip-parade');
  await p.tap('[data-level="2"]');
  await p.tap('[data-level="0"]');
  assert.match(await p.textContent('#competition-rule'), /1 200 poäng/);
  await p.tap('#start');
  assert.equal(await current(p), 'floor');
  assert.equal(await p.locator('.choice-prompt,.next-choice').count(), 0);
  const scores = await completeCard(p, [true, true, true, true]);
  assert.ok(scores.every((score) => score > 0 && score <= 300));
  assert.equal(await p.locator('.score-split').count(), 0);
  assert.deepEqual((await saved(p)).competitionBest, [scores.reduce((a, b) => a + b), 0, 0]);
});

test('Tävling med egen gymnast, defilering, alla fyra grenar, repriser och sparad totalsumma', async (t) => {
  const p = await openGame(t, 1024, 768, true, () => {
    if (localStorage.getItem('gympastjarnan-1')) return;
    localStorage.setItem('gympastjarnan-1', JSON.stringify({
      id: 3, avatar: { name: 'Kim', cut: 4, hair: 7, glasses: true },
      floor: [{ kind: 'wheel' }], vault: { kind: 'vault', shape: 'pike', twist: 1 },
      bounces: [{ shape: 'straddle' }], level: ['Svår', 'Lätt', 'Lätt', 'Svår'],
      roundScores: [[265], [251], [], [214, 249]], competitionBest: [1201, -3, '600'],
    }));
  }, 'no-preference');
  await p.keyboard.press('6');
  assert.equal(await current(p), 'parade');
  assert.match(await p.textContent('#instruction'), /TM1/);
  assert.equal(await p.textContent('#skip-parade'), 'Nu kör vi!');
  const music = p.locator('#parade-audio');
  await waitForMusic(p, 0.05, 'parade-audio');
  assert.ok(await music.evaluate((a) => !a.muted && Math.abs(a.duration - 30) < 0.05));
  await skip(p, 2300);
  assert.equal(await current(p), 'parade');
  await p.keyboard.press('p');
  assert.ok(await music.evaluate((a) => a.paused));
  assert.match(await p.textContent('.pause-copy'), /Defileringen/);
  await skip(p, 5800);
  assert.equal(await current(p), 'parade');
  await p.tap('#resume');
  await waitForMusic(p, 2.26, 'parade-audio');
  await skip(p, 27500, 100);
  assert.equal(await current(p), 'parade');
  await phase(p, 'ready', 450);
  assert.ok(await music.evaluate((a) => a.paused));
  assert.deepEqual(await p.locator('.competition-path li').allTextContents(),
    ['Matta', 'Hopp', 'Handstående', 'Trampolin']);
  await p.tap('[data-level="1"]');
  await p.tap('#parade-again');
  assert.equal(await current(p), 'parade');
  await waitForMusic(p, 0.05, 'parade-audio');
  assert.ok(await music.evaluate((a) => a.currentTime < 1));
  await p.getByRole('button', { name: 'Nu kör vi!', exact: true }).tap();
  assert.ok(await music.evaluate((a) => a.paused));
  assert.equal(await p.getAttribute('[data-level="1"]', 'aria-pressed'), 'true');
  assert.match(await p.textContent('#competition-rule'), /Rondat.*utan tidspress/);
  await p.tap('#start');
  const scores = [];
  for (let i = 0; i < 4; i++) {
    assert.equal(await p.getAttribute('#arena', 'data-branch'), String(i));
    assert.match(await p.textContent('.branch'), new RegExp((i + 1) + '/4'));
    await guidedEvent(p, i, async (label) => {
      if (label === 'Rondat' || label === 'Helskruv') {
        await skip(p, 9000);
        assert.ok(await p.isVisible('.choice-guide'));
        assert.equal(await p.textContent('.choice-guide strong'), label);
      }
      await pick(p, label, true);
      assert.ok(await p.isHidden('#feedback'));
    });
    await phase(p, 'result');
    assert.equal(await p.locator('.choice-guide,.next-choice').count(), 0);
    assert.equal(await p.locator('.score-split').count(), 0);
    const data = await saved(p);
    const points = data.results[i][1].points;
    assert.ok(points > 0 && points <= 300);
    scores.push(points);
    const sum = scores.reduce((a, b) => a + b, 0);
    assert.match(await p.textContent('.record'), new RegExp('Totalt ' + sum + ' poäng'));
    assert.deepEqual(data.competitionBest, [0, i < 3 ? 0 : sum, 0]);
    if (i === 0 || i === 3) {
      await p.tap('#replay');
      await skip(p, 700);
      assert.equal(await current(p), 'replay');
      await p.tap('#angle');
      await p.tap('#back-result');
      assert.equal(await current(p), 'result');
    }
    assert.deepEqual(await p.locator('.competition-path b').allTextContents(), scores.map((s) => s + ' p'));
    if (i < 3) await p.tap('#next-event');
  }
  assert.equal(await p.textContent('#modal-heading'), 'Tävlingen är klar!');
  assert.match(await p.textContent('.record'), /Nytt tävlingsrekord/);
  assert.match(await p.textContent('#modal'), /låst upp Min show/);
  await checkFinalLayout(p);
  assert.equal(await p.locator('#next-event').count(), 0);
  const data = await saved(p);
  assert.equal(data.id, 3);
  assert.deepEqual(data.level, ['Svår', 'Lätt', 'Lätt', 'Svår']);
  assert.deepEqual(data.roundScores, [[265], [251], [], [214, 249]]);
  assert.deepEqual(data.floor, [{ kind: 'wheel' }]);
  assert.equal(data.vault.shape, 'pike');
  assert.equal(data.bounces[0].shape, 'straddle');
  await p.tap('#again');
  assert.equal(await current(p), 'parade');
  await p.tap('#home');
  assert.equal(await p.textContent('#score'), '12');
  assert.ok(await p.isVisible('#show'));
  await p.reload();
  await p.tap('#trophies');
  assert.match(await p.textContent('#modal'), new RegExp('TävlingsrekordMedel ' + data.competitionBest[1] + ' p'));
  await p.tap('.dismiss');
  await p.tap('[data-event="5"]');
  await p.keyboard.press('Space');
  assert.equal(await p.textContent('#best'), 'Rekord ' + data.competitionBest[1] + ' p');
  await p.tap('[data-level="2"]');
  assert.equal(await p.textContent('#best'), '');
});

test('Svår tävling mäter rätt val per gren, pausar klockan och delar summan en enda gång', async (t) => {
  const worker = localWorker();
  const server = (await worker.ready).origin;
  t.after(() => worker.dispose());
  const p = await connectedGame(t, server, 'Blixten', 390, 844);
  const sent = [];
  p.on('request', (r) => { if (r.method() === 'POST') sent.push(r.postDataJSON()); });
  await beginCompetition(p, 'Blixten', 2);
  await skip(p, 50); // The first animation frame sets the origin of the timer.
  const times = [[500, 1000, 1500, 100, 1900], [1000, 1500], [], Array(9).fill(200)];
  const speed = [37, 30, 0, 60];
  const scores = [];
  for (let i = 0; i < 4; i++) {
    if (i) await p.tap('#next-event');
    let n = 0;
    await guidedEvent(p, i, async (label) => {
      assert.equal(await countdown(p), '2,0 s');
      assert.equal(await p.textContent('#sequence strong'), 'Svår');
      const delay = times[i][n++];
      await skip(p, delay);
      if (i === 0 && n === 2) {
        await p.tap('#pause');
        assert.match(await p.textContent('.pause-copy'), /Flickis.*2 sekunder/);
        await skip(p, 5000);
        await p.tap('#resume');
        assert.equal(await countdown(p), '1,0 s');
      }
      if (label === 'Rondat') await p.keyboard.press('1');
      else await pick(p, label, true);
      if (delay <= 500) {
        assert.equal(await p.textContent('#feedback'), 'Supersnabbt!');
        assert.ok(await p.isVisible('#feedback use[href="#bolt"]'));
      } else assert.ok(await p.isHidden('#feedback'));
    });
    assert.equal(n, times[i].length);
    await phase(p, 'result');
    assert.equal(await p.locator('.choice-guide,.next-choice').count(), 0);
    const points = parseInt(await p.locator('.competition-path b').last().textContent());
    assert.ok(points > 0 && points <= 300);
    scores.push(points);
    if (i === 2) assert.equal(await p.locator('.score-split').count(), 0);
    else {
      assert.ok(points - speed[i] <= 240);
      assert.deepEqual(await p.locator('.score-split span').allTextContents(),
        ['Tajming ' + (points - speed[i]) + ' p', 'Snabbhet ' + speed[i] + ' p']);
    }
    if (i < 3) assert.deepEqual(sent, []);
  }
  await p.waitForSelector('#result-lists small:text("Plats 1 totalt")');
  await p.tap('#replay');
  await p.tap('#back-result');
  assert.match(await p.textContent('.score-split'), /Trampolin.*Snabbhet 60 p/);
  await checkFinalLayout(p);
  assert.deepEqual((await saved(p)).competitionBest, [0, 0, scores.reduce((a, b) => a + b)]);
  assert.match(sent[0].attempt, /^[a-f0-9]{32}$/);
  assert.deepEqual(sent, [{ athlete: 'custom', alias: 'Blixten', level: 2, scores, attempt: sent[0].attempt }]);
});

test('fel val eller två sekunder utan svar nollar bara grenen, även i luften', async (t) => {
  const p = await openGame(t, 844, 390, true, () => {
    localStorage.setItem('gympastjarnan-1', JSON.stringify({ id: 3, avatar: { name: 'Kim' } }));
  });
  await p.tap('[data-event="5"]');
  await p.tap('#skip-parade');
  await p.tap('[data-level="1"]');
  await p.tap('#start');
  await skip(p, 8000);
  await p.tap('[data-choice="1"]');
  assert.equal(await current(p), 'fall');
  await phase(p, 'result');
  assert.match(await p.textContent('.choice-miss'), /Hjulning.*Rondat/);
  assert.match(await p.textContent('.record'), /Sträckt volt framåt med helskruv/);
  await p.tap('#next-event');
  await guidedEvent(p, 1);
  await phase(p, 'result');
  const vault = (await saved(p)).results[1][1].points;
  assert.ok(vault > 0);
  await p.tap('#next-event');
  await phase(p, 'result', 9500);
  await p.tap('#next-event');
  await timeAction(p, 'Hoppa!', true);
  await pick(p, 'Hopp', true);
  await pick(p, 'Stjärnhopp', true);
  await phase(p, 'twist');
  await p.tap('[data-choice="2"]');
  await phase(p, 'result');
  assert.match(await p.textContent('.choice-miss'), /Helskruv.*Ingen skruv/);
  assert.deepEqual(await p.locator('.competition-path b').allTextContents(), ['0 p', vault + ' p', '0 p', '0 p']);
  await p.tap('#again');
  await p.tap('#skip-parade');
  await p.tap('[data-level="2"]');
  assert.match(await p.textContent('#competition-rule'), /Rondat.*2 sekunder.*240 p.*60 p/);
  await p.tap('#start');
  await skip(p, 2000);
  assert.equal(await countdown(p), '0,1 s');
  await skip(p, 50);
  assert.equal(await current(p), 'fall');
  await phase(p, 'result');
  assert.match(await p.textContent('.choice-miss'), /Tiden tog slut.*Rondat.*2 sekunder/);
  await p.tap('#next-event');
  await timeAction(p, 'Hoppa!', true);
  await pick(p, 'Sträckt volt', true);
  await phase(p, 'twist');
  await skip(p, 1750, 250);
  // The next frame has not yet been drawn. A tap exactly at the deadline
  // must still time out, even when it is on the correct twist.
  await p.locator('[data-choice="2"]').evaluate((button) => {
    const press = new PointerEvent('pointerdown', { isPrimary: true, button: 0 });
    Object.defineProperty(press, 'timeStamp', { value: window.frameTime() + 250 });
    button.dispatchEvent(press);
  });
  assert.equal(await current(p), 'fall');
  await phase(p, 'result');
  assert.match(await p.textContent('.choice-miss'), /Tiden tog slut.*Helskruv/);
  assert.equal(await p.locator('.score-split').count(), 0);
  assert.deepEqual(await p.locator('.competition-path b').allTextContents(), ['0 p', '0 p']);
  assert.deepEqual((await saved(p)).competitionBest, [0, vault, 0]);
});

test('avstängt ljud gäller under defileringen och hela tävlingen', async (t) => {
  const p = await openGame(t, 844, 390, true, () => {
    if (!localStorage.getItem('gympastjarnan-1')) {
      localStorage.setItem('gympastjarnan-1', JSON.stringify({ id: 3, avatar: { name: 'Kim' } }));
    }
    const oscillator = AudioContext.prototype.createOscillator;
    window.tones = 0;
    AudioContext.prototype.createOscillator = function () {
      window.tones++;
      return oscillator.call(this);
    };
  });
  await p.tap('[data-event="5"]');
  await skip(p, 350);
  await waitForMusic(p, 0.05, 'parade-audio');
  assert.equal(await p.evaluate(() => window.tones), 0);
  await p.tap('#sound');
  const music = p.locator('#parade-audio');
  assert.ok(await music.evaluate((a) => a.paused && a.muted));
  assert.ok(await p.isVisible('#parade-sound'));
  await p.tap('#skip-parade');
  await p.tap('#parade-again');
  assert.ok(await music.evaluate((a) => a.paused && a.muted));
  await p.tap('#skip-parade');
  await p.tap('#start');
  for (let i = 0; i < 4; i++) {
    await phase(p, 'result');
    if (i < 3) await p.tap('#next-event');
  }
  assert.equal(await p.evaluate(() => window.tones), 0);
  assert.equal(await p.locator('#dance-audio').evaluate((audio) => audio.muted && audio.paused), true);
  assert.equal((await saved(p)).sound, false);
  await p.tap('#menu-link');
  await p.reload();
  assert.equal(await p.getAttribute('#sound', 'aria-label'), 'Slå på ljudet');
});

test('blockerad musik kan startas med ett nytt tryck och följer defileringens tid', async (t) => {
  const p = await openGame(t, 320, 480, true, () => {
    localStorage.setItem('gympastjarnan-1', JSON.stringify({ id: 3, avatar: { name: 'Kim' } }));
    const play = HTMLMediaElement.prototype.play;
    let first = true;
    HTMLMediaElement.prototype.play = function () {
      if (first && this.id === 'parade-audio') {
        first = false;
        return Promise.reject(new DOMException('Playback blocked', 'NotAllowedError'));
      }
      return play.call(this);
    };
  });
  const music = p.locator('#parade-audio');
  await p.tap('[data-event="5"]');
  assert.equal(await p.textContent('#parade-sound'), 'Spela musik');
  await skip(p, 1500);
  await p.tap('#parade-sound');
  await waitForMusic(p, 1.5, 'parade-audio');
  assert.ok(await p.isHidden('#parade-sound'));
  await p.tap('#sound');
  await skip(p, 20600, 200);
  assert.equal(await p.textContent('#parade-sound'), 'Slå på ljudet');
  await p.tap('#parade-sound');
  await waitForMusic(p, 22.1, 'parade-audio');
  assert.ok(await music.evaluate((a) => !a.muted && a.currentTime < 23));
  await p.tap('#home');
  assert.ok(await music.evaluate((a) => a.paused));
  assert.ok(await p.locator('#dance-audio').evaluate((a) => a.paused));
});

test('Tävling utan WebGL, omstart, fall och tidigare rekord', async (t) => {
  const p = await openGame(t, 390, 844, true, () => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : native.call(this, type, ...args);
    };
    localStorage.setItem('gympastjarnan-1', JSON.stringify({ id: 3, avatar: { name: 'Kim' }, competitionBest: [973, 0, 0] }));
  });
  await p.tap('[data-event="5"]');
  assert.equal(await p.getAttribute('#action', 'data-graphics'), 'canvas');
  await skip(p, 29900, 100);
  assert.equal(await current(p), 'parade');
  await phase(p, 'ready', 250);
  await p.tap('#start');
  await p.tap('#now');
  await phase(p, 'result');
  await p.tap('#next-event');
  await p.tap('#pause');
  await p.tap('#restart');
  assert.equal(await current(p), 'parade');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Space');
  assert.equal(await p.getAttribute('#arena', 'data-branch'), '0');
  for (let i = 0; i < 4; i++) {
    await phase(p, 'result', 6900);
    assert.deepEqual(await p.locator('.competition-path b').allTextContents(), Array(i + 1).fill('0 p'));
    if (i < 3) await p.tap('#next-event');
  }
  assert.match(await p.textContent('.record'), /Totalt 0 poäng.*973 p/);
  assert.deepEqual((await saved(p)).competitionBest, [973, 0, 0]);
  await p.tap('#menu-link');
  assert.equal(await p.textContent('#score'), '0');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.event), '5');
  await p.tap('[data-event="0"]');
  assert.equal(await p.getAttribute('[data-mode="rounds"]', 'aria-pressed'), 'true');
  assert.equal(await p.locator('.competition-path:visible').count(), 0);
});

async function openCourse(p, index) {
  await p.tap('[data-event="' + index + '"]');
  assert.deepEqual(await p.locator('[data-mode]').allTextContents(), ['Banor', 'Kör fritt', 'Planera varv']);
  assert.equal(await p.getAttribute('[data-mode][aria-pressed="true"]', 'data-mode'), 'rounds');
  assert.equal(await p.locator('[data-round]').count(), 8);
  assert.ok(await p.isHidden('.levels'));
}
test('Banor öppnas först även med gamla lägesval och fortsätter på nästa upplåsta varv', async (t) => {
  const p = await openGame(t, 1024, 768, true, () => {
    if (localStorage.getItem('gympastjarnan-1')) return;
    localStorage.setItem(
      'gympastjarnan-1',
      JSON.stringify({
        modes: ['plan', 'free', 'free', 'plan'],
        roundScores: [[250], [240, 280], [], [258, 256, 265]],
      })
    );
  });
  for (const [index, round] of [
    [0, 1],
    [1, 2],
    [3, 3],
  ]) {
    await openCourse(p, index);
    assert.equal(await p.getAttribute('[data-round][aria-pressed="true"]', 'data-round'), String(round));
    await p.tap('[data-mode="free"]');
    await p.tap('#start');
    await p.tap('#pause');
    await p.tap('#restart');
    assert.equal(await p.getAttribute('[data-mode="free"]', 'aria-pressed'), 'true');
    await p.tap('#home');
  }
  await p.reload();
  await openCourse(p, 3);
  assert.equal(await p.locator('[data-round].cleared').count(), 3);
});
test('Banor från stillastående, fel val, klocka, omstart, repris och sparad upplåsning', async (t) => {
  const p = await openGame(t, 820, 1180, true);
  await start(p, 0, 2, true, 'free');
  await p.tap('#home');
  await openCourse(p, 0);
  assert.equal(await p.locator('[data-round]:disabled').count(), 7);
  assert.equal(await p.textContent('.goal-copy'), 'Flickis → Landa');
  assert.match(await p.textContent('.setup h2'), /Varv 1 av 8.*4 s per val/);
  await p.tap('#start');
  assert.equal(await countdown(p), '4,0 s');
  assert.match(await p.textContent('#instruction'), /Flickis/);
  await p.tap('[data-choice="2"]');
  assert.equal(await current(p), 'fall');
  await phase(p, 'result');
  assert.equal(await stars(p), 0);
  assert.match(await p.textContent('.record'), /Du valde ”Hjulning”.*”Flickis”/);
  assert.deepEqual((await saved(p)).roundScores[0], []);
  assert.ok(await p.isHidden('#next-round'));
  await p.tap('#retry');
  await skip(p, 1050);
  assert.equal(await countdown(p), '3,0 s');
  await p.tap('#pause');
  await skip(p, 8500);
  assert.match(await p.textContent('.pause-copy'), /Flickis → Landa/);
  await p.tap('#resume');
  await skip(p, 3000);
  assert.equal(await countdown(p), '0,1 s');
  await skip(p, 50);
  assert.equal(await current(p), 'fall');
  await phase(p, 'result');
  assert.match(await p.textContent('.record'), /Tiden tog slut.*Flickis.*4 sekunder/);
  await p.tap('#retry');
  await pick(p, 'Flickis', true);
  await phase(p, 'floor');
  await p.tap('#now');
  await phase(p, 'result');
  assert.match(await p.textContent('.record'), /För tidigt/);
  assert.deepEqual((await saved(p)).roundScores[0], []);
  await p.tap('#retry');
  await pick(p, 'Flickis', true);
  await timeAction(p, 'Flickis', true);
  await phase(p, 'free-floor');
  assert.equal(await countdown(p), '4,0 s');
  await pick(p, 'Landa', true);
  await timeAction(p, 'Landa!', true);
  await phase(p, 'result');
  assert.equal(await stars(p), 3);
  assert.match(await p.textContent('.record'), /Varv 2 upplåst!.*3,6 s/);
  const score = (await saved(p)).roundScores[0];
  assert.equal(score.length, 1);
  await p.tap('#replay');
  assert.match(await p.textContent('#instruction'), /Ta sats/);
  await skip(p, 3000);
  assert.match(await p.textContent('#instruction'), /Flickis/);
  await p.tap('#back-result');
  await p.tap('#next-round');
  assert.equal(await p.textContent('.goal-copy'), 'Rondat → Flickis → Landa');
  assert.equal(await p.locator('[data-round]:disabled').count(), 6);
  await p.reload();
  await p.evaluate(() => window.Gymnast.ready);
  await p.tap('[data-event="0"]');
  assert.equal(await p.getAttribute('[data-mode="rounds"]', 'aria-pressed'), 'true');
  assert.equal(await p.getAttribute('[data-round="1"]', 'aria-pressed'), 'true');
  await p.tap('#start');
  assert.equal(await countdown(p), '3,6 s');
  await p.tap('#pause');
  await p.tap('#restart');
  assert.equal(await p.getAttribute('[data-round="1"]', 'aria-pressed'), 'true');
  await p.tap('[data-round="0"]');
  await p.tap('#start');
  await skip(p, 4100);
  await phase(p, 'result');
  await p.tap('#retry');
  assert.match(await p.textContent('#sequence'), /Varv 1/);
  assert.deepEqual((await saved(p)).roundScores[0], score);
  await p.tap('#home');
  await p.tap('[data-event="0"]');
  await p.tap('[data-mode="free"]');
  assert.equal(await p.getAttribute('[data-level="2"]', 'aria-pressed'), 'true');
  await p.tap('#start');
  assert.equal(await countdown(p), '2,0 s');
  await p.tap('#home');
  await p.tap('[data-event="2"]');
  assert.equal(await p.locator('[data-mode]').count(), 0);
});

test('Banor kräver rätt riktning, hopp och skruv, även när valet görs i luften', async (t) => {
  const p = await openGame(t, 1024, 768, true);
  await openCourse(p, 3);
  await p.tap('#start');
  for (const [correct, wrong, required] of [
    [[], 'Salto bakåt', 'Hopp'],
    [['Hopp'], 'Rakt hopp', 'Stjärnhopp'],
    [['Hopp', 'Stjärnhopp'], 'Helskruv', 'Ingen skruv'],
  ]) {
    await timeAction(p, 'Hoppa!', true);
    for (const name of correct) await pick(p, name, true);
    await until(p, '[data-choice]:enabled');
    await p.locator('[data-choice]:enabled').filter({ hasText: wrong }).tap();
    assert.equal(await current(p), 'fall');
    await phase(p, 'result');
    assert.match(await p.textContent('.record'), new RegExp('Du valde ”' + wrong + '”.*”' + required + '”'));
    assert.equal(await stars(p), 0);
    assert.deepEqual((await saved(p)).roundScores[3], []);
    await p.tap('#retry');
  }
  await timeAction(p, 'Hoppa!', true);
  await pick(p, 'Hopp', true);
  await pick(p, 'Stjärnhopp', true);
  await phase(p, 'twist');
  await skip(p, 4000);
  await phase(p, 'result');
  assert.match(await p.textContent('.record'), /Tiden tog slut.*Ingen skruv/);
  assert.equal(await p.locator('#next-round').count(), 0);
});

// Use the same buttons a player sees. The expected sequence comes from the
// course definition, independently of the in-game check for each prompt.
for (const [branchIndex, name] of [
  [0, 'Matta'],
  [1, 'Hopp'],
  [3, 'Trampolin'],
]) {
  test('Hela banan i ' + name + ' går att klara från första valet till pokalen', async (t) => {
    const p = await openGame(t, 1024, 768, true);
    const lane = courses[branchIndex];
    assert.equal(await p.textContent('[data-event="' + branchIndex + '"] .event-name'), name);
    await openCourse(p, branchIndex);
    assert.equal(await p.textContent('.branch span'), name);
    for (const [index, round] of lane.entries()) {
      const { plan, seconds } = round;
      const expected = [...plan.map((m) => describe(m)), 'Landa'].join(' → ');
      assert.equal(await p.textContent('.goal-copy'), expected);
      assert.equal(await p.getAttribute('[data-round="' + index + '"]', 'aria-pressed'), 'true');
      assert.equal(await p.locator('[data-round].cleared').count(), index);
      assert.equal(await p.locator('[data-round]:disabled').count(), lane.length - index - 1);
      await p.tap('#start');
      const choose = async (label) => {
        await until(p, '[data-choice]:enabled');
        assert.equal(await countdown(p), seconds.toFixed(1).replace('.', ',') + ' s');
        assert.equal(await p.textContent('#instruction'), 'Välj ”' + label + '”');
        assert.ok((await p.locator('[data-choice]').count()) >= 2);
        await pick(p, label, true);
      };
      if (branchIndex !== 0) await timeAction(p, 'Hoppa!', true);
      for (const [i, move] of plan.entries()) {
        if (branchIndex === 0) {
          const label = move.kind === 'flip' ? (move.back ? 'Salto' : 'Frivolt') : describe(move);
          await choose(label);
          await timeAction(p, label, true);
        }
        if (branchIndex === 3) {
          if (i) await timeAction(p, 'Studsa!', true);
          await choose(bounceGroups[bounceGroup(move)].title);
        }
        if (move.shape) {
          await choose(describe(move, true));
          await choose(twistLabels[move.twist]);
        }
      }
      if (branchIndex === 0 && plan.at(-1).kind !== 'flip') await choose('Landa');
      await timeAction(p, 'Landa!', true);
      await phase(p, 'result');
      assert.equal(await p.textContent('.result-list'), expected);
      assert.equal(await stars(p), 3);
      assert.equal((await saved(p)).roundScores[branchIndex].length, index + 1);
      if (index + 1 < lane.length) {
        assert.match(await p.textContent('#modal-heading'), new RegExp('Varv ' + (index + 1) + ' klart'));
        await p.tap('#next-round');
      }
    }
    assert.equal(await p.textContent('#modal-heading'), 'Hela banan klar!');
    assert.ok(await p.isVisible('.course-cup'));
    assert.equal(await p.locator('#next-round').count(), 0);
    await p.tap('#new-plan');
    assert.equal(await p.locator('[data-round].cleared').count(), lane.length);
    await p.tap('#home');
    await p.tap('#trophies');
    assert.match(await p.textContent('.badges'), /8\/8 varv/);
  });
}

test('Tävling kräver egen gymnast, även med genväg och från topplistorna', async (t) => {
  const p = await openGame(t, 390, 844, true);
  await p.keyboard.press('6');
  assert.ok(await p.isVisible('#nickname'));
  assert.ok(await p.isHidden('#arena'));
  await p.tap('.dismiss');
  await p.tap('#rankings');
  assert.match(await p.textContent('.list-caption'), /den här enheten/);
  await p.tap('[data-list-level="2"]');
  await p.tap('#list-play');
  await p.fill('#nickname', 'Lova');
  await p.tap('#save-avatar');
  assert.equal(await current(p), 'parade');
  await p.tap('#skip-parade');
  assert.equal(await p.getAttribute('[data-level="2"]', 'aria-pressed'), 'true');
  await p.tap('#home');
  await p.tap('#athletes');
  await p.getByRole('button', { name: 'Leo' }).tap();
  await p.tap('[data-event="5"]');
  assert.ok(await p.isHidden('#arena'));
  assert.match(await p.textContent('#compete-custom'), /Lova/);
  await p.tap('#compete-custom');
  assert.equal(await current(p), 'parade');
  assert.equal((await saved(p)).id, 3);
});

async function connectedGame(t, server, name, width = 390, height = 844) {
  const p = await openGame(t, width, height, true, undefined, 'reduce', server);
  await p.tap('#custom');
  await p.fill('#nickname', name);
  await p.tap('#save-avatar');
  return p;
}

async function beginCompetition(p, alias, level = 0) {
  await p.tap('[data-event="5"]');
  await p.tap('#skip-parade');
  await p.tap('[data-level="' + level + '"]');
  await p.tap('#start');
  if (alias) {
    await p.fill('#alias', alias);
    await p.tap('#share-score');
  }
  await phase(p, level === 0 ? 'floor' : 'free-floor');
}

async function completeCard(p, hit = [true, false, false, false]) {
  const guided = (await current(p)) === 'free-floor';
  const actions = [
    ['Rondat', 'Flickis', 'Grupperad salto', 'Landa!'],
    ['Hoppa!', 'Helskruv', 'Landa!'],
    [],
    ['Stjärnhopp', 'Grupperad volt', 'Grupperad salto', 'Landa!'],
  ];
  for (const [i, names] of actions.entries()) {
    if (i) await p.tap('#next-event');
    if (hit[i]) {
      if (guided) await guidedEvent(p, i);
      else if (i === 2) await holdBalance(p, true);
      else for (const name of names) await timeAction(p, name, true);
    } else if (guided && i === 0) await p.tap('[data-choice="1"]');
    await phase(p, 'result', 9500);
  }
  assert.equal(await p.textContent('#modal-heading'), 'Tävlingen är klar!');
  return (await p.locator('.competition-path b').allTextContents()).map((v) => parseInt(v));
}

test('öppna topplistor mellan två enheter, bara en hel tävling delas, aldrig träning, omstart eller repris', async (t) => {
  const worker = localWorker();
  const server = (await worker.ready).origin;
  t.after(() => worker.dispose());
  const a = await connectedGame(t, server, 'Lokalt Namn');
  const b = await connectedGame(t, server, 'Haren', 1024, 768);
  const sent = [];
  a.on('request', (r) => { if (r.method() === 'POST') sent.push(r.postDataJSON()); });
  await b.tap('#rankings');
  await b.waitForSelector('.no-results');
  await start(a, 1, 0, true);
  for (const name of ['Hoppa!', 'Helskruv', 'Landa!']) await timeAction(a, name, true);
  await phase(a, 'result');
  await a.tap('#menu-link');
  await beginCompetition(a, 'Månen', 1);
  await guidedEvent(a, 0);
  await phase(a, 'result');
  await a.tap('#menu-link');
  assert.deepEqual(sent, []);
  await beginCompetition(a, null, 1);
  const values = await completeCard(a, [true, true, true, true]);
  await a.waitForSelector('#result-lists small:text("Plats 1 totalt")');
  assert.match(sent[0].attempt, /^[a-f0-9]{32}$/);
  assert.deepEqual(sent, [{ athlete: 'custom', alias: 'Månen', level: 1, scores: values, attempt: sent[0].attempt }]);
  assert.ok(values.every((n) => n > 0 && n <= 300));
  await a.tap('#replay');
  await a.tap('#back-result');
  await a.tap('#result-lists');
  await a.waitForSelector('.my-place');
  assert.equal(await a.getAttribute('[data-list-level="1"]', 'aria-pressed'), 'true');
  assert.equal(await a.textContent('.my-place bdi'), 'Månen');
  await a.tap('#list-play');
  assert.equal(await a.textContent('#modal-heading'), 'Tävlingen är klar!');
  assert.equal(sent.length, 1);
  await a.tap('#menu-link');
  await b.tap('#refresh-lists');
  await b.waitForSelector('.no-results');
  await b.tap('[data-list-level="1"]');
  await b.waitForSelector('.list-body li');
  assert.equal(await b.locator('.my-place').count(), 0);
  for (const [i, n] of [...values, values.reduce((a, b) => a + b)].entries()) {
    await b.tap('[data-list="' + i + '"]');
    assert.equal(await b.textContent('.list-body bdi'), 'Månen');
    assert.equal((await b.textContent('.list-body b')).replace(/\D/g, ''), String(n));
  }
  await b.tap('#list-play');
  await b.tap('#skip-parade');
  assert.equal(await b.getAttribute('[data-level="1"]', 'aria-pressed'), 'true');
  await b.tap('#start');
  await b.tap('#share-score');
  await completeCard(b);
  await b.waitForSelector('#result-lists small:text("Plats 2 totalt")');
  await a.reload();
  await a.tap('#rankings');
  await a.waitForSelector('.my-place');
  assert.deepEqual(await a.locator('.list-body bdi').allTextContents(), ['Månen', 'Haren']);
  assert.equal(await a.textContent('.my-place .rank-number'), '1');
  await a.tap('[data-list-level="2"]');
  await a.waitForSelector('.no-results');
  await a.tap('#list-play');
  await a.tap('#skip-parade');
  assert.ok(await a.isChecked('#share-results'));
  await a.locator('#share-results').press('Space');
  assert.equal(await current(a), 'ready');
  assert.ok(!await a.isChecked('#share-results'));
  await a.tap('#start');
  await completeCard(a);
  assert.match(await a.textContent('#result-lists'), /Bara här/);
  assert.equal(sent.length, 1);
  await a.tap('#result-lists');
  await a.waitForSelector('.no-results');
});

test('Tävla igen ger en ny rad och visar den senaste placeringen även när den är sämre', async (t) => {
  const worker = localWorker();
  const server = (await worker.ready).origin;
  t.after(() => worker.dispose());
  const p = await connectedGame(t, server, 'Lova');
  await beginCompetition(p, 'Lova');
  const scores = await completeCard(p);
  await p.waitForSelector('#result-lists small:text("Plats 1 totalt")');
  await p.tap('#again');
  await p.tap('#skip-parade');
  assert.equal(await p.textContent('.sharing-name bdi'), 'Lova');
  assert.ok(await p.isChecked('#share-results'));
  await p.tap('#start');
  await completeCard(p, [false, false, false, false]);
  await p.waitForSelector('#result-lists small:text("Plats 2 totalt")');
  await p.tap('#replay');
  await p.tap('#back-result');
  await p.tap('#result-lists');
  await p.waitForSelector('.my-place');
  for (const event of [4, 0, 1, 2, 3]) {
    await p.tap('[data-list="' + event + '"]');
    assert.deepEqual(await p.locator('.my-place bdi').allTextContents(), ['Lova', 'Lova']);
    const higher = event === 0 || event === 4;
    assert.deepEqual(await p.locator('.my-place .rank-number').allTextContents(), ['1', higher ? '2' : '1']);
    assert.deepEqual(await p.locator('.my-place small').allTextContents(), higher ? ['Du', 'Du · senast'] : ['Du · senast', 'Du']);
  }
  await p.tap('#list-play');
  await p.waitForSelector('#result-lists small:text("Plats 2 totalt")');
  assert.equal((await saved(p)).competitionBest[0], scores[0]);
  await p.reload();
  await p.tap('#rankings');
  await p.waitForSelector('.my-place');
  assert.deepEqual(await p.locator('.my-place b').allTextContents(), [scores[0] + ' p', '0 p']);
});

test('den lokala topplistan hittar senaste tävlingen även nedanför synliga rader', async (t) => {
  const p = await openGame(t, 375, 667, true, () => {
    if (localStorage.getItem('gympastjarnan-1')) return;
    localStorage.setItem('gympastjarnan-1', JSON.stringify({ id: 3, avatar: { name: 'Stjärnan' } }));
    const local = Array.from({ length: 10 }, (_, n) => ({
      level: 0, athlete: 'custom', scores: [300 - n, 300, 300, 300],
    }));
    localStorage.setItem('gympastjarnan-topplistor-1', JSON.stringify({ local }));
  });
  await beginCompetition(p, null);
  await completeCard(p);
  await p.tap('#result-lists');
  await p.waitForSelector('#list-info button');
  assert.equal(await p.locator('.my-place').count(), 11);
  assert.equal(await p.textContent('#list-info button'), 'Visa min plats · 11');
  await p.tap('#list-info button');
  const latest = p.locator('.my-place').filter({ hasText: 'Du · senast' });
  assert.equal(await latest.locator('.rank-number').textContent(), '11');
  assert.ok(await latest.evaluate((el) => {
    const bounds = el.parentElement.getBoundingClientRect();
    const row = el.getBoundingClientRect();
    return row.top >= bounds.top - 1 && row.bottom <= bounds.bottom + 1;
  }));
  await p.reload();
  await p.tap('#rankings');
  await p.waitForSelector('.my-place');
  assert.equal(await p.locator('.my-place').count(), 11);
});

test('frivillig delning och egna resultat när två spelare använder samma smeknamn', async (t) => {
  const worker = localWorker();
  const server = (await worker.ready).origin;
  t.after(() => worker.dispose());
  const p = await connectedGame(t, server, 'Hemlig');
  await p.tap('[data-event="5"]');
  await p.tap('#skip-parade');
  await p.tap('#start');
  await p.fill('#alias', 'Förnamn Efternamn');
  await p.tap('#share-score');
  assert.equal(await p.getAttribute('#alias', 'aria-invalid'), 'true');
  await p.tap('#play-private');
  await completeCard(p);
  assert.deepEqual((await (await fetch(server + '/v1/results?level=0')).json()).boards[4], []);
  await p.tap('#menu-link');
  await beginCompetition(p, 'Kometen');
  await completeCard(p);
  await p.waitForSelector('#result-lists small:text("Plats 1 totalt")');
  await p.tap('#menu-link');
  const b = await connectedGame(t, server, 'Kometen', 844, 390);
  await beginCompetition(b, 'Kometen');
  await completeCard(b);
  await b.waitForSelector('#result-lists small:text("Plats 1 totalt")');
  await b.tap('#result-lists');
  await b.waitForSelector('.my-place');
  assert.deepEqual(await b.locator('.list-body bdi').allTextContents(), ['Kometen', 'Kometen']);
  assert.equal(await b.locator('.my-place').count(), 1);
  await b.tap('#list-play');
  await b.tap('#menu-link');
  await p.tap('#rankings');
  await p.tap('#list-account');
  await p.tap('#change-alias');
  await p.fill('#alias', 'Kometen2');
  await p.tap('#share-score');
  await p.waitForSelector('.my-place bdi:text("Kometen2")');
  const c = await openGame(t, 768, 1024, true, undefined, 'reduce', server);
  await c.tap('#rankings');
  await c.waitForSelector('.list-body bdi:text("Kometen2")');
  assert.deepEqual(await c.locator('.rankings .primary-row button').allTextContents(), ['Tävla']);
  assert.equal(await c.locator('.my-place').count(), 0);
  await p.reload();
  await p.tap('#rankings');
  await p.waitForSelector('.my-place bdi:text("Kometen2")');
  await p.getByRole('button', { name: 'Mina resultat' }).tap();
  assert.equal(await p.locator('.ranking-settings input, .ranking-settings details').count(), 0);
  await p.tap('#erase');
  await p.tap('#confirm-erase');
  await p.waitForSelector('.list-body li');
  assert.deepEqual(await p.locator('.list-body bdi').allTextContents(), ['Kometen']);
  assert.equal(await p.locator('.my-place').count(), 0);
  assert.deepEqual(await p.locator('.rankings .primary-row button').allTextContents(), ['Tävla']);
});

test('nätavbrott vid målgång köar rätt tävling och skickar den efter omladdning', async (t) => {
  const worker = localWorker();
  const server = (await worker.ready).origin;
  t.after(() => worker.dispose());
  const p = await connectedGame(t, server, 'Venus');
  await beginCompetition(p, 'Venus', 2);
  await p.route('**/v1/results*', (route) => route.abort());
  const values = await completeCard(p, [false, true, false, false]);
  await p.waitForSelector('#result-lists small:text("Väntar på nätet")');
  assert.deepEqual((await (await fetch(server + '/v1/results?level=2')).json()).boards[4], []);
  await p.unroute('**/v1/results*');
  await p.reload();
  await p.tap('#rankings');
  await p.waitForSelector('.my-place');
  assert.equal(await p.textContent('.my-place bdi'), 'Venus');
  assert.equal(await p.textContent('.my-place b'), values[1] + ' p');
});
