// Metres and seconds. +X goes down the track, +Y goes up, +Z faces the stands.
// All poses are sampled from time, also when dragging the replay playhead.
import { Quaternion, Vector3 } from 'three';

export const radians = Math.PI / 180;
const { sin, cos, PI, sqrt } = Math;
const xAxis = new Vector3(1, 0, 0),
  yAxis = new Vector3(0, 1, 0),
  zAxis = new Vector3(0, 0, 1);
const rx = (degrees) => new Quaternion().setFromAxisAngle(xAxis, degrees * radians);
const ry = (degrees) => new Quaternion().setFromAxisAngle(yAxis, degrees * radians);
const rz = (degrees) => new Quaternion().setFromAxisAngle(zAxis, degrees * radians);
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const plus = (p, q, x, y, z) => V(x, y, z).applyQuaternion(q).add(p);
const mix = (a, b, u) => a + (b - a) * u;
const bound = (t) => Math.max(0, Math.min(1, t));
export function smooth(t, a = 0, b = 1) {
  const x = bound((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}
const pair = (v, i) => (Array.isArray(v) ? v[i] : v);
const mean = (a, b) => a.clone().lerp(b, 0.5);
const sides = [1, -1];

// Piecewise Hermite interpolation with monotone tangents. Foot plants and
// holds have zero velocity, while adjoining motions flow through key poses.
function curves(t, frames) {
  const n = frames.length - 1;
  let i = 0;
  while (i < n - 1 && t > frames[i + 1][0]) i++;
  const a = frames[i],
    b = frames[i + 1],
    h = b[0] - a[0],
    x = bound((t - a[0]) / h);
  const c = frames[i - 1] || a,
    d = frames[i + 2] || b;
  const tangent = (a, b) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  const v = [];
  for (let k = 1; k < a.length; k++) {
    const s = (b[k] - a[k]) / h,
      u = c === a ? s : tangent((a[k] - c[k]) / (a[0] - c[0]), s);
    const w = d === b ? s : tangent(s, (d[k] - b[k]) / (d[0] - b[0]));
    v.push(mix(a[k], b[k], x * x * (3 - 2 * x)) + h * x * (1 - x) * (u * (1 - x) - w * x));
  }
  return v;
}

export const sizes = {
  thigh: 0.354,
  shin: 0.35,
  arm: 0.265,
  forearm: 0.236,
  sole: 0.062,
  palm: 0.039,
  pelvis: 0.084,
  shoulder: 0.153,
  chest: 0.36,
  neck: 0.442,
  head: 0.609,
};
const S = sizes;
const twistOf = (clip) => 180 * (clip.twist || 0);
export const TRAMP_X = 8.35,
  TRAMP_HEIGHT = 0.37,
  LAND_HEIGHT = 0.29,
  BALANCE_X = 9.4,
  BED_X = 9.32,
  BED_HEIGHT = 0.82,
  BED_DIP = 0.325;
export const straightJumps = ['jump', 'star', 'tuckJump', 'pikeJump', 'straddle'];
export const bounceDeparture = 0.115,
  bounceTouch = 0.885;
export function bounceHeight(clip) {
  // Choose the initial impulse once. A choice in the air cannot change it.
  if (clip.prep) return 0.82;
  return (
    (clip.chooseInAir || clip.shape.startsWith('double') ? 2.45 : 2.03) * (0.65 + 0.35 * (clip.power ?? 1))
  );
}
export function bounceTime(clip) {
  return Math.sqrt((8 * bounceHeight(clip)) / 9.81) / (bounceTouch - bounceDeparture);
}
export const floorDuration = {
  wheel: 1.04,
  roundoff: 0.88,
  spring: 0.85,
  flick: 0.77,
  flip: Math.sqrt((8 * 1.04) / 9.81) / 0.688,
};
export const distances = { wheel: 2.06, roundoff: 2.38, spring: 2.51, flick: 2.14, flip: 1.84 };
function arcHeight(shape, power = 1, vault = true) {
  const rise = !vault ? 1.04 : shape.startsWith('double') ? 2.45 : shape === 'jump' ? 1.42 : 2.05;
  return rise * (0.79 + 0.21 * power);
}
export function flightTime(shape, power = 1, vault = true) {
  // The airborne part, excluding spring compression and knee absorption,
  // follows a ballistic arc at normal gravity when watched at 1×.
  const air = Math.sqrt((8 * arcHeight(shape, power, vault)) / 9.81);
  return air / (vault ? 0.749 : 0.688);
}

// Analytic two-link IK. Pole is the direction the knee/elbow should point.
function bend(root, target, pole, upper, lower) {
  const d = target.clone().sub(root);
  const len = Math.max(0.001, Math.min(upper + lower, d.length()));
  d.normalize();
  const along = (upper * upper - lower * lower + len * len) / (2 * len);
  pole.addScaledVector(d, -pole.dot(d)).normalize();
  return root
    .clone()
    .addScaledVector(d, along)
    .addScaledVector(pole, sqrt(Math.max(0, upper * upper - along * along)));
}
function solveArm(limb, target, pole) {
  const vector = target.clone().sub(limb.shoulder);
  if (vector.length() > S.arm + S.forearm) vector.setLength(S.arm + S.forearm);
  limb.wrist.copy(limb.shoulder).add(vector);
  limb.elbow = bend(limb.shoulder, limb.wrist, pole, S.arm, S.forearm);
  limb.hand.setFromUnitVectors(V(0, -1), limb.wrist.clone().sub(limb.elbow).normalize());
}
function shapeBody({
  spin = 0,
  yaw = 0,
  look = 0,
  turn = 0,
  roll = 0,
  arm = 15,
  elbow = 0,
  flare = 6,
  hip = 0,
  knee = 0,
  split = 0,
  point = 0,
  wrist = 0,
  fold = 0,
  wrap = 0,
  arch = 0,
  offset = 0,
} = {}) {
  const body = rz(-spin).multiply(ry(-yaw)).multiply(rx(roll));
  const chest = body.clone().multiply(rz(-arch));
  const head = chest.clone().multiply(ry(-turn)).multiply(rz(look));
  const neck = V(0, S.neck, 0).applyQuaternion(chest);
  const face = plus(neck, head, 0.012, S.head - S.neck, 0);
  const pose = { body, chest, head, face, neck, yaw, spin, root: V(), side: [], swing: offset };
  for (let i = 0; i < 2; i++) {
    const s = sides[i];
    const hipJoint = V(0, 0, s * S.pelvis).applyQuaternion(body);
    const q = body
      .clone()
      .multiply(rz(pair(hip, i)))
      .multiply(rx(-s * pair(split, i)));
    const leg = plus(hipJoint, q, 0, -S.thigh, 0);
    q.multiply(rz(-pair(knee, i)));
    const ankle = plus(leg, q, 0, -S.shin, 0);
    const foot = q.multiply(rz(-pair(point, i)));
    const shoulder = V(0, S.chest, s * S.shoulder).applyQuaternion(chest);
    const aq = chest
      .clone()
      .multiply(rz(pair(arm, i)))
      .multiply(rx(-s * pair(flare, i)));
    const joint = plus(shoulder, aq, 0, -S.arm, 0);
    aq.multiply(rz(pair(elbow, i)));
    const handJoint = plus(joint, aq, 0, -S.forearm, 0);
    const hand = aq.multiply(rz(pair(wrist, i)));
    const limb = { hip: hipJoint, knee: leg, ankle, foot, shoulder, elbow: joint, wrist: handJoint, hand };
    if (fold > 0) {
      // Reach past the knees in a pike, clasp the shins when tucked.
      const tucked = pair(knee, i) > 60;
      const goal = leg
        .clone()
        .lerp(ankle, tucked ? 0.24 : 0.48)
        .add(V(tucked ? 0.04 : 0.009, 0, s * 0.064).applyQuaternion(body));
      solveArm(limb, handJoint.clone().lerp(goal, fold), V(0.28, -0.85, s * 0.54).applyQuaternion(body));
      const grip = ankle.clone().sub(leg).normalize();
      limb.hand.slerp(new Quaternion().setFromUnitVectors(V(0, -1), grip), fold * 0.85);
    }
    if (wrap > 0) {
      const cross = V(0.142, 0.259 + s * 0.039, -s * 0.005).applyQuaternion(chest);
      solveArm(limb, handJoint.clone().lerp(cross, wrap), V(0.36, -1, s * 0.31).applyQuaternion(chest));
      const across = V(0.06, 0.64, -s).normalize().applyQuaternion(chest);
      limb.hand.slerp(new Quaternion().setFromUnitVectors(V(0, -1), across), wrap);
    }
    pose.side.push(limb);
  }
  return pose;
}
export function extremities(l) {
  return {
    toe: plus(l.ankle, l.foot, 0.136, -0.039, 0),
    heel: plus(l.ankle, l.foot, -0.024, -0.036, 0),
    fingers: plus(l.wrist, l.hand, 0, -0.116, 0),
  };
}
export function floorY(p) {
  let min = p.face.y - 0.155;
  for (const l of p.side) {
    const { toe, heel, fingers } = extremities(l);
    min = Math.min(
      min,
      l.ankle.y - 0.044,
      toe.y - 0.023,
      heel.y - 0.026,
      l.knee.y - 0.054,
      l.wrist.y - S.palm,
      fingers.y - 0.014,
      l.elbow.y - 0.038
    );
  }
  return min;
}
function centreOfMass(p) {
  const c = p.neck.clone().multiplyScalar(0.191).addScaledVector(p.face, 0.121);
  for (const l of p.side) {
    c.addScaledVector(l.knee, 0.091).addScaledVector(l.ankle, 0.06);
    c.addScaledVector(l.shoulder, 0.025).addScaledVector(l.elbow, 0.038).addScaledVector(l.wrist, 0.018);
  }
  return c;
}
function feetMid(p) {
  return mean(p.side[0].ankle, p.side[1].ankle);
}
function handsMid(p) {
  return mean(p.side[0].wrist, p.side[1].wrist);
}
function cover(p, x = 0, height = 0) {
  const v = feetMid(p);
  p.root.set(x - v.x, height - floorY(p), -v.z);
  return p;
}
function rise(p, x, y, z = 0) {
  p.root.set(x, Math.max(-floorY(p), y), z);
  return p;
}
function liftFeet(p) {
  let y = Infinity;
  for (const l of p.side) {
    const { toe, heel } = extremities(l);
    y = Math.min(y, toe.y - 0.023, heel.y - 0.026);
  }
  return -y;
}

// A two-foot rebound is shared by the end and beginning of connected skills.
// The offset is measured from the midpoint of the planted ankles.
const bounce = (back = false) => ({
  yaw: back ? 180 : 0,
  spin: back ? -8 : 8,
  hip: 28,
  knee: 40,
  point: -20,
  arm: back ? 149 : 169,
  flare: 9,
  look: back ? 5 : 6,
});
function run(t, vault = false) {
  const distance = vault ? TRAMP_X : 6.25;
  const hurdle = vault ? 1.6 : 1.15;
  const steps = vault ? 7 : 6;
  const stride = (distance - hurdle) / steps;
  const split = vault ? 0.805 : 0.8;
  const part = Math.min(1, t / split);
  const n = steps * part * (0.46 + 0.54 * part * (2 - part));
  const speed = smooth(part, 0, 0.4);
  const sway = sin(n * PI);
  const lean = 8 + 6 * speed;
  const right = -cos(n * PI);
  const p = shapeBody({
    spin: lean,
    look: 7,
    turn: 5 * sway,
    arm: [15 + 51 * right, -3 - 51 * right],
    elbow: [78 + 11 * right, 78 - 11 * right],
    flare: 9,
    roll: sway * 3,
    offset: sin((n - 0.16) * 2 * PI) * 18,
  });
  const height = 0.672 + 0.052 * sin(PI * (n - 0.26)) ** 2 + 0.03 * (1 - speed);
  p.root.set(n * stride, height, 0);
  for (let i = 0; i < 2; i++) {
    const limb = p.side[i];
    const f = (n + i) % 2;
    const [dx, dy, pitch] = curves(f, [
      [0, 0.24, 0.062, 0],
      [0.26, -0.02, 0.062, 0],
      [0.43, -0.19, 0.084, 10],
      [0.57, -0.33, 0.145, 42],
      [0.83, -0.52, 0.352, 63],
      [1.12, -0.36, 0.448, 58],
      [1.51, 0.15, 0.317, 20],
      [1.81, 0.34, 0.134, 3],
      [2, 0.24, 0.062, 0],
    ]);
    const target = V(dx * stride, dy - height, sides[i] * S.pelvis);
    const reach = target
      .clone()
      .sub(limb.hip)
      .clampLength(0, S.thigh + S.shin);
    limb.ankle = limb.hip.clone().add(reach);
    limb.knee = bend(limb.hip, limb.ankle, V(1, 0, 0), S.thigh, S.shin);
    limb.foot = rz(-pitch);
  }
  p.root.y = Math.max(p.root.y, -floorY(p));
  if (t < split) return p;
  const u = (t - split) / (1 - split);
  const dest = vault ? { spin: 10, hip: 39, knee: 58, point: -29, arm: 106, flare: 10, look: 8 } : bounce();
  const [hip, knee, arm] = curves(u, [
    [0, 14, 30, 34],
    [0.32, 51, 70, 94],
    [0.68, 34, 32, 158],
    [0.9, 11, 13, 170],
    [1, dest.hip, dest.knee, dest.arm],
  ]);
  const lead = steps % 2;
  const scissor = sin(u * PI) * 35;
  const leg = [hip, hip];
  leg[lead] -= scissor;
  leg[1 - lead] += scissor * 0.25;
  const end = cover(
    shapeBody({ ...dest, hip: leg, knee, point: mix(29, dest.point, smooth(u, 0.52, 0.92)), arm })
  );
  const y = vault ? TRAMP_HEIGHT : 0;
  end.root.set(
    mix(distance - hurdle, distance, u) + end.root.x * smooth(u, 0.62, 0.97),
    mix(height, end.root.y + y, u) + 0.24 * 4 * u * (1 - u),
    0
  );
  const a = smooth(u, 0, 0.34);
  blendAnatomy(p, end, a);
  end.root.y = Math.max(-floorY(end), end.root.y);
  end.compress = vault ? smooth(u, 0.86, 1) : 0;
  return end;
}

// TM1 advances in a shallow V at the recording's 121 BPM. Alternate eight
// travelling steps with eight shorter high steps to greet the stands.
export const paradeDuration = 30;
const marchTempo = 121 / 60;
const marchSteps = 58;
const footMarks = [0];
for (let i = 0; i < marchSteps - 1; i++) {
  const high = i < 48 && i % 16 >= 8;
  footMarks.push(footMarks[i] + (high ? 0.06 : 0.22));
}
const marchDistance = footMarks.at(-1);
const startZ = -4.85;
export const saluteTime = marchSteps / marchTempo;
export const paradeEndZ = startZ + marchDistance;
function march(lane, time) {
  const pulse = (time - 0.022) * marchTempo;
  const n = Math.max(0, Math.min(marchSteps, pulse + 0.042 * sin(lane * 3.8)));
  const step = Math.min(marchSteps - 1, Math.floor(n));
  const u = n - step;
  // Keep the supporting foot fixed while the hips ease between strides.
  // Both feet start together and close on the last beat before the salute.
  const plant = footMarks[step];
  const from = footMarks[step - 1] ?? plant;
  const to = footMarks[step + 1] ?? plant;
  const along = plant + 0.5 * (u ** 2 * (to - plant) - (1 - u) ** 2 * (plant - from));
  const walking = 1 - smooth(n, marchSteps - 1, marchSteps);
  const inward = 0.19 * lane / marchDistance;
  const stride = Math.hypot(1, inward);
  const yaw = 90 + Math.atan(inward) / radians;
  const heading = ry(-yaw);
  const rock = walking * sin(n * PI);
  const swing = walking * cos(n * PI);
  const sway = 0.028 * rock;
  const wave = pulse * PI + lane * 0.31;
  const high = smooth(n % 16, 7, 9) * (1 - smooth(n % 16, 14, 16)) * (n < 48 ? 1 : 0);
  const greet = high + smooth(n, marchSteps - 2, marchSteps);
  const lookAcross = high * (n < 16 ? 14 : n < 32 ? -14 : lane * 7);
  const p = shapeBody({
    yaw, spin: 3 * walking, roll: 1.7 * rock,
    turn: (90 - yaw) * 0.75 + 3 * sin(time * 3 + lane) + lookAcross,
    look: 3 + 2 * cos(n * 2 * PI) * walking,
    arm: [-7 - 27 * swing, 0], elbow: [15 - 5 * swing, 0], flare: 12,
    offset: 10 * sin(n * 2 * PI) * walking,
  });
  p.root.set(8 + 1.37 * lane, 0, startZ - 0.36 * Math.abs(lane));
  p.root.add(V(along * stride, 0, sway).applyQuaternion(heading));
  let height = mix(0.743 + 0.017 * sin(u * PI) ** 2, 0.763, 1 - walking);
  for (const [i, limb] of p.side.entries()) {
    const planted = step % 2 === i;
    const where = planted ? plant : mix(from, to, smooth(u));
    const lift = planted ? 0 : sin(u * PI) ** 2 * walking;
    limb.ankle = V((where - along) * stride, S.sole + (0.12 + 0.075 * high) * lift, sides[i] * S.pelvis - sway)
      .applyQuaternion(heading);
    limb.foot = heading.clone().multiply(rz(-lift * (19 + 17 * cos(u * PI))));
    const d = limb.ankle.clone().sub(limb.hip);
    height = Math.min(height, d.y + sqrt((S.thigh + S.shin) ** 2 - d.x ** 2 - d.z ** 2));
  }
  p.root.y = height;
  for (const limb of p.side) {
    limb.ankle.y -= height;
    limb.knee = bend(limb.hip, limb.ankle, V(1).applyQuaternion(heading), S.thigh, S.shin);
  }
  const [free, raised] = p.side;
  const target = V(0.198, 0.546 + 0.04 * cos(wave), -0.39 - 0.081 * sin(wave));
  solveArm(raised, target.applyQuaternion(heading), V(-0.2, -1, -0.4).applyQuaternion(heading));
  p.flag = {
    grip: plus(raised.wrist, raised.hand, 0, -0.046, 0),
    tilt: -0.19 * sin(wave - 0.43),
    wave,
  };
  if (greet) {
    const hello = V(0.084, 0.54, 0.39 + 0.043 * sin(1.7 * wave)).applyQuaternion(heading);
    const reach = free.wrist.clone().lerp(hello, greet);
    reach.add(V(0.16, 0, 0.06).applyQuaternion(heading).multiplyScalar(4 * greet * (1 - greet)));
    solveArm(free, reach, V(-0.11, -1, 0.75).applyQuaternion(heading));
    free.hand.slerp(heading.multiply(rz(179)).multiply(rx(24 * sin(1.7 * wave))), greet);
  }
  return p;
}

function blendAnatomy(a, b, t) {
  if (t >= 1) return;
  // Interpolate rotations, not endpoints: both links retain their exact
  // lengths even halfway through the hurdle's overhead arm swing.
  const link = (a, b, length) => {
    const from = a.normalize();
    const rotation = new Quaternion().setFromUnitVectors(from, b.normalize());
    return from.applyQuaternion(new Quaternion().slerp(rotation, t)).multiplyScalar(length);
  };
  for (const f of ['body', 'chest', 'head']) b[f].slerp(a[f], 1 - t);
  b.neck.set(0, S.neck, 0).applyQuaternion(b.chest);
  b.face.copy(plus(b.neck, b.head, 0.012, S.head - S.neck, 0));
  for (let i = 0; i < 2; i++) {
    const l = a.side[i],
      r = b.side[i],
      s = sides[i];
    for (const f of ['hand', 'foot']) r[f].slerp(l[f], 1 - t);
    for (const [root, mid, tip, upper, lower] of [
      ['hip', 'knee', 'ankle', S.thigh, S.shin],
      ['shoulder', 'elbow', 'wrist', S.arm, S.forearm],
    ]) {
      const proximal = link(l[mid].clone().sub(l[root]), r[mid].clone().sub(r[root]), upper);
      const distal = link(l[tip].clone().sub(l[mid]), r[tip].clone().sub(r[mid]), lower);
      if (root === 'hip') r.hip.set(0, 0, s * S.pelvis).applyQuaternion(b.body);
      else r.shoulder.set(0, S.chest, s * S.shoulder).applyQuaternion(b.chest);
      r[mid].copy(r[root]).add(proximal);
      r[tip].copy(r[mid]).add(distal);
    }
  }
}

// Cartwheel and round-off turn around the longitudinal axis. The leading
// leg passes through a split. The round-off snaps both feet down together.
function handspring(kind, t) {
  const backward = kind === 'flick',
    wheel = kind === 'wheel',
    turns = wheel || kind === 'roundoff';
  const d = distances[kind];
  const initial = bounce(backward),
    final = bounce(turns || backward);
  // spin, yaw, right & left hip, right & left knee, arm, split,
  // foot extension, arm splay, head pitch.
  const first = [0, initial.spin, initial.yaw, 28, 28, 40, 40, initial.arm, 0, -20, 9, initial.look];
  const end = [1, final.spin + 360, final.yaw, 28, 28, 40, 40, final.arm, 0, -20, 9, final.look];
  const wheelKeys = [
    first,
    [0.12, 36, 7, -10, 48, 18, 28, 173, 2, 1, 7, 17],
    [0.24, 79, 22, -48, 67, 2, 8, 180, 18, 38, 5, 21],
    [0.34, 123, 54, -38, 56, 0, 1, 180, 51, 60, 2, 22],
    [0.46, 171, 87, -3, 0, 0, 0, 180, wheel ? 81 : 53, 68, 0, 15],
    [0.53, 195, 103, -2, 6, 0, 0, 180, wheel ? 78 : 35, 69, 0, 10],
    [0.65, 247, 143, wheel ? 50 : 20, wheel ? -40 : 20, 1, 1, 174, wheel ? 36 : 3, 54, 4, 0],
    [0.77, 298, 173, wheel ? 48 : 19, wheel ? -36 : 19, wheel ? 5 : 0, 1, 156, 2, 27, 9, -2],
    [0.88, 340, 180, wheel ? 22 : 8, wheel ? -3 : 8, 8, 8, 149, 0, -10, 11, 0],
    end,
  ];
  const backKeys = [
    first,
    [0.09, 3, 180, 42, 42, 72, 72, 68, 0, -27, 8, 6],
    [0.18, 22, 180, 4, 4, 25, 25, 147, 0, 2, 6, 12],
    [0.29, 62, 180, -23, -23, 7, 7, 184, 0, 52, 3, 18],
    [0.41, 112, 180, -34, -34, 3, 3, 186, 0, 67, 0, 23],
    [0.51, 164, 180, -28, -28, 1, 1, 184, 0, 68, 0, 19],
    [0.57, 190, 180, -9, -9, 0, 0, 180, 0, 68, 0, 12],
    [0.67, 237, 180, 20, 20, 0, 0, 169, 0, 65, 2, 2],
    [0.8, 294, 180, 18, 18, 1, 1, 147, 0, 44, 6, -3],
    [0.9, 337, 180, 16, 16, 7, 7, 138, 0, -5, 9, 1],
    end,
  ];
  const frontKeys = [
    first,
    [0.13, 40, 0, 51, -13, 28, 9, 177, 1, 5, 5, 15],
    [0.27, 90, 0, 61, -55, 4, 0, 180, 3, 40, 2, 26],
    [0.39, 137, 0, 39, -24, 0, 0, 185, 2, 59, 1, 22],
    [0.51, 184, 0, 8, -2, 0, 0, 182, 0, 68, 0, 18],
    [0.62, 229, 0, -24, -24, 0, 0, 185, 0, 68, 0, 15],
    [0.74, 283, 0, -28, -28, 1, 1, 187, 0, 60, 1, 16],
    [0.9, 345, 0, -2, -2, 7, 7, 183, 0, 6, 5, 12],
    end,
  ];
  const [spin, yaw, h0, h1, k0, k1, arm, split, point, flare, look] = curves(
    t,
    turns ? wheelKeys : backward ? backKeys : frontKeys
  );
  const p = shapeBody({ spin, yaw, hip: [h0, h1], knee: [k0, k1], arm, split, flare, point, look });
  const handTime = backward ? 0.545 : turns ? 0.49 : 0.47;
  const handX = d * (backward ? 0.55 : turns ? 0.53 : 0.51);
  const onHands =
    smooth(t, handTime - 0.149, handTime - 0.058) * (1 - smooth(t, handTime + 0.053, handTime + 0.154));
  const contact =
    smooth(t, handTime - 0.13, handTime - 0.065) * (1 - smooth(t, handTime + 0.05, handTime + 0.105));
  const palms = handsMid(p),
    feet = feetMid(p);
  const start = -feet.x,
    finish = d - feet.x;
  const midX = handX - palms.x;
  const startSupport = backward ? 0.135 : 0.145,
    endSupport = wheel ? 0.93 : 0.91;
  const [trackX, height] = curves(
    t,
    backward
      ? [
          [0, -0.09, 0.7],
          [0.11, 0.05, 0.579],
          [0.25, 0.424, 0.86],
          [0.36, 0.571, 0.89],
          [0.45, 0.721, 0.795],
          [0.545, handX, 0.9],
          [0.67, 1.53, 0.828],
          [0.8, 1.85, 0.813],
          [0.93, 2.1, 0.68],
          [1, d + 0.08, 0.71],
        ]
      : turns
        ? [
            [0, 0.09, 0.69],
            [0.16, 0.33, 0.72],
            [0.29, 0.68, 0.636],
            [0.49, handX, 0.898],
            [0.69, d * 0.78, 0.797],
            [0.84, d * 0.925, 0.628],
            [1, d + 0.08, 0.695],
          ]
        : [
            [0, 0.09, 0.69],
            [0.16, 0.33, 0.68],
            [0.32, 0.68, 0.714],
            [0.47, handX, 0.86],
            [0.66, 1.79, 1.01],
            [0.81, 2.13, 0.97],
            [1, d - 0.08, 0.695],
          ]
  );
  let x = mix(start, trackX, smooth(t, 0.028, startSupport));
  x = mix(x, finish, smooth(t, endSupport - 0.08, 0.984));
  x = mix(x, midX, onHands * (wheel ? 0.55 : turns ? 0.73 : backward ? 0.61 : 0.79));
  const bed = Math.max(-S.sole, liftFeet(p));
  let y = mix(bed, height, smooth(t, backward ? 0.146 : 0.065, backward ? 0.28 : 0.28));
  y = mix(y, bed, smooth(t, wheel ? 0.708 : 0.815, wheel ? 0.865 : 0.954));
  y = mix(y, -palms.y + S.palm, onHands);
  p.root.set(x, Math.max(y, bed), -palms.z * onHands);
  for (let i = 0; i < 2; i++) {
    const l = p.side[i];
    const handWeight = turns
      ? contact *
        smooth(t, handTime - 0.17 + (1 - i) * 0.055, handTime - 0.096 + (1 - i) * 0.055) *
        (1 - smooth(t, handTime + 0.032 + (1 - i) * 0.038, handTime + 0.1 + (1 - i) * 0.038))
      : contact;
    // Rotate the hands flat before contact so the wrist can push off.
    const flat = ry(-(turns ? 90 : initial.yaw)).multiply(rz(90));
    const splay = turns ? sides[i] * S.shoulder : 0;
    const goal = V(handX + splay, S.palm, turns ? 0 : sides[i] * (backward ? -1 : 1) * S.shoulder).sub(
      p.root
    );
    const handQ = l.hand.clone();
    if (handWeight > 0.001) {
      solveArm(l, l.wrist.clone().lerp(goal, handWeight), V(-1, 0, sides[i] * 0.7));
    }
    l.hand
      .copy(handQ)
      .slerp(
        flat,
        smooth(t, handTime - 0.225, handTime - 0.125) * (1 - smooth(t, handTime + 0.115, handTime + 0.245))
      );
  }
  p.root.y = Math.max(p.root.y, -floorY(p));
  return p;
}

// The feet and the fabric share the same displacement on contact. At
// full compression speed is zero. At release the bed is moving fastest.
function bedPush(clip, t) {
  const u = smooth(t);
  const compress = cos(t * PI * 0.5);
  const p = cover(
    shapeBody({
      yaw: clip.yaw || 0,
      arch: mix(12, 0, u),
      hip: mix(40, 1, u),
      knee: mix(60, 1, u),
      arm: mix(102, 178, u),
      flare: mix(24, 6, u),
      point: mix(-20, 46, u),
      look: mix(8, 1, u),
    }),
    0,
    -BED_DIP * compress
  );
  p.compress = compress;
  return p;
}
function takeOff(clip, t) {
  if (clip.kind === 'rebound') return bedPush(clip, t);
  const vault = clip.kind === 'vault';
  const facing = clip.back ? 180 : 0;
  const start = vault
    ? { spin: 10, hip: 39, knee: 58, point: -29, arm: 106, flare: 10, look: 8 }
    : bounce(clip.back);
  const u = smooth(t);
  const hip = mix(start.hip, 1, u),
    knee = mix(start.knee, 1, u);
  const p = cover(
    shapeBody({
      spin: mix(start.spin, 0, u),
      yaw: facing,
      hip,
      knee,
      arm: mix(start.arm, 178, u),
      flare: mix(start.flare, 6, u),
      point: mix(start.point, 46, u),
      look: mix(start.look, 1, u),
    }),
    0,
    vault ? TRAMP_HEIGHT + 0.082 * u : 0
  );
  p.compress = vault ? 1 - u : 0;
  return p;
}
// At first contact the centre of mass is over the ankles. Turning 180°
// in flight then has no effect on the preceding take-off trajectory.
const contactHip = 5.246;
function catchFeet(yaw, t) {
  const [hip, knee, point, arm, flare, look, lean] = curves(t, [
    [0, contactHip, 6, 38, 151, 16, 2, 0],
    [0.22, 17, 26, -13, 110, 24, 4, 4],
    [0.68, 54, 79, -25, 84, 20, 12, 18],
    [1, 40, 60, -20, 102, 24, 8, 12],
  ]);
  return cover(shapeBody({ yaw, arch: lean, hip, knee, point, arm, flare, look }));
}
export function finalYaw(clip) {
  if (clip.kind === 'rebound') return (clip.yaw || 0) + twistOf(clip);
  if (['roundoff', 'wheel', 'flick'].includes(clip.kind)) return 180;
  if (['flip', 'vault'].includes(clip.kind)) return (clip.back ? 180 : 0) + twistOf(clip);
  return clip.yaw || 0;
}
function somersault(clip, t) {
  const vault = clip.kind === 'vault';
  const bed = clip.kind === 'rebound';
  const departure = bed ? bounceDeparture : vault ? 0.095 : 0.13,
    touch = bed ? bounceTouch : vault ? 0.844 : 0.818;
  const endY = vault ? LAND_HEIGHT : 0;
  const startYaw = bed ? clip.yaw || 0 : clip.back ? 180 : 0;
  const endYaw = finalYaw(clip);
  const shape = clip.shape || 'tuck';
  const jump = straightJumps.includes(shape),
    tuck = ['tuck', 'doubleTuck', 'tuckJump'].includes(shape),
    pike = ['pike', 'doublePike', 'pikeJump', 'straddle'].includes(shape);
  const double = shape.startsWith('double');
  const d = bed ? 0 : (clip.distance ?? (vault ? 3.82 : distances.flip));
  if (t <= departure) return takeOff(clip, t / departure);
  if (t >= touch) {
    const v = (t - touch) / (1 - touch);
    const p = catchFeet(endYaw, v);
    if (bed) {
      p.compress = sin(v * PI * 0.5);
      p.root.y -= BED_DIP * p.compress;
    }
    p.root.add(V(d, endY));
    return p;
  }
  const u = (t - departure) / (touch - departure);
  // A mid-air choice cannot change the impulse already delivered by the bed.
  const height = bed ? bounceHeight(clip) : arcHeight(clip.chooseInAir ? 'layout' : shape, clip.power, vault);
  // Rotate about the centre of mass. Folding shortens the moment arm,
  // speeding up the somersault between the set and the opening.
  const rollTime = bound((u - 0.062) / 0.938);
  const rotation = jump
    ? 0
    : 360 * (double ? 2 : 1) * mix(rollTime, smooth(rollTime, 0, 0.936), tuck ? 0.74 : pike ? 0.6 : 0.42);
  const form = smooth(u, 0.062, 0.285) * (1 - smooth(u, 0.676, 0.916));
  const twist = twistOf(clip) * smooth(u, 0.145, 0.864);
  const facing = startYaw % 360 === 180 ? -1 : 1;
  const direction = bed ? facing * (clip.back ? -1 : 1) : 1;
  const spin = direction * rotation + facing * (jump ? 0 : tuck ? 39 : pike ? 43 : -4) * form;
  const yaw = startYaw + twist;
  const close = smooth(u, 0.062, 0.32) * (1 - smooth(u, 0.69, 0.97));
  const wrap = clip.twist ? smooth(u, 0.145, 0.32) * (1 - smooth(u, 0.69, 0.97)) : 0;
  const arm =
    mix(178, 151, smooth(u, 0.66, 0.99)) -
    (tuck ? 118 : pike ? 104 : jump ? 4 : 167) * close +
    (jump ? -156 : 7) * wrap;
  const star = shape === 'star' ? form : 0;
  const straddle = shape === 'straddle' ? form : 0;
  const hip = mix(1, contactHip, smooth(u, 0.7, 1)) + (tuck ? 122 : pike ? 115 : jump ? 0 : -4) * form;
  const knee = mix(1, 6, smooth(u, 0.7, 1)) + (tuck ? 131 : 0) * form;
  const p = shapeBody({
    spin,
    yaw,
    hip,
    knee,
    arm,
    elbow: close * 5,
    wrap: !tuck && !pike ? wrap : 0,
    look: (tuck ? -17 : pike ? -12 : 0) * form + mix(1, 2, u),
    point: mix(46, 38, u) + form * 19,
    flare: mix(6, 16, u) + close * 4 - wrap * 16 + star * 43,
    fold: tuck || pike ? form : 0,
    split: star * 46 + straddle * 51,
  });
  const a = takeOff(clip, 1),
    b = catchFeet(endYaw, 0);
  const c0 = centreOfMass(a).add(a.root),
    c1 = centreOfMass(b).add(b.root).add(V(d, endY));
  const position = c0.lerp(c1, u);
  position.y += 4 * u * (1 - u) * height;
  p.root.copy(position.sub(centreOfMass(p)));
  p.root.y = Math.max(p.root.y, -floorY(p) + (vault ? mix(TRAMP_HEIGHT, endY, smooth(u, 0.12, 0.43)) : 0));
  return p;
}

function salute(t, clip) {
  const a = clip.landed
    ? { hip: 40, knee: 60, point: -20, arm: 102, flare: 24, arch: 12, look: 8 }
    : bounce(clip.yaw === 180);
  const f = smooth(t, 0.05, 0.58);
  return cover(
    shapeBody({
      yaw: clip.yaw || 0,
      hip: mix(a.hip, 0, f),
      knee: mix(a.knee, 0, f),
      point: mix(a.point, 0, f),
      spin: (a.spin || 0) * (1 - f),
      arch: (a.arch || 0) * (1 - f),
      look: mix(a.look, 4, f),
      arm: mix(a.arm, 179, f),
      flare: mix(a.flare, 26, f),
      turn: (clip.yaw % 360 === 180 ? -1 : 1) * smooth(t, 0.54, 1) * 18,
    })
  );
}
function invert(t, lean = 0) {
  if (t >= 1) {
    const p = shapeBody({ spin: 180 + lean * 28, arm: 180, point: 68, flare: 0, look: 25 });
    p.root.copy(handsMid(p)).multiplyScalar(-1).y += S.palm;
    for (const l of p.side) l.hand.copy(rz(90));
    return p;
  }
  const [spin, hip0, hip1, k0, k1, arm, flare, point, look] = curves(t, [
    [0, 0, 0, 0, 0, 0, 169, 10, 0, 4],
    [0.16, 19, 53, -7, 26, 6, 176, 7, 0, 12],
    [0.33, 68, 78, -44, 17, 0, 180, 3, 16, 25],
    [0.5, 124, 80, -53, 4, 0, 180, 0, 44, 27],
    [0.65, 160, 63, -29, 0, 0, 180, 0, 58, 25],
    [0.84, 177, 25, -5, 0, 0, 180, 0, 67, 25],
    [1, 180, 0, 0, 0, 0, 180, 0, 68, 25],
  ]);
  const p = shapeBody({ spin, hip: [hip0, hip1], knee: [k0, k1], arm, flare, point, look });
  const palms = handsMid(p),
    anchor = smooth(t, 0.26, 0.54);
  for (const l of p.side) l.hand.slerp(rz(90), smooth(t, 0.27, 0.46));
  const x = mix(-0.83 + 0.18 * smooth(t, 0.06, 0.36), -palms.x, anchor);
  const y = mix(-floorY(p), -palms.y + S.palm, anchor);
  return rise(p, x, y);
}

// A missed approach finishes on hands and knees. Blend the actual stride
// into the catch so early presses don't teleport the athlete to the board.
function stumble(start, t) {
  const [spin, hip, knee, point, arm, elbow, look, x] = curves(t, [
    [0, 12, 31, 41, 5, 23, 72, 10, 0],
    [0.2, 28, 54, 72, 18, 83, 22, 14, 0.21],
    [0.43, 61, 93, 113, 32, 90, 8, 24, 0.515],
    [0.57, 86, 89, 106, 15, 92, 54, 33, 0.656],
    [0.73, 82, 85, 99, 7, 85, 28, 30, 0.608],
    [1, 68, 61, 87, 0, 73, 15, 28, 0.56],
  ]);
  const p = shapeBody({
    spin,
    hip,
    knee,
    point,
    arm,
    elbow,
    look,
    flare: 12,
    wrist: spin - arm - elbow + 90,
  });
  const a = smooth(t, 0, 0.28);
  blendAnatomy(start, p, a);
  p.root.set(start.root.x + x, Math.max(-floorY(p), mix(start.root.y, -floorY(p), a)), 0);
  return p;
}

// Tip out of a handstand towards the side the star crossed. Hands stay
// planted while the two legs open and the weight transfers to the feet.
function tipOut(lean, t) {
  const side = lean > 0 ? 1 : -1;
  const [tilt, hip, knee, arm, look, split] = curves(t, [
    [0, Math.abs(lean) * 28, 0, 0, 180, 25, 0],
    [0.27, 38, 15, 9, 176, 21, 21],
    [0.55, 84, 49, 39, 141, 27, 29],
    [0.82, 147, 84, 98, 109, 14, 6],
    [1, 180, 57, 86, 104, 7, 0],
  ]);
  const yaw = side > 0 ? 180 * smooth(t, 0.05, 0.7) : 0;
  const p = shapeBody({
    spin: 180 + tilt * side,
    yaw,
    hip: [hip - split, hip + split],
    knee,
    arch: 14 * smooth(t, 0.35, 1),
    arm,
    flare: 15 * smooth(t, 0.21, 1),
    point: mix(68, -29, smooth(t, 0.42, 0.94)),
    look,
  });
  const plant = 1 - smooth(t, 0.39, 0.8);
  const mid = handsMid(p);
  for (const limb of p.side) limb.hand.slerp(rz(90), plant);
  const x = mix(0.94 * side - feetMid(p).x, -mid.x, plant);
  return rise(p, x, mix(-floorY(p), -mid.y + S.palm, plant));
}

// A soft seated landing. The heels slide forward once the hips meet the
// surface; the hands brace behind the body, independently of twist angle.
function sitDown(start, yaw, t, surface) {
  const [hip, knee, arch, arm, elbow, look] = curves(t, [
    [0, 57, 86, 14, 104, 0, 7],
    [0.23, 78, 118, 17, 137, 13, 3],
    [0.4, 115, 132, 8, 54, 17, -4],
    [0.556, 132, 99, -13, -17, 16, -9],
    [0.69, 117, 60, -21, -19, 13, -4],
    [0.84, 112, 50, -13, -19, 18, 0],
    [1, 109, 43, -9, -18, 20, 2],
  ]);
  const p = shapeBody({ yaw, hip, knee, arch, arm, elbow, look, point: hip - knee - 9, flare: 21, split: 7 });
  const a = smooth(t, 0, 0.25);
  blendAnatomy(start, p, a);
  const contact = smooth(t, 0.38, 0.574);
  const floor = Math.max(0.102, liftFeet(p));
  const feet = feetMid(start).add(start.root);
  for (const [i, l] of p.side.entries()) {
    if (!contact) continue;
    const goal = V(-0.334, S.palm - floor, sides[i] * 0.253).applyQuaternion(p.body);
    const hand = l.hand.clone();
    solveArm(l, l.wrist.clone().lerp(goal, contact), V(-1, 0, sides[i] * 0.2).applyQuaternion(p.body));
    l.hand.copy(hand).slerp(p.body.clone().multiply(rz(-90)), contact);
  }
  const slide = 0.28 * smooth(t, 0.49, 0.89);
  p.root.copy(feet.sub(feetMid(p))).add(V(slide).applyQuaternion(p.body));
  p.root.y = surface + Math.max(floor, -floorY(p));
  return p;
}
function fall(clip, t) {
  const src = clip.source;
  let start = sample(src, clip.at);
  if (src.kind === 'run') return stumble(start, t);
  let u = t;
  if (src.kind === 'hold') {
    const lean = src.lean;
    const p = tipOut(lean, Math.min(1, t / 0.49));
    p.root.x += src.x;
    if (t <= 0.49) return p;
    start = p;
    u = (t - 0.49) / 0.51;
  }
  const p = sitDown(start, clip.yaw, u, clip.y);
  if (src.kind === 'rebound') {
    // At the first impact the bed is still depressed from the last jump.
    p.compress = 0.25 + 0.75 * cos(10 * u) * Math.exp(-4.3 * u) + 0.38 * sin(PI * smooth(u, 0.42, 0.85));
    p.root.y -= BED_DIP * p.compress;
  }
  return p;
}

// The floor routine was fitted to this rig at 30 Hz. Each little-endian
// frame holds a root in mm, three quaternions, then four unit vectors and
// two quaternions per side. All directions are in world space.
const danceStride = 55;
export function danceClip(bytes) {
  const frames = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = frames.byteLength / (danceStride * 2);
  if (!Number.isInteger(count) || count < 2) throw new Error('Ogiltigt rörelsespår för fristående');
  return { kind: 'dance', frames, count, duration: (count - 1) / 30 };
}
// A centred filter avoids following every small weight shift. Its result
// depends only on the playhead, even after jumping to a different section.
export function danceCentre({ frames, count }, t) {
  const frame = t * (count - 1);
  const centre = V();
  let total = 0;
  for (let i = Math.max(0, Math.ceil(frame - 12)); i <= Math.min(count - 1, frame + 12); i++) {
    const weight = 1 + cos((i - frame) * PI / 12);
    const j = i * danceStride * 2;
    centre.x += weight * frames.getInt16(j, true);
    centre.z += weight * frames.getInt16(j + 4, true);
    total += weight;
  }
  return centre.multiplyScalar(0.001 / total);
}
function dancePose({ frames, count }, t) {
  const frame = t * (count - 1);
  const i = Math.min(count - 2, Math.floor(frame));
  const f = frame - i;
  let offset = i * danceStride;
  const word = (j) => frames.getInt16(j * 2, true);
  const next = () => {
    const j = offset++;
    return mix(word(j), word(j + danceStride), f);
  };
  const quat = (j) => new Quaternion(word(j), word(j + 1), word(j + 2), word(j + 3)).normalize();
  const rotation = () => {
    const j = offset;
    offset += 4;
    return quat(j).slerp(quat(j + danceStride), f);
  };
  // Interpolate directions instead of joint positions to keep bone lengths
  // constant through spins, holds and slow-motion playback.
  const link = (start, length) => V(next(), next(), next()).setLength(length).add(start);
  const root = V(next(), next(), next()).multiplyScalar(0.001);
  const body = rotation(), chest = rotation(), head = rotation();
  const neck = V(0, S.neck, 0).applyQuaternion(chest);
  const face = plus(neck, head, 0.012, S.head - S.neck, 0);
  const side = sides.map((sign) => {
    const hip = V(0, 0, sign * S.pelvis).applyQuaternion(body);
    const shoulder = V(0, S.chest, sign * S.shoulder).applyQuaternion(chest);
    const knee = link(hip, S.thigh), ankle = link(knee, S.shin);
    const elbow = link(shoulder, S.arm), wrist = link(elbow, S.forearm);
    return { hip, knee, ankle, shoulder, elbow, wrist, foot: rotation(), hand: rotation() };
  });
  const p = { root, body, chest, head, neck, face, side };
  root.y = Math.max(root.y, -floorY(p));
  return p;
}

export function sample(clip, u = 0) {
  let p;
  const t = bound(u);
  switch (clip.kind) {
    case 'march':
      return march(clip.lane, u);
    case 'dance':
      return dancePose(clip, t);
    case 'fall':
      return fall(clip, t);
    case 'run':
      p = run(t, clip.vault);
      break;
    case 'stand': {
      // Start a standing flick facing backwards. Both feet stay planted as
      // the arms lift and the knees bend into the first frame of the flick.
      const end = bounce(true);
      const bend = smooth(t, 0.73, 1);
      p = cover(
        shapeBody({
          yaw: end.yaw,
          spin: end.spin * bend,
          hip: end.hip * bend,
          knee: end.knee * bend,
          point: end.point * bend,
          arm: mix(9, 176, smooth(t, 0.04, 0.82)) + (end.arm - 176) * bend,
          flare: mix(17, end.flare, smooth(t)),
          look: end.look + 6 * sin(t * PI),
        })
      );
      break;
    }
    case 'roundoff':
    case 'wheel':
    case 'spring':
    case 'flick':
      p = handspring(clip.kind, t);
      break;
    case 'windup': {
      const start = sample({ kind: 'idle', yaw: 25 }, 0);
      p = catchFeet(0, 1);
      const f = smooth(t);
      blendAnatomy(start, p, f);
      p.compress = 0.1 + 0.9 * f;
      cover(p, 0, -BED_DIP * p.compress);
      break;
    }
    case 'rebound':
    case 'flip':
    case 'vault':
      p = somersault(clip, t);
      break;
    case 'salute':
      p = salute(t, clip);
      if (clip.bed) {
        p.compress = 0.1 + 0.9 * Math.exp(-5 * t) * cos(8 * t) * (1 - t);
        p.root.y -= BED_DIP * p.compress;
      }
      break;
    case 'mount':
      p = invert(t);
      break;
    case 'dismount':
      p = invert(1 - t);
      break;
    case 'hold':
      p = invert(1, clip.lean || 0);
      break;
    case 'team': {
      const beat = 0.5 - 0.5 * cos(u * 14 + clip.lane * 0.7);
      const raise = clip.lane === 1 ? smooth(0.5 + 0.5 * sin(u * 3.1), 0.3, 0.97) : 0;
      const knee = 4 + beat * 6;
      p = cover(
        shapeBody({
          yaw: clip.yaw,
          arm: 15,
          flare: 15,
          knee,
          hip: knee * 0.5,
          point: -knee * 0.5,
          look: sin(u * 5) * 3 + clip.watch,
        })
      );
      for (const [i, l] of p.side.entries()) {
        const side = sides[i];
        const clap = V(0.289, 0.35 + beat * 0.035, side * (0.033 + 0.112 * beat));
        const goal = clap.lerp(V(0.022, 0.793, side * 0.365), raise).applyQuaternion(p.body);
        solveArm(l, goal, V(0.14, -1, side * 0.64).applyQuaternion(p.body));
        l.hand
          .copy(p.body)
          .multiply(rz(166 + raise * 14))
          .multiply(rx(side * raise * 19));
      }
      break;
    }
    case 'turn':
      p = cover(
        shapeBody({ yaw: (clip.yaw || 0) * (1 - smooth(t)), arm: 179, flare: 26 - smooth(t) * 15, look: 4 })
      );
      break;
    case 'bow':
      p = cover(
        shapeBody({
          yaw: 90,
          arch: sin(t * PI) * 40,
          arm: 177,
          flare: 30 + sin(t * PI) * 57,
          look: sin(t * PI) * -15,
        })
      );
      break;
    case 'pose':
      p = cover(shapeBody(clip.pose));
      break;
    default: {
      const breath = sin(u * 2.7);
      const wave = smooth(u, 0.12, 0.58) * (1 - smooth(u, 1.14, 1.66));
      p = cover(
        shapeBody({
          yaw: clip.yaw ?? 43,
          turn: 25,
          look: 2 * breath,
          arm: [-12, 9],
          elbow: [6, 5],
          flare: [11 + breath * 2, 15 - breath * 2],
        })
      );
      const hip = p.side[0],
        hello = p.side[1];
      solveArm(
        hip,
        V(0.062, 0.102, 0.136).applyQuaternion(p.body),
        V(-0.38, -0.3, 1).applyQuaternion(p.body)
      );
      hip.hand.copy(p.body).multiply(rz(23));
      if (wave > 0) {
        const aim = V(0.103, 0.51, -0.407 - 0.035 * sin(u * 15)).applyQuaternion(p.body);
        solveArm(hello, hello.wrist.clone().lerp(aim, wave), V(-0.052, -0.76, -0.81).applyQuaternion(p.body));
        hello.hand.slerp(
          p.body
            .clone()
            .multiply(rz(180))
            .multiply(rx(-sin(u * 15) * 25)),
          wave
        );
      }
    }
  }
  if (clip.kind === 'idle' && clip.bed) {
    p.compress = 0.1;
    p.root.y -= BED_DIP * p.compress;
  }
  p.root.add(V(clip.x || 0, clip.y || 0, clip.z || 0));
  return p;
}
