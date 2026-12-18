import {
  distances,
  floorDuration,
  flightTime,
  finalYaw,
  TRAMP_X,
  LAND_HEIGHT,
  BALANCE_X,
  BED_X,
  BED_HEIGHT,
  bounceTime,
  straightJumps,
} from './motion.mjs';

export const teamFloor = [
  { kind: 'roundoff' },
  { kind: 'flick' },
  { kind: 'flip', shape: 'tuck', back: true, twist: 0 },
];
export const teamVault = { kind: 'vault', shape: 'layout', twist: 2 };
export const shapes = ['tuck', 'pike', 'layout'];
export const vaultShapes = ['layout', 'tuck', 'pike', 'jump', 'doubleTuck', 'doublePike'];
export const flips = [...shapes, 'doubleTuck', 'doublePike'];
export const bounceGroups = [
  { title: 'Hopp', shapes: straightJumps },
  { title: 'Volt framåt', shapes: flips },
  { title: 'Salto bakåt', shapes: flips },
];
export const bounceGroup = (move) => (straightJumps.includes(move.shape) ? 0 : move.back ? 2 : 1);
export const teamBounces = ['star', 'tuck', 'tuck'].map((shape, i) => ({
  kind: 'rebound',
  shape,
  back: i === 2,
  twist: 0,
}));
export function validBounces(data) {
  return teamBounces.map((preset, i) => {
    const move = Array.isArray(data) && data[i];
    if (!move || ![...straightJumps, ...flips].includes(move.shape)) return { ...preset };
    const back = move.back === true && !straightJumps.includes(move.shape);
    const twist = allowedTwists(move.shape).includes(move.twist) ? move.twist : 0;
    return { kind: 'rebound', shape: move.shape, back, twist };
  });
}
export const twistLabels = ['Ingen skruv', 'Halvskruv', 'Helskruv', '1½ skruv', 'Dubbelskruv'];
export const shapeNames = {
  tuck: 'Grupperad volt',
  pike: 'Pikvolt',
  layout: 'Sträckt volt',
  jump: 'Rakt hopp',
  doubleTuck: 'Dubbel grupperad',
  doublePike: 'Dubbel pik',
  star: 'Stjärnhopp',
  tuckJump: 'Grupperat hopp',
  pikeJump: 'Pikhopp',
  straddle: 'Grenhopp',
};
const moves = {
  run: 'Ansats',
  stand: 'Ta sats',
  windup: 'Ta sats',
  wheel: 'Hjulning',
  roundoff: 'Rondat',
  flick: 'Flickis',
  spring: 'Handvolt',
  land: 'Landa',
  salute: 'Landning',
  mount: 'Upp på händer',
  dismount: 'Ner på fötter',
  hold: 'Handstående',
  fall: 'Fall',
  bow: 'Tacka',
};
const backShapes = {
  tuck: 'Grupperad salto',
  pike: 'Pikerad salto',
  layout: 'Sträckt salto',
  doubleTuck: 'Dubbel salto',
  doublePike: 'Dubbel pikerad salto',
};

export function describe(move, short = false) {
  if (!move) return '';
  if (move.prep) return 'Förstuds';
  if (moves[move.kind]) return moves[move.kind];
  const base =
    (move.back && backShapes[move.shape]) || shapeNames[move.shape] || (move.back ? 'Salto' : 'Frivolt');
  const full = move.kind === 'vault' && move.shape === 'layout' ? base + ' framåt' : base;
  const label = short ? base : move.twist ? full + ' med ' + twistLabels[move.twist].toLowerCase() : full;
  return label;
}
export function choices(series) {
  const last = series.at(-1)?.kind;
  if (last === 'flip') return [];
  const back = ['roundoff', 'wheel', 'flick'].includes(last);
  const items = series.length < 4 ? (back ? ['flick'] : ['roundoff', 'wheel', 'spring']) : [];
  return [...items.map((kind) => ({ kind })), { kind: 'flip', back, shape: 'tuck', twist: 0 }];
}
export function allowedTwists(shape) {
  return ['doubleTuck', 'doublePike'].includes(shape) ? [0, 1, 2] : [0, 1, 2, 3, 4];
}
function withForm(move, source, vault) {
  const list = vault ? vaultShapes : shapes;
  const shape = list.includes(source?.shape) ? source.shape : move.shape;
  const twist = allowedTwists(shape).includes(source?.twist) ? source.twist : 0;
  return { ...move, shape, twist };
}
export function validFloor(data) {
  if (!Array.isArray(data)) return teamFloor.slice();
  const series = [];
  for (const entry of data.slice(0, 5)) {
    const move = choices(series).find((o) => o.kind === entry?.kind);
    if (!move) break;
    series.push(move.kind === 'flip' ? withForm(move, entry, false) : move);
  }
  return series.length ? series : teamFloor.slice();
}
export function validVault(data) {
  return data?.kind === 'vault' ? withForm(teamVault, data, true) : { ...teamVault };
}

// A replay stores the chosen skills, not screen pixels or a random seed.
// Reconstructing the trajectory lets the player switch cameras mid-flight.
export function makeClip(move, previous = null) {
  const last = previous?.clip;
  const x = previous?.endX ?? 0,
    y = previous?.endY ?? 0;
  const clip = { ...move, x, y };
  let duration = floorDuration[clip.kind];
  let stride = distances[clip.kind] || 0;
  let endY = y;
  switch (clip.kind) {
    case 'stand':
      clip.yaw = 180;
      duration = 1.22;
      break;
    case 'run':
      duration = clip.vault ? 2.45 : 1.99;
      stride = clip.vault ? TRAMP_X : 6.25;
      break;
    case 'flip':
      duration = flightTime(clip.shape, clip.power, false);
      break;
    case 'vault':
      duration = flightTime(clip.shape, clip.power);
      stride = 3.19 + 0.63 * (clip.power ?? 1);
      clip.distance = stride;
      endY = LAND_HEIGHT;
      break;
    case 'windup':
      clip.x = BED_X;
      clip.y = endY = BED_HEIGHT;
      duration = 0.46;
      break;
    case 'rebound':
      clip.x = BED_X;
      clip.y = endY = BED_HEIGHT;
      clip.yaw = last ? finalYaw(last) % 360 : 0;
      duration = bounceTime(clip);
      break;
    case 'salute':
      clip.bed = last?.kind === 'rebound';
      clip.landed = clip.bed || ['vault', 'flip'].includes(last?.kind);
      clip.yaw = last ? finalYaw(last) : 0;
      duration = 0.84;
      break;
    case 'fall':
      // Retain the exact instant of the miss, including the last measured
      // handstand lean, so the first frame of the fall matches the replay.
      clip.source = last;
      clip.at = previous.until ?? 1;
      clip.yaw = last.kind === 'hold' && last.lean > 0 ? 180 : finalYaw(last);
      duration = last.kind === 'hold' ? 1.52 : 1.08;
      break;
    case 'mount':
    case 'hold':
    case 'dismount':
      clip.x = BALANCE_X;
      duration = move.kind === 'hold' ? 0 : 1.09;
      break;
  }
  return { clip, duration, endX: clip.x + stride, endY };
}

export function locateClip(timeline, seconds) {
  let left = Math.max(0, seconds),
    index = 0;
  while (index < timeline.length - 1 && left > timeline[index].duration) {
    left -= timeline[index].duration;
    index++;
  }
  const segment = timeline[index];
  const t = segment.duration ? Math.min(1, left / segment.duration) : 1;
  let clip = segment.clip;
  if (clip.kind === 'hold' && segment.samples?.length) {
    const samples = segment.samples;
    let lo = 0,
      hi = samples.length - 1;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (samples[mid][0] < left) lo = mid;
      else hi = mid;
    }
    const a = samples[lo],
      b = samples[hi];
    const weight = Math.max(0, Math.min(1, (left - a[0]) / (b[0] - a[0] || 1)));
    clip = { ...clip, lean: a[1] + (b[1] - a[1]) * weight };
  }
  return { clip, t: t * (segment.until ?? 1), index };
}
