'use strict';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const svg = (id, css = '') =>
  '<svg class="icon ' + css + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
const stars = (count) => [0, 1, 2].map((n) => (count > n ? svg('star', 'earned') : svg('empty'))).join('');
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const names = ['Mira', 'Ayla', 'Leo'];
const levels = ['Lätt', 'Medel', 'Svår'];
const { choiceSeconds, quickSeconds, scoreSeries } = Gymnast.scoring;
const hasTargets = (m) => !!m.round || m.mode === 'guided';
const hasChoiceLimit = (m) => !!m.round ||
  (m.level === 2 && (m.mode === 'free' || m.mode === 'guided') && m.branch !== 2);
const choiceRule = 'Du har ' + choiceSeconds + ' sekunder per val. Hinner du inte välja ramlar du.';
const competitionRules = [
  'Ett försök per gren. Samla upp till 1 200 poäng!',
  'Du väljer utan tidspress. Fel val ger 0 poäng i grenen.',
  choiceSeconds + ' sekunder per val. Upp till 240 p för tajming och 60 p för snabbhet.',
];
const secondsText = (seconds) => String(seconds).replace('.', ',');
const { courses, readRoundScores, roundTarget } = Gymnast.rounds;
const { clip: danceClip, sections, timeText, soundtrack } = Gymnast.dance;
const danceAudio = $('#dance-audio');
const paradeAudio = $('#parade-audio');
const paradeMusic = soundtrack(paradeAudio);
const {
  teamFloor,
  teamVault,
  teamBounces,
  bounceGroup,
  bounceGroups,
  validBounces,
  describe,
  choices,
  makeClip,
  locateClip,
  validFloor,
  validVault,
  shapes,
  vaultShapes,
  shapeNames,
  twistLabels,
  allowedTwists,
} = Gymnast.program;
// Only competitive events have levels, medals and stored scores.
const branches = [
  {
    title: 'Matta',
    color: 'purple',
    intro: 'Bygg en serie',
    competitionPlan: teamFloor,
    competitionHint: 'Tryck i det gröna för varje rörelse och när du landar.',
    rule: 'Välj rörelser medan du springer eller planera en serie. Tryck när pilen är i det gröna fältet.',
  },
  {
    title: 'Hopp',
    color: 'coral',
    intro: 'Hoppa med trampett',
    competitionPlan: [teamVault],
    competitionHint: 'Tryck i det gröna för avstamp, helskruv och landning.',
    rule: 'Ta sats och tryck på Hoppa i det gröna. Välj volt och skruv i luften eller före start.',
  },
  {
    title: 'Handstående',
    color: 'turquoise',
    intro: 'Håll balansen',
    competitionHint: 'Håll stjärnan i det gröna med korta tryck på pilarna.',
    rule: 'Håll stjärnans mitt i det gröna fältet. Styr med korta tryck på pilarna.',
  },
  {
    title: 'Trampolin',
    color: 'violet',
    intro: 'Tre hopp i rad',
    competitionPlan: teamBounces,
    competitionHint: 'Tajma tre hopp och landningen i det gröna.',
    rule: 'Börja med en liten studs. Tajma tre hopp och landa. Välj mellan hopp, volter framåt och saltor bakåt.',
  },
];
const competitionEvent = 5;
const key = 'gympastjarnan-1';
const modal = $('#modal');
let match = null;
let dismissAction = null;
let persistent = true;

// Gameplay, training and the avatar stay on this device. The public lists
// have a separate identity and only accept finished competitions.
function loadPlayer() {
  let data;
  try {
    data = JSON.parse(localStorage.getItem(key));
  } catch {
    persistent = false;
  }
  const avatar = Gymnast.look.readAvatar(data?.avatar);
  return {
    avatar,
    id: avatar && data.id === 3 ? 3 : names[data?.id] && Number.isInteger(data.id) ? data.id : 0,
    sound: data?.sound !== false,
    competitionLevel: levels.includes(data?.competitionLevel) ? data.competitionLevel : levels[0],
    competitionBest: levels.map((_, i) => {
      const points = data?.competitionBest?.[i];
      return Number.isInteger(points) && points > 0 && points <= branches.length * 300 ? points : 0;
    }),
    roundScores: readRoundScores(data?.roundScores),
    floor: validFloor(data?.floor),
    vault: validVault(data?.vault),
    bounces: validBounces(data?.bounces),
    routine: Array.isArray(data?.routine)
      ? data.routine.filter((move) => Number.isInteger(move) && move >= 0 && move < 4).slice(0, 6)
      : [],
    level: branches.map((_, i) => (levels.includes(data?.level?.[i]) ? data.level[i] : levels[0])),
    results: branches.map((_, i) =>
      levels.map((_, j) => {
        const result = data?.results?.[i]?.[j];
        const safe = (n, max) => (Number.isInteger(n) ? clamp(n, 0, max) : 0);
        return { stars: safe(result?.stars, 3), points: safe(result?.points, 300) };
      })
    ),
  };
}
const player = loadPlayer();
const athleteName = (id) => (id === 3 ? player.avatar.name : names[id]);
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(player));
  } catch {
    persistent = false;
  }
}
const best = (i) => Math.max(...player.results[i].map((r) => r.stars));
const capacity = branches.length * 3;
const showGoal = 9;
const total = () => branches.reduce((sum, _, i) => sum + best(i), 0);

let audio;
function unlock() {
  if (!player.sound) return;
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (Context && !audio) audio = new Context();
    if (audio?.state === 'suspended') audio.resume().catch(() => {});
  } catch {
    /* The game is equally playable in silence. */
  }
}
function note(freq, length = 0.15, when = 0, end = freq, volume = 0.064) {
  if (!player.sound || !audio) return;
  const start = audio.currentTime + when;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(freq, start);
  oscillator.frequency.exponentialRampToValueAtTime(end, start + length * 0.82);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(envelope).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + length + 0.01);
}
function ding() {
  note(567, 0.12, 0, 832);
}
function chime(final = false) {
  (final ? [523, 659, 784, 1047, 784, 1175, 1319] : [659, 830, 988]).forEach((freq, i) =>
    note(freq, 0.35, i * 0.095)
  );
}
function updateSound() {
  danceAudio.muted = paradeAudio.muted = !player.sound;
  const button = $('#sound');
  button.innerHTML = svg(player.sound ? 'loud' : 'muted');
  button.title = player.sound ? 'Stäng av ljudet' : 'Slå på ljudet';
  button.setAttribute('aria-label', button.title);
}
function setSound(enabled) {
  player.sound = enabled;
  if (enabled) {
    unlock();
    if (match?.mode !== 'dance' && match?.branch !== competitionEvent) ding();
  } else if (audio?.state === 'running') audio.suspend().catch(() => {});
  updateSound();
  if (match?.phase === 'parade') syncParadeMusic(match);
  save();
}
function updateMenu() {
  $('#score').textContent = total();
  $('#show').hidden = total() < showGoal;
  $('.denominator').textContent = '/ ' + capacity;
  $('#scores').setAttribute('aria-label', total() + ' av ' + capacity + ' stjärnor. Visa mina medaljer');
  branches.forEach((branch, i) => {
    const el = $('[data-event="' + i + '"]');
    el.querySelector('.stars').innerHTML = stars(best(i));
    el.setAttribute('aria-label', branch.title + ', ' + best(i) + ' av 3 stjärnor');
  });
  const art = $('.hero-art .athlete-art');
  art.dataset.id = player.id;
  if (player.id === 3) {
    const key = Gymnast.look.appearanceKey(player.avatar);
    if (art.dataset.look !== key) {
      const hero = document.createElement('canvas');
      Gymnast.paintAvatar(hero, player.avatar, 'hero');
      art.replaceChildren(hero);
      art.dataset.look = key;
    }
  }
  $('#athletes').setAttribute('aria-label', 'Byt gymnast. Nu spelar du med ' + athleteName(player.id));
  $('#athletes span').textContent = player.id === 3 ? athleteName(3) : 'Byt gymnast';
  $('#custom span').textContent = player.id === 3 ? 'Ändra' : player.avatar ? 'Min gymnast' : 'Skapa egen';
  updateSound();
}
function setupMenu() {
  const sparks = [
    [3, 21, 3],
    [8, 60, 5],
    [11, 67, 2],
    [14, 81, 3],
    [19, 4, 2],
    [41, 83, 4],
    [33, 89, 2],
    [69, 69, 2.4],
    [76, 52, 5],
    [83, 44, 2.7],
    [95, 24, 3],
    [92, 73, 3],
    [64, 9, 3],
    [21, 64, 3.8],
    [56, 91, 2.5],
  ];
  $('#twinkles').innerHTML = sparks
    .map(
      ([x, y, w], i) =>
        '<svg style="left:' +
        x +
        '%;top:' +
        y +
        '%;width:' +
        w +
        '%;animation-delay:-' +
        i * 0.27 +
        's"><use href="#shine"/></svg>'
    )
    .join('');
  updateMenu();
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock);
  $('#sound').onclick = () => setSound(!player.sound);
  $('#athletes').onclick = chooseAthlete;
  $('#custom').onclick = () => openCreator();
  $('#show').onclick = studio;
  $('#scores').onclick = $('#trophies').onclick = showAwards;
  $('#rankings').onclick = () => rankings.open();
  $('#help').onclick = showRules;
  $$('.event').forEach((el) => {
    el.onclick = () => prepare(Number(el.dataset.event));
  });
  $('#home').onclick = goHome;
  $('#pause').onclick = pause;
}

// Native dialogs provide focus containment and restore the previous control.
function showDialog(title, content, onDismiss = null, withClose = true) {
  dismissAction = onDismiss;
  modal.className = '';
  const close = withClose ? '<button class="dismiss" aria-label="Stäng">' + svg('close') + '</button>' : '';
  $('.dialog-body').innerHTML = '<h2 id="modal-heading"></h2>' + content + close;
  $('#modal-heading').textContent = title;
  if (withClose) $('.dismiss').onclick = dismissDialog;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function closeDialog() {
  dismissAction = null;
  if (modal.open) modal.close();
}
function dismissDialog() {
  const action = dismissAction;
  closeDialog();
  action?.();
  if (match?.phase !== 'parade') ding();
}
modal.oncancel = (e) => {
  e.preventDefault();
  dismissDialog();
};
modal.onclick = (e) => {
  if (e.target === modal) dismissDialog();
};

function selectAthlete(id) {
  player.id = id;
  save();
  updateMenu();
  closeDialog();
  $('.hero-art').classList.add('switch');
  $('.hero-art').onanimationend = () => $('.hero-art').classList.remove('switch');
  note(480, 0.19, 0, 800);
}
function chooseAthlete() {
  ding();
  const ids = player.avatar ? [0, 1, 2, 3] : [0, 1, 2];
  const people = ids.map(
    (id) =>
      '<button class="person" aria-pressed="' +
      (id === player.id) +
      '"><span class="portrait" data-id="' +
      id +
      '">' +
      (id === 3 ? '<canvas></canvas>' : '') +
      (id === player.id ? svg('check') : '') +
      '</span><span class="player-name"></span></button>'
  );
  showDialog(
    'Välj gymnast',
    '<div class="roster">' +
      people.join('') +
      '</div><button class="action purple" id="my-gymnast">' +
      svg('pencil') +
      (player.avatar ? 'Ändra min gymnast' : 'Skapa egen gymnast') +
      '</button>'
  );
  modal.className = 'roster-dialog';
  $$('.person').forEach((el, i) => {
    el.querySelector('.player-name').textContent = athleteName(i);
    if (i === 3) Gymnast.paintAvatar(el.querySelector('canvas'), player.avatar, 'portrait');
    el.onclick = () => selectAthlete(i);
  });
  $('#my-gymnast').onclick = () => openCreator(true);
}
function openCreator(fromRoster = false, onCreated = null) {
  ding();
  showDialog(
    onCreated ? 'Skapa din tävlingsgymnast' : player.avatar ? 'Min gymnast' : 'Skapa gymnast',
    '<div class="look-editor"></div>',
    fromRoster ? chooseAthlete : null
  );
  modal.className = 'creator';
  Gymnast.editAvatar(
    $('.look-editor'),
    player.avatar,
    persistent,
    (avatar) => {
      player.avatar = avatar;
      selectAthlete(3);
      onCreated?.();
    },
    ding
  );
}
function showRules() {
  ding();
  const rules = branches.map(
    (b, i) =>
      '<div class="rule ' +
      b.color +
      '"><span class="event-art" data-art="' +
      i +
      '"></span><div><h3>' +
      b.title +
      '</h3><p>' +
      b.rule +
      '</p></div></div>'
  );
  showDialog(
    'Så spelar du',
    '<div class="rules">' +
      rules.join('') +
      '</div>' +
      '<p><strong>Tävling</strong> börjar med ' + Gymnast.paradeDuration + ' sekunders defilering. Samla upp till 1 200 poäng i de fyra grenarna. Du får ett försök per gren och går vidare även om du ramlar.</p>' +
      '<p>På <strong>Medel</strong> och <strong>Svår</strong> väljer du rätt rörelser och skruvar i Matta, Hopp och Trampolin. Fel val ger 0 poäng i grenen. På Svår har du 2 sekunder per val. Svara rätt inom en halv sekund för att få alla 60 snabbhetspoäng!</p>' +
      '<p><strong>Topplistor</strong> räknar bara hela tävlingar med en egen gymnast. Varje tävling får en egen rad, så du kan vara med flera gånger med samma smeknamn. Lika poäng ger delad plats.</p>' +
      '<p><strong>Fristående</strong> är en uppvisning till musik utan poäng. Se hela programmet eller öva på en del i taget.</p>' +
      '<p>I Banor väljer du rätt rörelser innan tiden går ut. Klara ett varv för att låsa upp nästa!</p>' +
      '<p>Tryck på knappen eller mellanslag i det gröna fältet. Missar du ramlar du.</p>' +
      '<p>Tre stjärnor ger en medalj. Vid nio kan du göra en egen show!</p>' +
      '<button class="action purple" id="understood">Jag är redo! ' +
      svg('check') +
      '</button>'
  );
  $('#understood').onclick = dismissDialog;
}
function showAwards() {
  ding();
  const medallions = branches.map((b, i) => {
    const earned = best(i) === 3;
    const top = player.results[i].findLastIndex((r) => r.stars === 3);
    const status = earned
      ? levels[top] + ' · ' + player.results[i][top].points + ' poäng'
      : best(i) === 2
        ? 'En stjärna kvar'
        : 3 - best(i) + ' stjärnor kvar';
    return (
      '<div class="badge-row ' +
      b.color +
      '"><span class="event-art" data-art="' +
      i +
      '"></span>' +
      '<div class="badge-copy"><h3>' +
      b.title +
      '</h3><span class="stars">' +
      stars(best(i)) +
      '</span><div><small>' +
      status +
      (player.roundScores[i].length
        ? ' · ' + player.roundScores[i].length + '/' + courses[i].length + ' varv'
        : '') +
      '</small></div></div>' +
      svg('medal', earned ? 'cup' : 'cup locked') +
      '</div>'
    );
  });
  showDialog(
    'Mina medaljer',
    '<p>' +
      (total() === capacity
        ? 'Alla tolv stjärnor! Du är en gympastjärna!'
        : 'Du har ' +
          total() +
          ' av ' +
          capacity +
          ' stjärnor. ' +
          (total() >= showGoal ? 'Din show är upplåst!' : 'Vid nio stjärnor kan du göra en egen show!')) +
      '</p><div class="badges">' +
      medallions.join('') +
      '</div>' +
      (player.competitionBest.some(Boolean)
        ? '<h3>Tävlingsrekord</h3><p>' + levels.map((label, i) =>
            player.competitionBest[i] ? label + ' ' + player.competitionBest[i] + ' p' : ''
          ).filter(Boolean).join(' · ') + '</p>'
        : '') +
      (total() >= showGoal
        ? '<button id="open-studio" class="action purple">' + svg('music') + 'Min show</button>'
        : '') +
      (persistent ? '' : '<p>Stjärnorna finns kvar så länge spelet är öppet.</p>')
  );
  if ($('#open-studio')) $('#open-studio').onclick = studio;
}

// A single, pausable clock drives both movement and cues. A suspended game
// never advances a timer in the background or finishes a previous animation.
const arena = $('#arena');
const controls = $('#controls');
const instruction = $('#instruction');
const track = $('#sequence');
const feedback = $('#feedback');
const input = new Map();
let frameId = 0;
let lastFrame = 0;

function phase(value) {
  match.phase = value;
  arena.dataset.phase = value;
}
function say(title, detail = '') {
  if (instruction.textContent === title + detail) return;
  instruction.textContent = title;
  if (detail) {
    const line = document.createElement('span');
    line.textContent = detail;
    instruction.append(line);
  }
}
function message(text, duration = 0) {
  feedback.textContent = text;
  feedback.classList.remove('pop');
  if (text) {
    void feedback.offsetWidth;
    feedback.classList.add('pop');
  }
  match.clearAt = duration > 0 ? match.time + duration : 0;
}
let engine = null,
  canDraw = false;
Gymnast.ready.then(() => {
  canDraw = true;
  if (match) render();
});

function animate(kind, duration, then, options = {}) {
  match.anim = { kind, duration, then, t: 0, ...options };
}
function delay(duration, then) {
  animate('wait', duration, then);
}

function sceneState(m) {
  const view = {
    id: m.person,
    avatar: m.person === 3 ? player.avatar : null,
    branch: m.branch,
    time: m.time,
    clip: m.clip || { kind: 'idle' },
    t: m.anim?.t || 0,
  };
  const w = arena.clientWidth,
    h = arena.clientHeight;
  const portrait = h >= w;
  const small = h < 480;
  if (m.branch === competitionEvent) {
    view.branch = 4; // The team marches across the open floor.
    view.clip = { kind: 'parade', ready: m.phase === 'ready', reduced: m.reduced };
    if (portrait && view.clip.ready) view.bottom = controls.offsetTop / h;
    return view;
  }
  if (m.mode === 'dance') {
    const ready = m.phase === 'ready';
    const time = ready ? Gymnast.dance.balanceTime : m.replay.time;
    view.clip = danceClip;
    view.time = time;
    view.t = time / danceClip.duration;
    view.view = ready ? 0 : m.replay.angle;
    view.width = 2.26;
    if (ready) {
      const { x, z } = Gymnast.dance.preview;
      const span = portrait ? 3.72 : Math.max(2.31, 3.92 * h / w);
      view.lens = {
        x: x + (portrait ? 0 : 0.26 * span * w / h),
        z, y: 0.64, span, azimuth: 0, altitude: 0.13,
      };
      view.shift = portrait ? 0.1 : -0.045;
      if (portrait) view.safe = [0.14, controls.offsetTop / h - 0.04];
    } else {
      const bottom = controls.offsetTop / h - 0.025;
      const top = portrait ? 0.19 : 0.146;
      view.safe = [top, bottom];
      view.shift = (1 - top - bottom) / 2;
      view.space = small ? 1.16 : 1.04;
    }
  } else if (m.phase === 'ready') {
    const bed = m.branch === 3;
    const x = bed ? Gymnast.BED_X : m.branch === 2 ? Gymnast.BALANCE_X - 0.83 : 0;
    const y = bed ? Gymnast.BED_HEIGHT : 0;
    view.clip = { kind: 'idle', x, y, yaw: 25, bed };
    view.t = m.time;
    const span = portrait ? 4.6 : 2.61;
    view.lens = {
      x: x + (portrait ? 0 : (0.257 * span * w) / h),
      y: y + 0.85,
      span,
      azimuth: 0.53,
      altitude: bed ? 0.184 : 0.11,
    };
    view.shift = portrait ? 0.205 : -0.038;
    view.width = portrait ? 2.06 : 2.5;
    if (portrait && m.mode === 'rounds') {
      // The final series may take an extra line on a narrow tablet.
      view.safe = [0.115, Math.max(0.31, controls.offsetTop / h - 0.021)];
    }
  } else if (m.phase === 'replay') {
    const r = m.replay;
    const pose = locateClip(m.timeline, r.time);
    view.clip = pose.clip;
    view.t = pose.t;
    view.time = r.time;
    view.view = r.angle;
    view.shift = portrait ? 0.06 : 0.052;
    view.space = small ? 1.19 : 1.085;
    view.safe = [portrait ? 0.201 : 0.15, portrait ? 0.741 : 0.76];
  } else if (m.phase === 'fall' || (m.phase === 'result' && m.failed)) {
    view.clip = m.segment.clip;
    view.t = m.progress;
    view.space = portrait ? 1.22 : 1.133;
    view.safe = portrait ? [0.286, 0.696] : [0.216, 0.749];
    if (m.reduced && m.branch < 2) view.view = 1;
  } else if (m.branch === 2) {
    if (m.phase === 'balance' || m.upside) {
      const lean = m.phase === 'finish' ? m.lean * (1 - (m.anim?.t ?? 1)) : m.lean;
      view.clip = { kind: 'hold', x: Gymnast.BALANCE_X, lean: lean ?? 0 };
      view.t = 0;
    } else if (m.anim?.kind === 'mount' || m.anim?.kind === 'dismount') {
      view.clip = { kind: m.anim.kind, x: Gymnast.BALANCE_X };
    } else {
      view.clip = { kind: 'pose', x: Gymnast.BALANCE_X - 0.83, pose: { arm: 169, flare: 10 } };
    }
    view.shift = portrait ? -0.03 : -0.014;
    view.space = portrait ? 1.21 : 1.108;
    view.safe = [portrait ? 0.307 : 0.248, portrait ? 0.801 : 0.797];
  } else if (m.show) {
    view.t = m.anim?.t ?? 1;
    view.shift = 0.02;
  } else {
    view.clip = m.segment.clip;
    view.t = m.progress;
    view.shift = portrait ? -0.004 : 0.014;
    view.space = portrait ? 1.22 : 1.133;
    // Reserve room for the guide throughout the event, even between
    // prompts, so the camera stays steady as the controls change.
    if (m.mode === 'guided') view.safe = [0.286, portrait ? 0.656 : 0.665];
    else view.safe = portrait ? [0.286, m.mode === 'plan' ? 0.753 : 0.673] : [0.216, 0.749];
    if (m.reduced && m.branch !== 3) view.view = 1;
  }
  return view;
}
function render() {
  if (!match || !canDraw || arena.hidden) return;
  if (!engine) {
    engine = Gymnast.create($('#action'));
    $('#action').addEventListener('webglcontextlost', pause);
    $('#action').addEventListener('webglcontextrestored', render);
  }
  engine.draw(sceneState(match));
}

function step(dt) {
  const m = match;
  if (m.phase === 'parade' && !canDraw) return;
  m.time += dt;
  if (m.phase === 'parade') {
    if (m.time >= Gymnast.paradeDuration) finishParade();
    return;
  }
  if (m.clearAt && m.time >= m.clearAt) message('');
  if (m.phase === 'replay') return stepReplay(dt);
  if (m.phase === 'fall') return stepFall(dt);
  if (m.show && m.phase === 'show') playMusic(m);
  if (m.branch === 2 && m.phase === 'balance') {
    const seg = m.timeline.at(-1);
    seg.duration += dt;
    balance(dt);
    seg.samples.push([seg.duration, m.lean]);
    if (m.phase === 'finish') {
      seg.duration += 0.53;
      seg.samples.push([seg.duration, 0]);
    }
    return;
  }
  if (m.branch !== 2 && !m.show && m.phase !== 'ready' && m.phase !== 'result') return stepSeries(dt);
  const a = m.anim;
  if (!a) return;
  a.t = Math.min(1, a.t + dt / a.duration);
  if (a.t === 1) {
    m.anim = null;
    a.then?.();
  }
}
function tick(clock) {
  frameId = 0;
  if (!match || match.paused || match.phase === 'result') return;
  if (match.phase === 'ready' && lastFrame && clock - lastFrame < 39) {
    frameId = requestAnimationFrame(tick);
    return;
  }
  const dt = lastFrame ? Math.max(0, (clock - lastFrame) / 1000) : 0;
  lastFrame = clock;
  // The parade and choice clock keep real time, even on slower screens.
  // Cap other phases so the marker cannot skip over the green zone.
  step(match.phase === 'parade' || (match.cue?.timer && !match.cue.locked) ? dt : Math.min(0.075, dt));
  render();
  if (!match || match.paused || match.phase === 'result' || (match.phase === 'finale' && !match.anim)) return;
  if (match.phase === 'replay' && !match.replay.playing) return;
  const c = match.cue;
  if (c?.options && !c.timer && !c.locked && c.elapsed >= c.seconds) return;
  if (match.phase === 'ready' && (match.mode === 'dance' || reduced.matches || engine?.software)) return;
  frameId = requestAnimationFrame(tick);
}
function runClock() {
  cancelAnimationFrame(frameId);
  lastFrame = 0;
  frameId = requestAnimationFrame(tick);
}
function setView(playing) {
  $('#menu').hidden = playing;
  arena.hidden = !playing;
  arena.className = '';
  delete arena.dataset.phase;
  delete arena.dataset.branch;
  delete arena.dataset.cue;
  $('.game-nav').hidden = !playing;
  for (const id of ['#scores', '#trophies', '#rankings', '#help']) $(id).hidden = playing;
  $('#pause').hidden = track.hidden = true;
  controls.className = '';
  track.className = '';
  for (const el of [controls, feedback, instruction, track]) el.replaceChildren();
  input.clear();
  cancelAnimationFrame(confettiFrame);
  $('#celebrate').width = 1;
}
function goHome() {
  const branch = match?.competition ? competitionEvent : match?.branch;
  if (match?.phase === 'parade') paradeMusic.pause();
  match?.replay?.music?.pause();
  closeDialog();
  cancelAnimationFrame(frameId);
  match = null;
  setView(false);
  updateMenu();
  ding();
  if (branch !== undefined) $('[data-event="' + branch + '"]').focus({ preventScroll: true });
}
function updateBoard() {
  const { stars: count, branch } = match;
  if (branch === competitionEvent) {
    $('.branch span').textContent = 'Tävling';
    $('.branch .stars').innerHTML = svg('cup');
    $('.branch').setAttribute('aria-label', 'Tävling');
    return;
  }
  if (match.mode === 'dance') {
    $('.branch span').textContent = 'Fristående';
    $('.branch .stars').innerHTML = svg('music');
    $('.branch').setAttribute('aria-label', 'Fristående');
    return;
  }
  const title = (match.competition ? (branch + 1) + '/' + branches.length + ' · ' : '') + branches[branch].title;
  $('.branch span').textContent = title;
  $('.branch .stars').innerHTML = stars(count);
  $('.branch').setAttribute('aria-label', title + ' · ' + count + ' av 3 stjärnor');
}
function newGame(branch, level, mode = 'plan', competition = null) {
  closeDialog();
  setView(true);
  arena.dataset.branch = branch;
  arena.classList.toggle('competition', !!competition);
  match = {
    branch,
    level,
    person: player.id,
    reduced: reduced.matches,
    time: 0,
    paused: false,
    mode,
    competition,
    timeline: [],
    stars: 0,
    points: 0,
    ratings: [],
    progress: 0,
    newChampion: false,
  };
  updateBoard();
}
const chip = (label, attr = '', active = false) =>
  '<button class="chip" ' + attr + ' aria-pressed="' + active + '">' + label + '</button>';
const rankings = Gymnast.setupRankings({
  player, branches, levels, svg, chip, showDialog, closeDialog, dismissDialog, ding, compete,
});
const editIcon = () => svg('pencil');
function illustration(o) {
  const basic = { roundoff: 0, wheel: 1, spring: 2, flick: 3, land: 9 };
  const forms = {
    tuck: o.back ? 4 : 5,
    pike: 6,
    layout: 7,
    jump: 8,
    doubleTuck: 5,
    doublePike: 6,
    star: 10,
    tuckJump: 11,
    pikeJump: 12,
    straddle: 13,
  };
  const n = basic[o.kind] ?? forms[o.shape];
  if (n === undefined) return '';
  return (
    '<span class="pose-icon" aria-hidden="true" style="--pose:' +
    n +
    '">' +
    (o.shape?.startsWith('double') ? '<b>2×</b>' : '') +
    '</span>'
  );
}
function trail(series) {
  if (series[0]?.kind === 'rebound') {
    return series.map((move, i) => '<span><b>' + (i + 1) + '</b>' + describe(move) + '</span>').join('');
  }
  return series.map((move) => '<span>' + describe(move) + '</span>').join(svg('right'));
}
function levelPicker() {
  return (
    '<div class="level-title"><span>Svårighetsgrad</span><small id="best"></small></div>' +
    '<div class="levels" role="group" aria-label="Svårighetsgrad">' +
    levels.map((label, i) => chip(label, 'data-level="' + i + '"')).join('') +
    '</div>'
  );
}
function setupLevels(m) {
  const buttons = $$('[data-level]');
  function chooseLevel(i) {
    m.level = i;
    buttons.forEach((el, k) => el.setAttribute('aria-pressed', k === i));
    const best = m.competition ? player.competitionBest[i] : player.results[m.branch][i].points;
    $('#best').textContent = best ? 'Rekord ' + best + ' p' : '';
    if (m.competition) {
      const first = i > 0 ? 'Välj ”' + describe(teamFloor[0]) + '” först. ' : '';
      $('#competition-rule').textContent = first + competitionRules[i];
    } else if (m.branch !== 2) refreshProgram();
  }
  buttons.forEach((el, i) => {
    el.onclick = () => {
      chooseLevel(i);
      ding();
    };
  });
  chooseLevel(m.level);
  $('#start').onclick = start;
}
// Open courses from the main menu. Retries and edits keep the active mode.
function prepare(branch, mode = courses[branch]?.length ? 'rounds' : 'plan', roundIndex) {
  if (branch === 4) return prepareDance();
  if (branch === competitionEvent) return compete();
  const level = levels.indexOf(player.level[branch]);
  newGame(branch, level, mode);
  ding();
  phase('ready');
  const m = match;
  const config = branches[branch];
  if (courses[branch].length) {
    const lastOpen = Math.min(player.roundScores[branch].length, courses[branch].length - 1);
    m.roundIndex = clamp(roundIndex ?? lastOpen, 0, lastOpen);
  }
  controls.innerHTML =
    '<section class="setup ' +
    config.color +
    '" aria-label="Inställningar">' +
    '<div class="team-line">VENDELSÖ GF <i></i> TM 1</div>' +
    '<h2>' +
    config.intro +
    '</h2>' +
    (branch === 2
      ? '<p>' + config.rule + '</p>'
      : '<div class="tabs" role="group" aria-label="Spelsätt">' +
        chip(svg('flag') + 'Banor', 'data-mode="rounds"') +
        chip('Kör fritt', 'data-mode="free"') +
        chip('Planera varv', 'data-mode="plan"') +
        '</div>' +
        '<div id="program"></div>') +
    levelPicker() +
    '<button class="action ' +
    config.color +
    '" id="start">' +
    svg('play') +
    'Starta</button></section>';
  $$('[data-mode]').forEach(
    (el) =>
      (el.onclick = () => {
        m.mode = el.dataset.mode;
        ding();
        refreshProgram();
        render();
      })
  );
  setupLevels(m);
  render();
  runClock();
}
function refreshProgram() {
  const { branch, mode } = match;
  $$('[data-mode]').forEach((el) => el.setAttribute('aria-pressed', el.dataset.mode === mode));
  const box = $('#program');
  const rounds = mode === 'rounds';
  $('.setup').classList.toggle('round-setup', rounds);
  $('.level-title').hidden = $('.levels').hidden = rounds;
  if (rounds) return showRounds();
  $('.setup h2').textContent = branches[branch].intro;
  $('#start').innerHTML = svg('play') + 'Starta';
  if (mode === 'free') {
    if (hasChoiceLimit(match)) {
      const task =
        branch === 0
          ? 'Välj rörelse och tryck i det gröna.'
          : branch === 3
            ? 'Tajma tre studsar och välj i luften.'
            : 'Tajma avstampet och välj i luften.';
      box.innerHTML =
        '<p class="choice-hint"><strong>' +
        choiceSeconds +
        ' sekunder per val</strong>' +
        task +
        ' Hinner du inte välja ramlar du.</p>';
      return;
    }
    box.innerHTML =
      '<p>' +
      (branch === 0
        ? 'Välj en rörelse i taget. Tryck i det gröna för att göra rörelsen och för att landa.'
        : branch === 3
          ? 'Tryck i det gröna för varje studs. Välj hopp och skruv i luften. Du har tre hopp på dig.'
          : 'Tryck på Hoppa i det gröna. Välj hopp och skruv i luften. Tiden saktar ner medan du väljer.') +
      '</p>';
    return;
  }
  box.innerHTML =
    '<button class="edit-program" id="edit-plan"><span class="trail">' +
    trail(branch === 0 ? player.floor : branch === 3 ? player.bounces : [player.vault]) +
    '</span><span class="edit-label">' +
    editIcon() +
    'Ändra</span></button>' +
    '<p>Tryck i det gröna. Missar du ramlar du!</p>';
  $('#edit-plan').onclick = editPlan;
}

function goalText(plan) {
  return [...plan.map((move) => describe(move)), 'Landa'].join(' → ');
}
function showRounds() {
  const m = match;
  const lane = courses[m.branch];
  const scores = player.roundScores[m.branch];
  const index = m.roundIndex;
  const round = lane[index];
  const number = index + 1;
  const done = scores.length === lane.length;
  $('.setup h2').innerHTML =
    '<span>' +
    (done ? svg('cup') : '') +
    'Varv ' +
    number +
    ' av ' +
    lane.length +
    '</span>' +
    '<small>' +
    svg('stopwatch') +
    secondsText(round.seconds) +
    ' s per val</small>';
  const map = lane.map((_, i) => {
    const cleared = i < scores.length;
    const locked = i > scores.length;
    const status = locked ? 'låst' : cleared ? 'klart, ' + scores[i] + ' poäng' : 'upplåst';
    const badge = locked ? svg('lock') : cleared ? svg('check') : '';
    return (
      '<button data-round="' +
      i +
      '" aria-label="Varv ' +
      (i + 1) +
      ', ' +
      status +
      '" aria-pressed="' +
      (i === index) +
      '"' +
      (locked ? ' disabled' : cleared ? ' class="cleared"' : '') +
      '>' +
      (i + 1) +
      (badge ? '<i>' + badge + '</i>' : '') +
      '</button>'
    );
  });
  const steps = [...round.plan, { kind: 'land' }];
  const hint = scores[index]
    ? (done ? 'Hela banan klar!' : 'Varv ' + number + ' klart!') + ' Rekord ' + scores[index] + ' p'
    : 'Välj rätt rörelse och tryck i det gröna!';
  $('#program').innerHTML =
    '<div class="round-map" role="group" aria-label="Välj varv">' +
    map.join('') +
    '</div>' +
    '<div class="round-goal" aria-live="polite"><div class="goal-art" aria-hidden="true">' +
    steps.map(illustration).join(svg('right')) +
    '</div>' +
    '<div class="goal-copy">' +
    goalText(round.plan) +
    '</div></div>' +
    '<p class="round-hint">' +
    hint +
    '</p>';
  $('#start').innerHTML =
    svg('play') + (scores[index] ? 'Spela varv ' + number + ' igen' : 'Starta varv ' + number);
  $$('[data-round]').forEach((button, i) => {
    button.onclick = () => {
      if (i > scores.length) return;
      const focused = button.matches(':focus-visible');
      m.roundIndex = i;
      ding();
      showRounds();
      render();
      if (focused) $('[data-round="' + i + '"]').focus({ preventScroll: true });
    };
  });
}

function formText(shape, back) {
  return back ? describe({ kind: 'flip', back, shape }) : shapeNames[shape];
}
function editBounces() {
  const series = player.bounces.map((move) => ({ ...move }));
  let active = 0;
  showDialog(
    'Dina tre hopp',
    '<div class="editor"></div><button class="action violet" id="confirm-plan">' +
      svg('check') +
      'Klar</button>'
  );
  modal.className = 'planner bounce-planner';
  const draw = () => {
    const move = series[active];
    const group = bounceGroup(move);
    $('.editor').innerHTML =
      '<div class="bounce-sequence" role="group" aria-label="Välj hopp att ändra">' +
      series
        .map((o, i) =>
          chip(
            '<b>' + (i + 1) + '</b><span>' + describe(o) + '</span>',
            'data-slot="' + i + '"',
            active === i
          )
        )
        .join('') +
      '</div><h3>Hopp ' +
      (active + 1) +
      ' av 3</h3>' +
      '<div class="tabs">' +
      bounceGroups.map((g, i) => chip(g.title, 'data-group="' + i + '"', group === i)).join('') +
      '</div><div class="options form-options">' +
      bounceGroups[group].shapes
        .map((shape) =>
          chip(
            illustration({ shape, back: move.back }) + formText(shape, move.back),
            'data-shape="' + shape + '"',
            shape === move.shape
          )
        )
        .join('') +
      '</div><h3>Välj skruv</h3><div class="options twists">' +
      allowedTwists(move.shape)
        .map((i) => chip(twistLabels[i], 'data-twist="' + i + '"', move.twist === i))
        .join('') +
      '</div>';
    $('.editor').onclick = (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      const { slot, group: nextGroup, shape, twist } = button.dataset;
      if (slot !== undefined) active = Number(slot);
      if (nextGroup !== undefined) {
        const g = Number(nextGroup);
        if (!bounceGroups[g].shapes.includes(move.shape)) move.shape = bounceGroups[g].shapes[0];
        move.back = g === 2;
      }
      if (shape) move.shape = shape;
      if (twist !== undefined) move.twist = Number(twist);
      if (!allowedTwists(move.shape).includes(move.twist)) move.twist = 0;
      const keepFocus = button.matches(':focus-visible');
      const [attr] = Object.keys(button.dataset);
      ding();
      draw();
      if (keepFocus) $('[data-' + attr + '="' + button.dataset[attr] + '"]')?.focus({ preventScroll: true });
    };
  };
  $('#confirm-plan').onclick = () => {
    player.bounces = validBounces(series);
    save();
    closeDialog();
    refreshProgram();
    ding();
    $('#edit-plan').focus({ preventScroll: true });
  };
  draw();
}
function editPlan() {
  ding();
  if (match.branch === 3) return editBounces();
  const floor = match.branch === 0;
  let series = floor ? player.floor.map((x) => ({ ...x })) : [{ ...player.vault }];
  showDialog(
    floor ? 'Ditt mattvarv' : 'Ditt hopp',
    '<div class="editor"></div><button class="action purple" id="confirm-plan">' +
      svg('check') +
      'Klar</button>'
  );
  modal.className = 'planner';
  function draw() {
    const last = series.at(-1);
    const form = last?.kind === 'flip' || !floor;
    const available = choices(series);
    const options = floor ? shapes : vaultShapes;
    $('.editor').innerHTML =
      (floor
        ? '<div class="edit-tools"><button id="template">TM 1-serien</button><button id="undo" ' +
          (!series.length ? 'disabled' : '') +
          '>' +
          svg('undo-icon') +
          'Ångra</button><button id="reset-plan" ' +
          (!series.length ? 'disabled' : '') +
          '>Rensa</button></div>' +
          '<div class="planned-list" aria-label="Din serie">' +
          (series.length
            ? series
                .map(
                  (m, i) =>
                    '<button aria-label="Ändra från ' +
                    describe(m) +
                    '" data-modify="' +
                    i +
                    '"><b>' +
                    (i + 1) +
                    '</b>' +
                    describe(m) +
                    svg('close') +
                    '</button>'
                )
                .join('')
            : '<p>Välj din första rörelse.</p>') +
          '</div>'
        : '') +
      (floor && !form
        ? '<h3>' +
          (series.length ? 'Lägg till en rörelse' : 'Efter ansatsen') +
          '</h3>' +
          '<div class="options move-options">' +
          available
            .map((m) =>
              chip(
                illustration(m) + (m.kind === 'flip' ? (m.back ? 'Salto' : 'Frivolt') : describe(m)),
                'data-add="' + m.kind + '"'
              )
            )
            .join('') +
          '</div>' +
          (series.length ? '<p class="editor-note">Du kan också landa här. Tryck på Klar.</p>' : '')
        : '') +
      (form
        ? '<h3>' +
          (floor ? (last.back ? 'Salto bakåt' : 'Volt framåt') : 'Välj hopp') +
          '</h3>' +
          '<div class="options form-options">' +
          options
            .map((shape) =>
              chip(
                illustration({ shape, back: last.back }) + formText(shape, last.back),
                'data-shape="' + shape + '"',
                shape === last.shape
              )
            )
            .join('') +
          '</div>' +
          '<h3>Välj skruv</h3><div class="options twists">' +
          allowedTwists(last.shape)
            .map((i) => chip(twistLabels[i], 'data-twist="' + i + '"', last.twist === i))
            .join('') +
          '</div>'
        : '');
    $('#confirm-plan').disabled = !series.length;
    const update = () => {
      note(640, 0.16, 0, 810);
      draw();
    };
    if (floor) {
      $('#undo').onclick = () => {
        series.pop();
        update();
      };
      $('#reset-plan').onclick = () => {
        series = [];
        update();
      };
      $('#template').onclick = () => {
        series = teamFloor.map((v) => ({ ...v }));
        update();
      };
      $$('[data-modify]').forEach(
        (button, i) =>
          (button.onclick = () => {
            series.splice(i);
            update();
          })
      );
      $$('[data-add]').forEach(
        (button, i) =>
          (button.onclick = () => {
            series.push(available[i]);
            update();
          })
      );
    }
    $$('[data-shape]').forEach(
      (button) =>
        (button.onclick = () => {
          last.shape = button.dataset.shape;
          if (!allowedTwists(last.shape).includes(last.twist)) last.twist = 0;
          update();
        })
    );
    $$('[data-twist]').forEach(
      (button) =>
        (button.onclick = () => {
          last.twist = Number(button.dataset.twist);
          update();
        })
    );
  }
  $('#confirm-plan').onclick = () => {
    if (!series.length) return;
    if (floor) player.floor = series;
    else player.vault = series[0];
    save();
    closeDialog();
    refreshProgram();
    ding();
    $('#edit-plan').focus({ preventScroll: true });
  };
  draw();
}
function start() {
  if (!match || match.phase !== 'ready') return;
  const m = match;
  if (m.mode === 'dance') return playDance();
  if (m.branch === competitionEvent) return rankings.start(m.competition, startEvent);
  if (m.mode === 'rounds') {
    if (m.roundIndex > player.roundScores[m.branch].length) return;
    m.round = courses[m.branch][m.roundIndex];
    m.level = m.round.level;
  } else player.level[m.branch] = levels[m.level];
  beginAttempt();
}
function beginAttempt() {
  const m = match;
  ding();
  save();
  controls.replaceChildren();
  message('');
  $('#pause').hidden = false;
  track.hidden = false;
  arena.focus({ preventScroll: true });
  if (m.branch === 2) setupBalance();
  else {
    m.moves = [];
    m.plan = m.competition
      ? branches[m.branch].competitionPlan
      : m.round?.plan ?? (m.branch === 0 ? player.floor : m.branch === 3 ? player.bounces : [player.vault]);
    if (m.branch === 3) startBounces();
    else if (m.round && m.plan[0].kind === 'flick') beginSegment({ kind: 'stand' });
    else beginSegment({ kind: 'run', vault: m.branch === 1 });
  }
  render();
  runClock();
}

function pauseHint(m) {
  if (m.phase === 'parade') return 'Defileringen är pausad.';
  if (m.mode === 'guided') return goalText(m.plan) + '<br>' + competitionRules[m.level];
  if (m.competition) return branches[m.branch].competitionHint;
  if (m.show) return 'Din show väntar på dig.';
  if (m.round) {
    return 'Varv ' + (m.roundIndex + 1) + ' · ' + secondsText(m.round.seconds) + ' s per val<br>' +
      goalText(m.plan) + '<br>Välj rätt rörelse och tryck i det gröna.';
  }
  return branches[m.branch].rule + (hasChoiceLimit(m) ? ' ' + choiceRule : '');
}
function pause() {
  const m = match;
  if (!m || m.paused || ['ready', 'result', 'finale'].includes(m.phase)) return;
  if (m.phase === 'replay') {
    if (m.replay.playing) toggleReplay();
    return;
  }
  m.paused = true;
  if (m.phase === 'parade') paradeMusic.pause();
  clearSteering();
  cancelAnimationFrame(frameId);
  showDialog(
    'Paus',
    '<p class="pause-copy">' +
      pauseHint(m) +
      '</p>' +
      '<button class="action purple" id="resume">' +
      svg('play') +
      'Fortsätt</button>' +
      '<div class="primary-row"><button class="plain" id="restart">' +
      (m.competition ? 'Börja om tävlingen' : 'Börja om') +
      '</button><button class="plain" id="leave">Välj gren</button></div>',
    () => {
      m.paused = false;
      if (m.phase === 'parade') syncParadeMusic(m);
      arena.focus({ preventScroll: true });
      runClock();
    }
  );
  $('#resume').onclick = dismissDialog;
  $('#restart').onclick = () => {
    if (m.competition) parade(m.level);
    else if (m.show) perform();
    else prepare(m.branch, m.mode, m.roundIndex);
  };
  $('#leave').onclick = goHome;
}
function appendClip(move) {
  const m = match;
  const seg = makeClip(move, m.timeline.at(-1));
  m.timeline.push(seg);
  m.segment = seg;
  m.progress = 0;
  return seg;
}
function caption() {
  const m = match;
  if (hasTargets(m)) return targetCaption();
  let labels, active;
  if (m.branch === 0) {
    const steps = m.mode === 'plan' ? m.plan : m.moves;
    labels = ['Ansats', ...steps.map((s) => describe(s, true))];
    if (m.choosing) labels[labels.length - 1] = steps.at(-1).back ? 'Salto' : 'Frivolt';
    if (m.mode === 'plan' || m.phase === 'salute') labels.push('Landa');
    active = m.phase === 'salute' ? labels.length - 1 : m.moves.length;
  } else if (m.branch === 3) {
    labels = [
      'Förstuds',
      ...m.plan.map((move, i) => {
        if (m.mode === 'plan') return describe(move, true);
        if (!m.moves[i] || (m.choosing && i === m.moves.length - 1)) return 'Hopp ' + (i + 1);
        return describe(m.moves[i], true);
      }),
      'Landa',
    ];
    active = m.phase === 'salute' ? labels.length - 1 : m.moves.length;
  } else {
    labels = ['Ansats', m.moves.length && !m.choosing ? describe(m.moves[0], true) : 'Flygfas', 'Landa'];
    active = m.phase === 'salute' ? 2 : m.moves.length;
  }
  const visible = labels
    .map(
      (label, i) =>
        '<span class="' +
        (i === active ? 'current' : i < active ? 'done' : '') +
        '">' +
        (i < active ? svg('check') : '') +
        (m.branch === 3 && i > 0 && i < labels.length - 1
          ? '<b class="step-number">Hopp ' + i + '</b><b class="step-name">' + label + '</b>'
          : label) +
        '</span>'
    )
    .join(svg('right'));
  track.innerHTML = visible;
  track.className = 'steps';
}
// Keep the full requested series in view. Choosing the shape and twist
// updates the same step, and landing is always the last step.
function targetCaption() {
  const m = match;
  const steps = [...m.plan, { kind: 'land' }];
  const air = ['direction', 'shape', 'twist', 'set'].includes(m.phase);
  const active =
    m.phase === 'salute'
      ? steps.length
      : m.phase === 'land'
        ? m.plan.length
        : Math.max(0, m.moves.length - (air ? 1 : 0));
  track.className = 'steps round-path' + (steps.length > 3 ? ' long-path' : '');
  track.innerHTML =
    '<strong>' +
    (m.round ? 'Varv ' + (m.roundIndex + 1) : levels[m.level]) +
    '</strong>' +
    steps
      .map((move, i) => {
        const state = i === active ? 'current' : i < active ? 'done' : '';
        return (
          '<span class="' +
          state +
          '" aria-label="' +
          describe(move) +
          '">' +
          (i < active ? svg('check') : '<b class="step-number">' + (i + 1) + '</b>') +
          '<b class="step-name">' +
          describe(move, true) + (m.competition && move.twist ? ' + ' + twistLabels[move.twist].toLowerCase() : '') +
          '</b></span>'
        );
      })
      .join(svg('right'));
}
// Take one low preparatory bounce. Each of the following returns to
// the bed needs a new, deliberate press, including the final landing.
function startBounces() {
  const m = match;
  appendClip({ kind: 'windup' });
  phase('windup');
  say('Ta sats!');
  caption();
  m.cue = {
    from: 0,
    to: 1,
    elapsed: 0,
    seconds: 0.55,
    locked: true,
    done: () => beginSegment({ kind: 'rebound', shape: 'jump', prep: true }),
  };
}
function bounceCue(from = 0) {
  const m = match,
    n = m.moves.length;
  const last = n === m.plan.length;
  const cue = last ? 'Landa!' : m.mode !== 'plan' ? (n ? 'Studsa!' : 'Hoppa!') : describe(m.plan[n], true);
  const duration = (n ? (from ? 2.26 : 2.68) : 2.24) * [1, 0.84, 0.7][m.level];
  timed(last ? 'land' : 'bounce', cue, from, 1, duration, from ? 0.648 : 0.719, () => {
    if (last) beginSegment({ kind: 'salute' });
    else beginSegment(m.mode !== 'plan' ? { kind: 'rebound', shape: 'jump', twist: 0 } : m.plan[n]);
  });
}
function doBounce(clip) {
  const m = match;
  note(139, 0.234, 0, clip.prep ? 378 : 620, 0.06);
  note(259, 0.18, 0.05, clip.prep ? 537 : 870, 0.024);
  if (!clip.chooseInAir) return bounceCue();
  // Direction, form, then twist are chosen during the common extended
  // take-off. The athlete slows down as the choice buttons appear.
  m.choosing = true;
  phase('set');
  caption();
  say('Hopp ' + m.moves.length + ' av ' + m.plan.length);
  m.cue = {
    from: 0,
    to: 0.119,
    elapsed: 0,
    seconds: 0.28,
    locked: true,
    done: () => {
      const dirs = bounceGroups.map((g, i) => ({
        label: g.title,
        group: i,
        move: { shape: i ? 'tuck' : 'star', back: i === 2 },
      }));
      pick('direction', 'Vilket håll?', dirs, 0.119, 0.135, 1.56, () => {
        const g = m.cue.selected.group;
        clip.back = g === 2;
        const options = bounceGroups[g].shapes.map((shape) => ({ label: formText(shape, clip.back), shape }));
        pick(
          'shape',
          g === 0 ? 'Välj hopp!' : g === 1 ? 'Välj volt!' : 'Välj salto!',
          options,
          0.135,
          0.16,
          1.85,
          () => {
            pick(
              'twist',
              'Hur mycket skruv?',
              allowedTwists(clip.shape).map((twist) => ({ label: twistLabels[twist], twist })),
              0.16,
              0.219,
              1.74,
              () => bounceCue(0.219)
            );
          }
        );
      });
    },
  };
}

function beginSegment(move) {
  const m = match;
  if (['rebound', 'vault', 'flip'].includes(move.kind) && !move.prep) {
    const takeOff = m.ratings.at(-1)?.score ?? 100;
    move = { ...move, power: takeOff / 100, chooseInAir: m.mode !== 'plan' };
  }
  const seg = appendClip(move);
  const clip = seg.clip;
  m.next = null;
  m.foot = 0;
  if (!['run', 'stand', 'salute'].includes(move.kind) && !move.prep) m.moves.push(clip);
  const easy = [1, 0.81, 0.65][m.level];
  const running = clip.kind === 'run' || clip.kind === 'stand';
  const airborne = ['vault', 'flip'].includes(clip.kind);
  if (clip.kind === 'salute') {
    phase('salute');
    m.cue = null;
    controls.replaceChildren();
    message('');
    delete arena.dataset.cue;
    say('Snygg landning!');
    finishPoints();
    caption();
    return;
  }
  caption();
  if (clip.kind === 'rebound') return doBounce(clip);
  if (m.branch === 1 && running) {
    // Resolve the approach on the runway, before the hurdle onto the trampett.
    timed('approach', 'Hoppa!', 0, 0.776, 2.78 * easy, 0.712, () => {
      m.cue = {
        from: 0.776,
        to: 1,
        elapsed: 0,
        seconds: 0.5 * easy,
        locked: true,
        done: () => beginSegment(m.mode === 'plan' ? m.plan[0] : { ...teamVault, twist: 0 }),
      };
    });
    return;
  }
  if (airborne) {
    note(238, 0.27, 0, 970, 0.052);
    if (m.mode !== 'plan') {
      // Cross the spring bed and leave the ground before offering the
      // mid-flight controls. Every form shares the same extended set.
      phase('set');
      m.choosing = true;
      caption();
      m.cue = {
        from: 0,
        to: clip.kind === 'vault' ? 0.106 : 0.135,
        elapsed: 0,
        seconds: 0.276,
        locked: true,
        done: chooseForm,
      };
    } else if (clip.kind === 'vault') {
      const cue = clip.twist ? twistLabels[clip.twist] : describe(clip, true);
      timed('flight', cue, 0, 0.54, 1.95 * easy, 0.56, () => landing(0.54));
    } else landing(0);
    return;
  }
  if (m.mode !== 'plan') freeMove(running);
  else {
    const next = m.plan[m.moves.length];
    if (!next) {
      landing(0);
      return;
    }
    timed('floor', describe(next, true), 0, 1, (running ? 2.99 : 1.885) * easy, 0.677, () =>
      beginSegment(next)
    );
  }
}
function landing(from) {
  const m = match;
  const speed = [1, 0.825, 0.68][m.level];
  const time = from === 0 ? 2.24 : from > 0.55 ? 1.28 : 1.86;
  const goal = clamp((0.81 - from) / (1 - from), 0.56, 0.75);
  timed('land', 'Landa!', from, 1, time * speed, goal, () => beginSegment({ kind: 'salute' }));
}
function timed(type, label, from, to, seconds, goal, done) {
  const m = match;
  phase(type);
  if (hasTargets(m)) targetCaption();
  arena.dataset.cue = 'timing';
  const zone = [0.405, 0.295, 0.206][m.level];
  const cue = (m.cue = { from, to, seconds, goal, zone, done, elapsed: 0, label });
  const greenStart = clamp(goal - zone / 2, 0.01, 0.99 - zone);
  cue.goal = greenStart + zone / 2;
  controls.className = 'timing';
  controls.innerHTML =
    '<div class="timing-box"><div class="meter"><div class="safe" style="left:' +
    100 * greenStart +
    '%;width:' +
    100 * zone +
    '%"></div><div class="marker"></div></div></div>' +
    '<button id="now" class="action ' +
    branches[m.branch].color +
    '" aria-keyshortcuts="Space ArrowUp">' +
    '<span>' +
    label +
    '</span><kbd>Mellanslag</kbd></button>';
  cue.pointer = $('.marker');
  cue.button = $('#now');
  if (m.mode === 'guided') {
    const next = nextChoice(m);
    if (next) controls.insertAdjacentHTML('afterbegin',
      '<div class="next-choice">Nästa val ' + svg('right') + '<b>' + next + '</b></div>');
  }
  onPress(cue.button, hit);
  say('Tryck i det gröna!');
}
// Register a timed choice on contact, even if the player lifts their
// finger after the deadline. Keyboard and assistive clicks have detail 0.
function onPress(button, action) {
  button.onpointerdown = (e) => {
    if (e.isPrimary && e.button === 0) {
      e.preventDefault();
      action(e.timeStamp);
    }
  };
  button.onclick = (e) => {
    if (!e.detail) action(e.timeStamp);
  };
}
function inGreen(c, u) {
  return Math.abs(u - c.goal) <= c.zone * 0.5;
}
function hit() {
  const m = match,
    c = m?.cue;
  if (!c || m.paused || c.options || c.locked) return;
  const u = c.elapsed / c.seconds;
  if (!inGreen(c, u)) return miss(u < c.goal ? 'early' : 'late', c.label);
  const points = Math.round(100 - (32 * Math.abs(u - c.goal)) / (c.zone * 0.5));
  c.locked = true;
  c.button.disabled = true;
  c.button.classList.remove('hit-zone');
  c.button.classList.add('success');
  c.button.innerHTML = svg('check') + c.label;
  say(points > 92 ? 'Perfekt!' : 'Bra tajmat!');
  rate(c.label, points);
  note(630, 0.15, 0, 920);
  note(1020, 0.14, 0.08);
}

// A missed cue ends the attempt. Complete any airborne movement before
// falling, but never start the next trick or award a record for the miss.
function miss(reason, label, chosen) {
  const m = match;
  if (m.failed) return;
  const seg = m.segment;
  m.failed = { reason, label, chosen };
  m.cue = null;
  phase('fall');
  clearSteering();
  m.stars = m.points = 0;
  updateBoard();
  cancelAnimationFrame(confettiFrame);
  $('#celebrate').width = 1;
  track.hidden = true;
  controls.replaceChildren();
  delete arena.dataset.cue;
  message('');
  say(
    {
      early: 'För tidigt!',
      late: 'För sent!',
      balance: 'Oj, balansen!',
      timeout: 'Tiden tog slut!',
      wrong: 'Fel val!',
    }[reason]
  );
  note(424, 0.28, 0, 170, 0.05);
  if (seg.clip.kind === 'run' || seg.clip.kind === 'stand') {
    seg.until = m.progress;
    seg.duration *= seg.until;
  } else if (seg.clip.kind === 'hold') {
    seg.clip.lean = m.lean;
  } else {
    m.finishMove = Math.max(0.01, Math.min(1.02, seg.duration * (1 - m.progress)));
    m.finishFrom = m.progress;
    return;
  }
  beginFall();
}
function beginFall() {
  const m = match;
  const fall = appendClip({ kind: 'fall' });
  m.fallTime = 0;
  m.fallDuration = fall.duration * 1.09;
}
function stepFall(dt) {
  const m = match;
  if (m.finishMove) {
    m.progress = Math.min(1, m.progress + (dt / m.finishMove) * (1 - m.finishFrom));
    if (m.progress < 1) return;
    m.finishMove = 0;
    beginFall();
  }
  m.fallTime += dt;
  const last = m.progress;
  m.progress = Math.min(1, m.fallTime / m.fallDuration);
  const contact = m.branch === 2 ? 0.75 : 0.55;
  if (last < contact && m.progress >= contact) note(134, 0.17, 0, 61, 0.066);
  if (m.fallTime >= m.fallDuration + 0.38) result();
}
// Preview the next button label from the fixed plan. On the floor the
// selected skill is still ahead of us. In the air it is already in moves.
function nextChoice(m) {
  const index = m.moves.length;
  if (m.phase === 'direction') return describe(m.plan[index - 1], true);
  if (m.phase === 'shape') return twistLabels[m.plan[index - 1].twist];
  const move = m.plan[index];
  if (!move) return '';
  if (move.kind === 'rebound') return bounceGroups[bounceGroup(move)].title;
  if (move.kind === 'vault' || move.kind === 'flip') return describe(move, true);
  return floorChoiceLabel(m.plan[index + 1] ?? { kind: 'land' });
}
function choiceGuide(m, target) {
  const art = m.phase === 'twist'
    ? '<span class="turn-icon">' + svg(target.twist ? 'full-turn' : 'no-turn') + '</span>'
    : illustration(target.move ?? { ...target, back: m.segment.clip.back });
  const next = nextChoice(m);
  return art + '<span class="guide-copy"><strong>' + target.label + '</strong>' +
    '<small>' + (next ? 'Nästa val ' : 'Sedan ') + svg('right') + (next || 'Landa') + '</small></span>';
}
function showChoicePrompt(m) {
  const c = m.cue;
  const limited = hasChoiceLimit(m);
  const guided = m.mode === 'guided';
  if (!guided && !limited) return;
  const prompt = document.createElement('div');
  prompt.className = 'choice-prompt';
  if (guided) {
    prompt.classList.add('choice-guide');
    prompt.innerHTML = choiceGuide(m, c.target);
  }
  controls.prepend(prompt);
  c.prompt = prompt;
  if (!limited) return;

  // Only timed choices use the animation clock. Pausing or switching tabs
  // cannot leave a separate timeout running behind the game.
  c.seconds = m.round?.seconds ?? choiceSeconds;
  prompt.id = 'choice-timer';
  prompt.insertAdjacentHTML(
    'beforeend',
    '<span class="choice-clock" role="timer" aria-label="Tid kvar att välja">' +
      svg('stopwatch') +
      '<span class="time-track" aria-hidden="true"><i></i></span><span class="remaining"></span>' +
      '</span>'
  );
  c.timer = prompt.querySelector('.choice-clock');
  c.fill = c.timer.querySelector('i');
  c.remaining = c.timer.querySelector('.remaining');
  updateChoiceTimer(c);
}
function updateChoiceTimer(c) {
  const left = c.seconds - c.elapsed;
  c.fill.style.transform = 'scaleX(' + left / c.seconds + ')';
  const tenths = Math.ceil(left * 10 - 1e-8);
  const previous = c.tenths;
  if (previous === tenths) return;
  c.tenths = tenths;
  c.remaining.textContent = (tenths / 10).toFixed(1).replace('.', ',') + ' s';
  if (previous > 10 && tenths <= 10) c.prompt.classList.add('urgent');
  if (previous > 5 && tenths <= 5) note(820, 0.095, 0, 480, 0.039);
  else if (previous > 10 && tenths <= 10) note(660, 0.095, 0, 480, 0.039);
}
function missChoice(chosen) {
  const m = match;
  // A missed form choice must not turn the placeholder into a free flip.
  // At this point all shapes still share the same straight take-off.
  if (m.phase === 'shape' || m.phase === 'direction') m.segment.clip.shape = 'jump';
  const label = {
    'free-floor': 'Nästa rörelse',
    direction: 'Riktning',
    shape: 'Val av hopp',
    twist: 'Skruv',
  };
  miss(chosen ? 'wrong' : 'timeout', m.cue.target?.label ?? label[m.phase], chosen?.label);
}
function pick(type, title, options, from, to, seconds, done) {
  const m = match;
  phase(type);
  arena.dataset.cue = 'pick';
  let target;
  if (hasTargets(m)) {
    target = roundTarget(m.plan, m.moves.length, type, options);
    // The opening rounds offer at most three buttons. Keep their usual
    // order, including when a later option is the prescribed skill.
    if (m.round?.level === 0 && options.length > 3) {
      const first = options.slice(0, 3);
      if (!first.includes(target)) first[2] = target;
      options = first;
    }
    title = 'Välj ”' + target.label + '”';
    targetCaption();
  }
  m.cue = { from, to, seconds, done, options, elapsed: 0, label: title, target };
  controls.className = 'picking';
  controls.innerHTML =
    '<div class="move-row" data-count="' +
    options.length +
    '">' +
    options
      .map(
        (v, i) =>
          '<button class="action ' +
          ['purple', 'turquoise', 'coral', 'purple', 'turquoise', 'coral'][i] +
          '" data-choice="' +
          i +
          '" aria-keyshortcuts="' +
          (i + 1) +
          '">' +
          illustration(v.move ?? { ...v, back: m.segment.clip.back }) +
          '<kbd>' +
          (i + 1) +
          '</kbd><span>' +
          v.label +
          '</span></button>'
      )
      .join('') +
    '</div>';
  showChoicePrompt(m);
  $$('[data-choice]').forEach((el, i) => {
    if (m.cue.timer) onPress(el, (stamp) => select(i, stamp));
    else el.onclick = () => select(i);
  });
  say(title);
}
function select(i, stamp = lastFrame) {
  const m = match,
    c = m?.cue;
  if (!c?.options || !c.options[i] || m.paused || c.locked) return;
  // An untimed choice can be waiting on a still frame. Both a correct
  // move and a fall need to restart the animation.
  if (!frameId) runClock();
  // Count the time between the last drawn frame and contact as well. A
  // slower display should not give extra speed points or extend the deadline.
  const elapsed = c.elapsed + (lastFrame ? Math.max(0, stamp - lastFrame) / 1000 : 0);
  if (m.choiceTimes && elapsed >= choiceSeconds - 1e-8) return missChoice();
  if (c.target && c.options[i] !== c.target) return missChoice(c.options[i]);
  c.locked = true;
  c.selected = c.options[i];
  if (m.choiceTimes) {
    m.choiceTimes.push(elapsed);
    if (elapsed <= quickSeconds + 1e-8) {
      message('Supersnabbt!', 0.8);
      feedback.insertAdjacentHTML('afterbegin', svg('bolt'));
    } else message('');
  }
  const label = c.selected.label;
  const buttons = $$('[data-choice]');
  buttons.forEach((b, k) => {
    b.disabled = true;
    b.classList.toggle('chosen', k === i);
  });
  say(label);
  note(552 + 57 * i, 0.205, 0, 816 + 48 * i);
  if (m.phase === 'free-floor') {
    m.next = c.selected.move;
  } else if (m.phase === 'shape') {
    m.choosing = false;
    m.segment.clip.shape = c.selected.shape;
    caption();
  } else if (m.phase === 'twist') {
    m.segment.clip.twist = c.selected.twist;
  }
  // Keep the selected button visible briefly. A quick choice advances
  // straight to the next air choice, with time to see a floor move.
  const floor = m.phase === 'free-floor';
  c.after = c.timer ? 0.16 : 0.22;
  if (c.prompt) c.prompt.hidden = true;
  if (c.timer) c.rate = floor ? (2.2 * c.seconds) / choiceSeconds : c.seconds / c.after;
  else c.rate = floor ? 1.53 : 6;
}
function floorChoiceLabel(move) {
  return move.kind === 'flip' ? (move.back ? 'Salto' : 'Frivolt') : describe(move);
}
function freeMove(running) {
  const m = match;
  const available =
    m.segment.clip.kind === 'stand'
      ? [{ kind: 'roundoff' }, { kind: 'flick' }, { kind: 'wheel' }]
      : choices(m.moves);
  const options = available.map((move) => ({ label: floorChoiceLabel(move), move }));
  if (!running) options.push({ label: 'Landa', move: { kind: 'land' } });
  pick(
    'free-floor',
    running ? 'Välj första rörelsen!' : 'Vad kommer sen?',
    options,
    0,
    0.69,
    (running ? 2.68 : 1.96) * [1, 0.89, 0.77][m.level],
    () => {
      if (m.next.kind === 'land') landing(0.69);
      else {
        const finish = m.next;
        const label = floorChoiceLabel(finish);
        timed('floor', label, 0.69, 1, (running ? 1.95 : 1.72) * [1, 0.85, 0.72][m.level], 0.619, () =>
          beginSegment(finish)
        );
      }
    }
  );
}
function chooseForm() {
  const m = match,
    clip = m.segment.clip;
  m.choosing = true;
  caption();
  pick(
    'shape',
    clip.back ? 'Välj salto!' : clip.kind === 'vault' ? 'Välj hopp i luften!' : 'Välj framåtvolt!',
    (m.branch === 1 ? vaultShapes : shapes).map((shape) => ({ label: formText(shape, clip.back), shape })),
    m.progress,
    0.141,
    2.34,
    () => {
      pick(
        'twist',
        'Hur mycket skruv?',
        allowedTwists(clip.shape).map((twist) => ({ label: twistLabels[twist], twist })),
        0.141,
        0.201,
        2.15,
        () => landing(0.201)
      );
    }
  );
}
function stepSeries(dt) {
  const m = match;
  if (m.phase === 'salute') {
    m.progress = Math.min(1, m.progress + dt / 1.22);
    if (m.progress === 1) result();
    return;
  }
  const c = m.cue;
  if (!c) return;
  if (c.options && c.locked) c.after = Math.max(0, c.after - dt);
  c.elapsed = Math.min(c.seconds, c.elapsed + (c.rate ?? 1) * dt);
  const u = c.elapsed / c.seconds;
  m.progress = c.from + u * (c.to - c.from);
  if (c.timer && !c.locked) {
    if (c.seconds - c.elapsed < 1e-8) return missChoice();
    updateChoiceTimer(c);
  }
  if (m.segment.clip.kind === 'run' && m.progress < 0.79) {
    const n = Math.floor(m.progress * (m.branch === 1 ? 9 : 8));
    if (n > m.foot) {
      m.foot = n;
      note(157, 0.067, 0, 92, 0.021);
    }
  }
  if (!c.options && !c.locked) {
    c.pointer.style.left = 100 * u + '%';
    const safe = inGreen(c, u);
    if (safe && !c.safe) {
      say('Nu!');
      note(769, 0.052, 0, 877, 0.034);
    }
    c.safe = safe;
    c.button.classList.toggle('hit-zone', safe);
    if (!safe && u > c.goal) return miss('late', c.label);
  }
  if (
    m.phase === 'land' &&
    !c.landed &&
    m.progress >= (m.branch === 1 ? 0.844 : m.branch === 3 ? 0.885 : 0.818)
  ) {
    note(192, 0.14, 0, 72, 0.067);
    c.landed = true;
  }
  if (u !== 1) return;
  // Untimed free play lets the player read all choices at their own pace.
  if (c.options && (!c.locked || c.after > 0)) return;
  c.done();
}
function rate(label, score) {
  const m = match;
  m.ratings.push({ label, score });
  const good = m.ratings.filter((r) => r.score > 0).length;
  const expected =
    m.branch === 1
      ? m.mode !== 'plan'
        ? 2
        : 3
      : m.mode !== 'free' || m.branch === 3
        ? m.plan.length + 1
        : Math.max(3, m.ratings.length + 1);
  m.stars = Math.min(2, Math.floor((3 * good) / expected));
  updateBoard();
}
function storeScore() {
  const m = match,
    record = player.results[m.branch][m.level];
  const before = total();
  m.newBest = m.points > record.points;
  if (m.round) {
    const scores = player.roundScores[m.branch];
    m.firstClear = m.roundIndex === scores.length;
    m.newBest = m.points > (scores[m.roundIndex] ?? 0);
    if (m.newBest) scores[m.roundIndex] = m.points;
  }
  record.points = Math.max(m.points, record.points);
  record.stars = Math.max(m.stars, record.stars);
  m.newChampion = before < showGoal && total() >= showGoal;
  save();
  updateBoard();
}
function finishPoints() {
  const m = match;
  m.breakdown = scoreSeries(m.ratings, m.choiceTimes);
  m.points = m.breakdown.total;
  m.stars = 3;
  storeScore();
  chime(m.stars === 3);
  celebrate(m.stars === 3);
}
function earn(value) {
  const m = match;
  m.stars++;
  m.points += clamp(Math.round(value), 1, 100);
  if (m.stars === 3) storeScore();
  else updateBoard();
  chime(m.stars === 3);
  celebrate(m.stars === 3);
  message('+' + Math.round(value) + ' poäng', 1.18);
}
function resultCopy(m, roundNumber, next) {
  const branchName = branches[m.branch].title;
  if (m.failed) {
    const { reason, label, chosen } = m.failed;
    const hint = {
      early: 'För tidigt. Vänta tills pilen når det gröna fältet.',
      late: 'För sent. Tryck så fort pilen når det gröna fältet.',
      balance: 'Styr med korta tryck innan stjärnan lämnar det gröna.',
      timeout: hasTargets(m)
        ? 'Tiden tog slut. Välj ”' + label + '” inom ' + secondsText(m.round?.seconds ?? choiceSeconds) + ' sekunder.'
        : 'Tiden tog slut. Välj inom ' + choiceSeconds + ' sekunder när knapparna dyker upp.',
      wrong: 'Du valde ”' + chosen + '”. Välj ”' + label + '” nästa gång!',
    }[reason];
    return {
      title: 'Du ramlade!',
      detail: (m.round ? 'Varv ' + roundNumber : branchName) + ' · ' + label,
      hint,
    };
  }
  const record = m.round
    ? player.roundScores[m.branch][m.roundIndex]
    : player.results[m.branch][m.level].points;
  let hint = m.newBest ? 'Nytt rekord!' : 'Rekord · ' + record + ' poäng';
  if (m.round) {
    if (m.firstClear) {
      hint = next
        ? 'Varv ' + (roundNumber + 1) + ' upplåst! Du får ' + secondsText(next.seconds) + ' s per val.'
        : 'Du klarade alla ' + roundNumber + ' varv i ' + branchName + '!';
    }
    const title = next ? 'Varv ' + roundNumber + ' klart!' : 'Hela banan klar!';
    return { title, detail: goalText(m.moves), hint };
  }
  const title = m.newChampion
    ? 'Du är en gympastjärna!'
    : m.person === 3
      ? 'Snyggt jobbat, ' + athleteName(m.person) + '!'
      : 'Snyggt jobbat!';
  const detail =
    m.branch === 2 ? 'Handstående · ' + levels[m.level] : m.moves.map((move) => describe(move)).join(' → ');
  return { title, detail, hint };
}
function result() {
  const m = match;
  phase('result');
  clearSteering();
  cancelAnimationFrame(frameId);
  $('#pause').hidden = true;
  track.hidden = true;
  controls.replaceChildren();
  message('');
  say('');
  delete arena.dataset.cue;
  if (m.competition) return competitionResult(m);
  const roundNumber = m.round ? m.roundIndex + 1 : 0;
  const next = m.round && !m.failed ? courses[m.branch][roundNumber] : null;
  const { title, detail, hint } = resultCopy(m, roundNumber, next);
  showDialog(
    title,
    (m.round && !m.failed && !next ? svg('cup', 'course-cup') : '') +
      '<p class="result-list">' +
      detail +
      '</p>' +
      '<div class="stars result-stars" aria-label="' +
      m.stars +
      ' av 3 stjärnor">' +
      stars(m.stars) +
      '</div>' +
      '<div class="record">' +
      m.points +
      ' poäng<small>' +
      hint +
      '</small></div>' +
      (next ? '<button class="action purple" id="next-round">Nästa varv ' + svg('arrow') + '</button>' : '') +
      (m.newChampion
        ? '<button class="action coral" id="unlocked">' + svg('music') + 'Skapa en egen show</button>'
        : '') +
      '<div class="primary-row playmore"><button class="action purple" id="retry">' +
      svg('swap') +
      (m.failed ? 'Försök igen' : 'Spela igen') +
      '</button>' +
      '<button class="action turquoise" id="replay">' +
      svg('camera') +
      'Se repris</button></div>' +
      '<div class="primary-row"><button class="plain" id="new-plan">' +
      (m.round ? 'Välj varv' : m.branch === 2 ? 'Välj nivå' : 'Ändra varv') +
      '</button>' +
      '<button class="plain" id="menu-link">Välj gren</button></div>',
    goHome,
    false
  );
  modal.className = m.failed ? 'results missed' : 'results';
  if (m.round) modal.classList.add('round-results');
  if (next) $('#next-round').onclick = () => prepare(m.branch, 'rounds', roundNumber);
  $('#retry').onclick = () => {
    prepare(m.branch, m.mode, m.roundIndex);
    start();
  };
  $('#new-plan').onclick = () => prepare(m.branch, m.mode, m.roundIndex);
  $('#menu-link').onclick = goHome;
  $('#replay').onclick = replay;
  if ($('#unlocked'))
    $('#unlocked').onclick = () => {
      goHome();
      studio();
    };
}

function compete(level = levels.indexOf(player.competitionLevel)) {
  if (!player.avatar) return openCreator(false, () => parade(level));
  if (player.id === 3) return parade(level);
  showDialog('Tävla med din gymnast',
    '<div class="portrait" data-id="3"><canvas></canvas></div>' +
    '<p>I Tävling använder du din egen gymnast. Mira, Ayla och Leo kan du träna med.</p>' +
    '<button id="compete-custom" class="action purple">' + svg('play') + 'Tävla med <bdi></bdi></button>');
  modal.className = 'compete-custom';
  Gymnast.paintAvatar($('.compete-custom canvas'), player.avatar, 'portrait');
  $('#compete-custom bdi').textContent = player.avatar.name;
  $('#compete-custom').onclick = () => { selectAthlete(3); parade(level); };
}

// The parade and all four attempts share the ordinary game clock. Only the
// scorecard survives the change of apparatus. Each replay has its own timeline.
function parade(level = levels.indexOf(player.competitionLevel)) {
  newGame(competitionEvent, level, 'competition', { scores: [] });
  phase('parade');
  say('Här kommer TM1!');
  $('#pause').hidden = false;
  controls.innerHTML =
    '<button class="white-button" id="parade-sound" hidden></button>' +
    '<button class="white-button" id="skip-parade" aria-description="Gå direkt till tävlingsstarten">' +
    'Nu kör vi!' + svg('right') + '</button>';
  $('#skip-parade').onclick = finishParade;
  $('#parade-sound').onclick = () => {
    if (player.sound) syncParadeMusic(match);
    else setSound(true);
  };
  arena.focus({ preventScroll: true });
  render();
  syncParadeMusic(match);
  runClock();
}
// Start playback in the click or key handler itself. Safari can reject
// a first play() deferred to an animation frame. Keep the march skippable
// and offer another direct tap if the browser blocks audio.
function syncParadeMusic(m) {
  const button = $('#parade-sound');
  button.hidden = player.sound;
  if (!player.sound) {
    paradeMusic.pause();
    button.innerHTML = svg('loud') + 'Slå på ljudet';
    return;
  }
  paradeMusic.play(m.time, 1, () => {
    button.innerHTML = svg('music') + 'Spela musik';
    button.hidden = false;
  });
}
function competitionPath(scores) {
  return '<ol class="competition-path" aria-label="Tävlingsordning">' + branches.map((b, i) => {
    const done = i < scores.length;
    return '<li class="' + b.color + (done ? ' completed' : '') + '"' +
      (i === scores.length ? ' aria-current="step"' : '') + '>' +
      '<span class="event-art" data-art="' + i + '"></span>' +
      '<span>' + b.title + '</span>' +
      (done ? '<b>' + scores[i] + ' p</b>' : '') + '</li>';
  }).join('') + '</ol>';
}
function finishParade() {
  const m = match;
  if (m?.phase !== 'parade' || m.paused) return;
  paradeMusic.pause();
  phase('ready');
  m.time = 0;
  say('');
  $('#pause').hidden = true;
  controls.innerHTML =
    '<section class="setup competition-setup" aria-label="Tävlingsstart">' +
    '<div class="team-line">VENDELSÖ GF <i></i> TM 1</div>' +
    '<h2>Fyra grenar, en tävling!</h2>' + competitionPath([]) +
    levelPicker() +
    '<p id="competition-rule" aria-live="polite"></p>' +
    (rankings.scores.alias
      ? '<label class="sharing-name"><input type="checkbox" id="share-results" checked> Dela poäng som <bdi></bdi></label>'
      : '') +
    '<button class="action purple" id="start">' + svg('play') + 'Starta Matta</button>' +
    '<button id="parade-again">' + svg('swap') + 'Se defileringen igen</button></section>';
  if ($('.sharing-name')) $('.sharing-name bdi').textContent = rankings.scores.alias;
  setupLevels(m);
  $('#parade-again').onclick = () => parade(m.level);
  arena.focus({ preventScroll: true });
  render();
}
function startEvent() {
  const { competition, level } = match;
  const branch = competition.scores.length;
  player.competitionLevel = levels[level];
  const guided = level > 0 && branch !== 2;
  newGame(branch, level, guided ? 'guided' : 'plan', competition);
  if (guided && level === 2) match.choiceTimes = [];
  beginAttempt();
}
function eventFeedback(m) {
  const last = m.branch === branches.length - 1;
  if (m.failed?.reason === 'wrong' || m.failed?.reason === 'timeout') {
    return '<p class="choice-miss">' + resultCopy(m).hint + '</p>';
  }
  if (m.choiceTimes && m.breakdown) {
    return '<div class="score-split">' + (last ? branches[m.branch].title : '') +
      '<span>Tajming ' + m.breakdown.timing + ' p</span>' +
      '<span>' + svg('bolt') + 'Snabbhet ' + m.breakdown.speed + ' p</span></div>';
  }
  if (last) return '';
  return '<p>' + (m.failed ? 'Du ramlade. Kämpa vidare i nästa gren!' : 'Snyggt jobbat!') + '</p>';
}
function competitionResult(m) {
  const { competition, branch, level } = m;
  const { scores } = competition;
  const next = branches[branch + 1];
  // Returning from a replay must never count a result or celebrate it twice.
  const firstView = scores.length === branch;
  if (firstView) {
    scores.push(m.points);
    if (m.newChampion) competition.unlocked = true;
  }
  const sum = scores.reduce((total, points) => total + points, 0);
  if (firstView && !next) {
    competition.record = sum > player.competitionBest[level];
    if (competition.record) {
      player.competitionBest[level] = sum;
      save();
    }
    // A successful last landing already played the victory fanfare.
    if (sum && m.failed) {
      chime(true);
      celebrate(true);
    }
  }
  const best = player.competitionBest[level];
  const hint = next
    ? level > 0 && next.competitionPlan ? goalText(next.competitionPlan) : next.competitionHint
    : competition.record ? 'Nytt tävlingsrekord!' : best ? 'Rekord på ' + levels[level] + ' · ' + best + ' p' : 'Bra kämpat!';
  showDialog(
    next ? branches[branch].title + ' · ' + m.points + ' poäng' : 'Tävlingen är klar!',
    (next ? eventFeedback(m) : svg('cup', 'competition-cup')) +
    competitionPath(scores) +
    (next ? '' : eventFeedback(m)) +
    '<div class="record">Totalt ' + sum + ' poäng<small>' + hint +
      (!next && competition.unlocked ? ' Du har låst upp Min show!' : '') + '</small></div>' +
    (next ? '<button class="action ' + next.color + '" id="next-event">Starta ' + next.title + ' ' + svg('arrow') + '</button>'
      : '<div class="primary-row final-actions">' +
        '<button class="action purple" id="again">' + svg('swap') + 'Tävla igen</button>' +
        '<button class="action violet" id="result-lists">' + svg('cup') +
        '<span>Topplistor<small aria-live="polite"></small></span></button></div>') +
    '<div class="primary-row"><button class="plain" id="replay">' + svg('camera') + ' Se repris</button>' +
    '<button class="plain" id="menu-link">Välj gren</button></div>',
    goHome,
    false
  );
  modal.className = 'results competition-result';
  if (next) $('#next-event').onclick = startEvent;
  else {
    $('#again').onclick = () => parade(level);
    if (m.person === 3 && player.avatar) rankings.finish(competition, level, result);
  }
  $('#menu-link').onclick = goHome;
  $('#replay').onclick = replay;
}

// Fristående shares playback controls with replays, but has its own audio
// and optional repeating sections. It does not award points or stars.
function prepareDance() {
  match?.replay?.music?.pause();
  newGame(4, 0, 'dance');
  phase('ready');
  ding();
  danceAudio.preload = 'auto';
  controls.innerHTML =
    '<section class="setup rose" aria-label="Fristående">' +
    '<div class="team-line">VENDELSÖ GF <i></i> TM 1</div>' +
    '<h2>Fristående</h2>' +
    '<p>Följ <strong id="dancer"></strong> till musiken. Du kan pausa, byta vinkel och sänka tempot.</p>' +
    '<button class="action rose" id="start">' + svg('play') + 'Starta · ' + timeText(danceClip.duration) + '</button>' +
    '<button class="choose-part" id="parts">' + svg('music') + 'Öva på en del' + svg('right') + '</button></section>';
  $('#dancer').textContent = athleteName(match.person);
  $('#start').onclick = start;
  $('#parts').onclick = choosePart;
  render();
}
function choosePart() {
  const r = match.replay;
  const resume = r?.playing;
  if (resume) toggleReplay();
  const items = sections.map(([at, title], i) =>
    '<button data-part="' + i + '" aria-pressed="' + (i === r?.part) + '">' +
    '<span>' + timeText(at) + '</span>' + title + '</button>'
  );
  showDialog(
    'Öva på en del',
    '<p>Den del du väljer spelas om tills du byter eller pausar.</p>' +
      '<button class="action rose" data-part="-1">' + svg('play') + 'Hela programmet</button>' +
      '<div class="part-list">' + items.join('') + '</div>',
    () => { if (resume && !document.hidden) toggleReplay(); }
  );
  modal.className = 'dance-parts';
  for (const button of $$('[data-part]')) button.onclick = () => playDance(Number(button.dataset.part));
}
function playDance(part = -1) {
  const prev = match.replay;
  prev?.music.pause();
  const start = sections[part]?.[0] ?? 0;
  const end = part < 0 ? danceClip.duration : sections[part + 1]?.[0] ?? danceClip.duration;
  const r = {
    start, end, part, time: start, playing: true, speed: prev?.speed ?? 1, angle: prev?.angle ?? 0,
    music: prev?.music ?? soundtrack(danceAudio),
  };
  r.music.play(start, r.speed);
  showDeck(r);
}

function replay() {
  const end = match.timeline.reduce((sum, s) => sum + s.duration, 0);
  showDeck({ playing: true, time: 0, speed: 0.5, angle: 0, start: 0, end });
}
function showDeck(r) {
  closeDialog();
  phase('replay');
  match.replay = r;
  const cameras = r.music ? Gymnast.danceCameras : Gymnast.cameras;
  controls.className = 'video-controls';
  track.hidden = true;
  controls.innerHTML =
    '<div class="deck"><div class="scrub-row">' +
    '<button id="restart-video" aria-label="Till början">' + svg('undo-icon') + '</button>' +
    '<button id="video"></button>' +
    '<input aria-label="Spola i ' + (r.music ? 'programmet' : 'reprisen') +
    '" id="scrub" type="range" min="' + r.start + '" max="' + r.end + '" step=".002">' +
    '<output id="timestamp" aria-live="off"></output></div><div class="video-tools">' +
    '<button id="angle">' + svg('camera') + '<span>' + cameras[r.angle] + '</span></button>' +
    '<button id="speed" title="Hastighet">' + secondsText(r.speed) + '×</button>' +
    (r.music
      ? '<button id="parts">' + svg('music') + (r.part < 0 ? 'Öva' : 'Byt del') + '</button>'
      : '<button id="back-result">' + svg('right') + 'Resultat</button>') +
    '</div></div>';
  $('#video').onclick = toggleReplay;
  $('#restart-video').onclick = () => seekReplay(r.start, false);
  $('#scrub').oninput = (e) => seekReplay(Number(e.target.value));
  $('#angle').onclick = () => {
    r.angle = (r.angle + 1) % cameras.length;
    $('#angle span').textContent = cameras[r.angle];
    if (!r.music) ding();
    render();
  };
  $('#speed').onclick = () => {
    const speeds = r.music ? [1, 0.75, 0.5] : [1, 0.25, 0.5];
    r.speed = speeds[(speeds.indexOf(r.speed) + 1) % speeds.length];
    $('#speed').textContent = secondsText(r.speed) + '×';
    if (r.music) danceAudio.playbackRate = r.speed;
    else ding();
  };
  if (r.music) $('#parts').onclick = choosePart;
  else $('#back-result').onclick = result;
  arena.focus({ preventScroll: true });
  updateReplay();
  render();
  runClock();
}
function updateReplay() {
  const m = match, r = m.replay;
  const b = $('#video'), scrub = $('#scrub'), timestamp = $('#timestamp');
  if (r.music) {
    const part = r.part < 0 ? sections.findLast(([at]) => at <= r.time) : sections[r.part];
    say(r.time >= r.end && r.part < 0 ? 'Programmet är klart!' : part[1]);
    const text = timeText(r.time - r.start) + ' / ' + timeText(r.end - r.start);
    if (timestamp.textContent !== text) {
      timestamp.textContent = text;
      scrub.setAttribute('aria-valuetext', text);
    }
  } else {
    const { clip } = locateClip(m.timeline, r.time);
    say('Repris · ' + describe(clip));
    timestamp.textContent = r.time.toFixed(1).replace('.', ',') + ' s';
  }
  if (b.dataset.playing !== String(r.playing)) {
    b.dataset.playing = r.playing;
    b.innerHTML = svg(r.playing ? 'pause-icon' : 'play');
    b.setAttribute('aria-label', (r.playing ? 'Pausa ' : 'Spela ') + (r.music ? 'fristående' : 'repris'));
  }
  scrub.value = r.time;
}
function seekReplay(time, stop = true) {
  const r = match.replay;
  if (stop) {
    r.music?.pause();
    r.playing = false;
  }
  r.time = clamp(time, r.start, r.end);
  r.music?.seek(r.time);
  updateReplay();
  render();
}
function toggleReplay() {
  const r = match.replay;
  r.playing = !r.playing;
  if (r.playing) {
    if (r.time >= r.end) r.time = r.start;
    r.music?.play(r.time, r.speed);
    runClock();
  } else r.music?.pause();
  updateReplay();
}
function stepReplay(dt) {
  const r = match.replay;
  if (!r.playing) return;
  r.time = r.music ? r.music.position(r, dt) : r.time + dt * r.speed;
  if (r.time >= r.end) {
    if (r.part >= 0) {
      r.time = r.start;
      r.music.play(r.start, r.speed);
    } else {
      r.time = r.end;
      r.music?.pause();
      r.playing = false;
    }
  }
  updateReplay();
}

function meter() {
  track.className = 'balance-meter';
  track.innerHTML = '<div class="track"><div class="target"></div>' + svg('star', 'balance-star') + '</div>';
  match.gauge = $('.track');
  match.pointer = $('.balance-star');
}
function setupBalance() {
  const m = match;
  phase('mount');
  controls.className = 'balancing';
  appendClip({ kind: 'mount' });
  say('Upp på händer!');
  message('Styr med pilarna');
  controls.innerHTML =
    '<button class="action purple balance" id="left" aria-label="Styr åt vänster" aria-keyshortcuts="ArrowLeft">' +
    svg('arrow', 'dir0') +
    '</button>' +
    '<div class="time-left"><span id="seconds"></span><span class="filled"><span></span></span></div>' +
    '<button class="action purple balance" id="right-key" aria-label="Styr åt höger" aria-keyshortcuts="ArrowRight">' +
    svg('arrow') +
    '</button>';
  $$('.balance').forEach((el, i) => {
    const dir = i * 2 - 1;
    el.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      steer(e.pointerId, dir);
    };
    el.onpointerup = el.onlostpointercapture = el.onpointercancel = (e) => stopSteering(e.pointerId);
    el.onclick = (e) => {
      // Enter, Space and switch controls dispatch click with detail zero.
      if (e.detail === 0) {
        steer('click', dir);
        stopSteering('click');
      }
    };
  });
  meter();
  m.zone = [0.45, 0.36, 0.285][m.level];
  m.gauge.style.setProperty('--green', m.zone * 100 + '%');
  m.lean = 0;
  m.speed = 0;
  m.wind = 1;
  m.seconds = 3 + m.level;
  m.inside = 0;
  m.elapsed = m.wobble = 0;
  m.secondsText = $('#seconds');
  m.fill = $('.filled span');
  updateBalance();
  animate('mount', 1.22, () => {
    m.upside = true;
    phase('balance');
    appendClip({ kind: 'hold' }).samples = [[0, 0]];
    say('Håll balansen!');
    message('Stanna i det gröna fältet', 2.2);
  });
}
function steer(key, dir) {
  if (!match || match.phase !== 'balance' || match.paused || input.has(key)) return;
  input.set(key, dir);
  // A tap must still bring the gymnast back from a full tilt, even on a
  // touchscreen where the pointer is often released before the next frame.
  const recovery = Math.max(0, -dir * match.lean);
  match.speed = clamp(0.24 * match.speed + dir * (1.14 + recovery * 0.95), -2, 2);
  $(dir === -1 ? '#left' : '#right-key').classList.add('pressed');
}
function stopSteering(key) {
  const d = input.get(key);
  if (!d) return;
  input.delete(key);
  if (![...input.values()].includes(d)) $(d === -1 ? '#left' : '#right-key')?.classList.remove('pressed');
}
function clearSteering() {
  input.clear();
  $$('.balance').forEach((el) => el.classList.remove('pressed'));
}
function updateBalance() {
  const m = match;
  m.pointer.style.left = 50 + 50 * m.lean + '%';
  m.fill.style.transform = 'scaleX(' + m.inside / m.seconds + ')';
  const display = (m.seconds - m.inside).toFixed(1).replace('.', ',') + ' s';
  if (m.secondsText.textContent !== display) m.secondsText.textContent = display;
}
function balance(dt) {
  const m = match;
  const dir = clamp(
    [...input.values()].reduce((a, b) => a + b, 0),
    -1,
    1
  );
  // Damped angular velocity with a changing bias. Harder levels introduce
  // a faster oscillation, while a brief tap always gives a predictable nudge.
  const wind =
    m.wind * (0.192 + 0.074 * m.level + 0.018 * m.stars) + 0.089 * Math.sin(m.time * (1.9 + m.level));
  const targetSpeed = wind + 0.21 * m.lean + 1.52 * dir;
  m.speed += (targetSpeed - m.speed) * (1 - Math.exp(-7.3 * dt));
  m.lean = clamp(m.lean + m.speed * dt, -1, 1);
  m.elapsed += dt;
  const safe = Math.abs(m.lean) <= m.zone;
  if (!safe) {
    updateBalance();
    return miss('balance', 'Tappad balans');
  }
  m.inside = Math.min(m.seconds, m.inside + dt);
  m.wobble += (dt * Math.abs(m.lean)) / m.zone;
  const suggest = Math.abs(m.lean) > 0.43 * m.zone ? Math.sign(m.lean) : 0;
  if (suggest !== m.suggest) {
    m.suggest = suggest;
    $('#left').classList.toggle('hint', suggest > 0);
    $('#right-key').classList.toggle('hint', suggest < 0);
    say(suggest > 0 ? 'Styr åt vänster!' : suggest < 0 ? 'Styr åt höger!' : 'Håll balansen!');
  }
  updateBalance();
  if (m.inside < m.seconds) return;
  earn(100 - (38 * m.wobble) / m.elapsed);
  if (m.stars === 3) {
    clearSteering();
    phase('finish');
    say('Vilken balans!');
    $$('.balance').forEach((el) => {
      el.disabled = true;
      el.classList.remove('hint');
    });
    delay(0.53, () => {
      m.upside = false;
      appendClip({ kind: 'dismount' });
      animate('dismount', 1.04, result);
    });
  } else {
    m.wind *= -1;
    m.wobble = m.elapsed = m.inside = 0;
  }
}

const moves = [
  { title: 'Hjulning', color: 'purple', kind: 'wheel', tone: 523 },
  { title: 'Stjärnhopp', color: 'coral', kind: 'star', tone: 659 },
  { title: 'Volt', color: 'turquoise', kind: 'flip', tone: 784 },
];
const tricks = [...moves, { title: 'Handstående', color: 'orange', kind: 'invert', tone: 880 }];
function studio() {
  if (total() < showGoal) return;
  ding();
  showDialog(
    'Min show',
    '<p class="studio-copy">Välj upp till sex rörelser. Tryck på en pil i serien för att ta bort den.</p>' +
      '<div class="routine" aria-label="Min serie"></div>' +
      '<div class="tricks">' +
      tricks
        .map(
          (trick, i) =>
            '<button class="action ' +
            trick.color +
            '">' +
            svg('arrow', 'dir' + i) +
            trick.title +
            '</button>'
        )
        .join('') +
      '</div><button class="action purple" id="perform">' +
      svg('play') +
      'Spela upp</button>'
  );
  const routine = player.routine;
  function refresh() {
    $('.routine').innerHTML = Array.from({ length: 6 }, (_, i) => {
      const move = routine[i];
      if (move === undefined) return '<span class="slot">' + (i + 1) + '</span>';
      const label = 'Ta bort ' + tricks[move].title.toLowerCase() + ' på plats ' + (i + 1);
      return (
        '<button class="slot ' +
        tricks[move].color +
        '" aria-label="' +
        label +
        '">' +
        svg('arrow', 'dir' + move) +
        '</button>'
      );
    }).join('');
    $$('button.slot').forEach((el, i) => {
      el.onclick = () => {
        routine.splice(i, 1);
        note(470, 0.18, 0, 320);
        refresh();
      };
    });
    $$('.tricks button').forEach((el) => {
      el.disabled = routine.length >= 6;
    });
    $('#perform').disabled = !routine.length;
    save();
  }
  $$('.tricks button').forEach((el, i) => {
    el.onclick = () => {
      if (routine.length >= 6) return;
      routine.push(i);
      note(tricks[i].tone, 0.28);
      refresh();
    };
  });
  $('#perform').onclick = perform;
  refresh();
}
const melody = [
  523, 0, 659, 784, 880, 784, 659, 0, 587, 659, 784, 0, 659, 587, 523, 0, 659, 0, 784, 880, 1047, 880, 784,
  659, 587, 659, 784, 988, 784, 0, 659, 587,
];
function playMusic(m) {
  if (m.time < m.nextBeat) return;
  const i = m.beat++ % melody.length;
  m.nextBeat += 0.215;
  if (melody[i]) note(melody[i], 0.32, 0, melody[i], 0.039);
  if (i % 4 === 0) {
    const bass = [131, 110, 147, 98, 131, 110, 147, 98][i / 4];
    note(bass, 0.68, 0, bass, 0.048);
    note(bass * 1.5, 0.51, 0, bass * 1.5, 0.022);
  }
}

function perform() {
  newGame(0, 0);
  const m = match;
  Object.assign(m, { show: true, nextBeat: 0, beat: 0, spot: 1.04 });
  arena.classList.add('showtime');
  phase('show');
  $('#pause').hidden = track.hidden = false;
  $('.branch span').textContent = 'Min show';
  $('.branch .stars').innerHTML = svg('music');
  $('.branch').setAttribute('aria-label', 'Min show');
  say(m.person === 3 ? athleteName(m.person) : 'Min show · ' + athleteName(m.person));
  track.innerHTML = player.routine
    .map((v) => '<span class="cue shown ' + tricks[v].color + '">' + svg('arrow', 'dir' + v) + '</span>')
    .join('');
  let stepIndex = 0;
  function showClip(clip, duration, then) {
    m.clip = { x: m.spot, ...clip };
    animate(clip.kind, duration, then);
  }
  function playNext() {
    const cues = $$('.cue');
    if (stepIndex === player.routine.length) {
      phase('finale');
      $('#pause').hidden = true;
      say('Vilken show!');
      chime(true);
      celebrate(true);
      message('');
      controls.innerHTML =
        '<button class="action purple" id="encore">' +
        svg('swap') +
        'Se igen</button>' +
        '<button class="action coral" id="edit-show">Ändra</button>';
      $('#encore').onclick = perform;
      $('#edit-show').onclick = () => {
        goHome();
        studio();
      };
      showClip({ kind: 'bow' }, 1.22);
      return;
    }
    const trick = tricks[player.routine[stepIndex]];
    cues.forEach((el, i) => el.classList.toggle('highlight', i === stepIndex));
    stepIndex++;
    message(stepIndex + ' av ' + player.routine.length);
    controls.innerHTML = '<div class="caption">' + svg('music') + trick.title + svg('music') + '</div>';
    if (trick.kind === 'invert') {
      m.spot += 0.83;
      showClip({ kind: 'mount' }, 1.075, () =>
        showClip({ kind: 'hold' }, 1.075, () =>
          showClip({ kind: 'dismount' }, 1.075, () => {
            m.spot -= 0.83;
            playNext();
          })
        )
      );
    } else {
      const flip = trick.kind !== 'wheel';
      const clip = flip
        ? {
            kind: 'flip',
            shape: trick.kind === 'star' ? 'star' : 'tuck',
            distance: trick.kind === 'star' ? 0.12 : 1.84,
          }
        : { kind: 'wheel' };
      showClip(clip, 1.505, () => {
        m.spot += flip ? clip.distance : 2.06;
        showClip({ kind: 'salute', landed: flip, yaw: flip ? 0 : 180 }, 0.76, () =>
          showClip({ kind: 'turn', yaw: flip ? 0 : 180 }, 0.48, playNext)
        );
      });
    }
  }
  showClip({ kind: 'bow' }, 0.86, playNext);
  arena.focus({ preventScroll: true });
  render();
  runClock();
}

// Native button clicks handle Enter. Keyboard shortcuts share the same
// state transitions as mouse, touch and assistive switch input.
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || modal.open) return;
  if (!match) {
    if (!e.repeat && ['1', '2', '3', '4', '5', '6'].includes(e.key)) prepare(Number(e.key) - 1);
    return;
  }
  const m = match;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (e.repeat) return;
    if (m.phase === 'replay' && m.mode === 'dance') prepareDance();
    else if (m.phase === 'replay') result();
    else if (['ready', 'finale'].includes(m.phase)) goHome();
    else pause();
    return;
  }
  if (m.paused) return;
  if (e.key.toLowerCase() === 'p' && !e.repeat) {
    if (m.phase === 'replay') toggleReplay();
    else pause();
    return;
  }
  if (e.key === ' ' && document.activeElement.matches('button:focus-visible, #share-results')) return;
  if (m.phase === 'parade' || m.phase === 'ready') {
    if ([' ', 'Enter'].includes(e.key) && !document.activeElement.matches('button:focus-visible')) {
      e.preventDefault();
      if (!e.repeat) {
        if (m.phase === 'parade') finishParade();
        else start();
      }
    }
    return;
  }
  if (m.phase === 'replay') {
    if (e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) toggleReplay();
    }
    if (e.key.toLowerCase() === 'k' && !e.repeat) $('#angle').click();
    if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
      e.preventDefault();
      const step = m.replay.music ? 1 / 30 : 0.05;
      seekReplay(m.replay.time + (e.key === 'ArrowRight' ? step : -step));
    }
    return;
  }
  if (m.show) return;
  if (m.branch === 2 && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat) steer(e.key, e.key === 'ArrowLeft' ? -1 : 1);
    return;
  }
  if (m.cue?.options) {
    const idx = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].indexOf(e.key);
    const v = idx !== -1 ? idx : Number(e.key) - 1;
    if (Number.isInteger(v) && v >= 0 && v < m.cue.options.length) {
      e.preventDefault();
      if (!e.repeat) select(v, e.timeStamp);
    }
  } else if ([' ', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat) hit();
  }
});
document.addEventListener('keyup', (e) => stopSteering(e.key));
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('resize', render);
if (window.ResizeObserver) new ResizeObserver(render).observe(arena);
let confettiFrame = 0;
function celebrate(big) {
  if (reduced.matches) return;
  cancelAnimationFrame(confettiFrame);
  const canvas = $('#celebrate');
  const g = canvas.getContext('2d');
  const w = (canvas.width = canvas.clientWidth),
    h = (canvas.height = canvas.clientHeight);
  const colors = ['#ffdc3c', '#ff5298', '#52f5df', '#a872fc', '#fff49d', '#ff9351'];
  const pieces = Array.from({ length: big ? 116 : 32 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return {
      x: w * (0.5 + side * (big ? 0.47 : 0.21)),
      y: h * (big ? 0.92 : 0.64),
      vx: -side * (0.04 + Math.random() * 0.47) * w,
      vy: -h * (0.29 + Math.random() * 0.72) * (big ? 2.16 : 1.04),
      color: colors[i % colors.length],
      spin: (Math.random() - 0.5) * 16,
      size: Math.min(w, h) * (0.008 + 0.012 * Math.random()),
    };
  });
  const start = performance.now();
  function draw(now) {
    const t = (now - start) / 1000;
    g.clearRect(0, 0, w, h);
    const remaining = (big ? 1.54 : 1.06) - t;
    if (remaining <= 0) return;
    g.globalAlpha = Math.min(1, remaining * 3.4);
    for (const piece of pieces) {
      const { x, y, vx, vy, color, size, spin } = piece;
      g.save();
      g.translate(x + vx * t, y + vy * t + 1.43 * h * t * t);
      g.rotate(t * spin);
      g.fillStyle = color;
      g.fillRect(-size * 0.3, -size * 0.5, size * 0.66 * Math.cos(t * 9), size);
      g.restore();
    }
    confettiFrame = requestAnimationFrame(draw);
  }
  confettiFrame = requestAnimationFrame(draw);
}
setupMenu();
