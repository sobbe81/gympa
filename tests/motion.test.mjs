import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { sample, danceClip, sizes, floorY, finalYaw, LAND_HEIGHT, TRAMP_HEIGHT, paradeDuration } from '../src/motion.mjs';
import { flagHeight, flagTop, flagWidth, flutter, paradeFrame } from '../src/parade.mjs';
import { framing } from '../src/view.mjs';
import { sections, timeText } from '../src/dance.mjs';
import { courses, readRoundScores } from '../src/rounds.mjs';
import {
  shapes,
  bounceGroups,
  vaultShapes,
  allowedTwists,
  teamFloor,
  teamVault,
  choices,
  makeClip,
  locateClip,
  validFloor,
  validVault,
  describe,
} from '../src/program.mjs';

const near = (x, y, epsilon = 0.0001) => assert.ok(Math.abs(x - y) < epsilon, `${x} differs from ${y}`);
const world = (p, joint) => joint.clone().add(p.root);
const compare = (a, b) => {
  const x = sample(a, 1),
    y = sample(b, 0);
  near(x.root.distanceTo(y.root), 0);
  for (const field of ['body', 'head', 'chest']) near(x[field].angleTo(y[field]), 0);
  for (let i = 0; i < 2; i++) {
    for (const j of ['wrist', 'elbow', 'shoulder', 'hip', 'knee', 'ankle'])
      near(world(x, x.side[i][j]).distanceTo(world(y, y.side[i][j])), 0);
    for (const j of ['foot', 'hand']) near(x.side[i][j].angleTo(y.side[i][j]), 0);
  }
};
const allAir = [];
const allBounces = bounceGroups.flatMap((group, i) =>
  group.shapes.flatMap((shape) =>
    allowedTwists(shape).map((twist) => makeClip({ kind: 'rebound', shape, twist, back: i === 2 }).clip)
  )
);
for (const kind of ['vault', 'flip']) {
  for (const shape of kind === 'vault' ? vaultShapes : shapes) {
    for (const twist of allowedTwists(shape)) {
      for (const back of kind === 'flip' ? [true, false] : [false]) allAir.push({ kind, shape, twist, back });
    }
  }
}

test('alla hopp och skruvar landar på rätt underlag, i rätt riktning', () => {
  for (const move of allAir) {
    const landing = sample(move, 1),
      jump = move.kind === 'vault';
    near(landing.root.y + floorY(landing), jump ? LAND_HEIGHT : 0);
    const heading = new Vector3(1, 0, 0).applyQuaternion(landing.body);
    near(heading.x, (move.back ? -1 : 1) * (move.twist % 2 ? -1 : 1));
    assert.equal(finalYaw(move), (Number(move.back) + move.twist) * 180);
    const half = sample(move, jump ? 0.095 + 0.749 * 0.5045 : 0.13 + 0.688 * 0.5045);
    assert.ok(half.root.y + floorY(half) > 0.72, describe(move));
    near(half.yaw, (move.back ? 180 : 0) + 90 * move.twist, 0.01);
    if (move.shape === 'jump') near(half.spin, 0);
    else if (move.shape.startsWith('double')) assert.ok(half.spin > 293);
    else assert.ok(half.spin > 116 && half.spin < 245);
  }
});
test('kroppslägena har tydlig skillnad vid höjdpunkten', () => {
  const joint = (shape) => {
    const l = sample({ kind: 'vault', shape }, 0.465).side[0];
    return { ankle: l.ankle.distanceTo(l.hip), fold: l.knee.distanceTo(l.shoulder) };
  };
  assert.ok(joint('tuck').ankle < 0.37);
  near(joint('pike').ankle, sizes.thigh + sizes.shin, 0.001);
  assert.ok(joint('pike').fold < 0.45);
  assert.ok(joint('layout').fold > 0.69);
});
test('sammanhängande serier och hopp delar exakt samma övergångsställning', () => {
  function exercise(moves) {
    let last;
    for (const m of moves) {
      const segment = makeClip(m, last);
      if (last) compare(last.clip, segment.clip);
      last = segment;
    }
  }
  exercise([{ kind: 'run' }, ...teamFloor, { kind: 'salute' }]);
  for (const { plan } of courses[0]) {
    exercise([{ kind: plan[0].kind === 'flick' ? 'stand' : 'run' }, ...plan, { kind: 'salute' }]);
  }
  for (const air of allAir) {
    if (air.kind === 'vault') exercise([{ kind: 'run', vault: true }, air, { kind: 'salute' }]);
    else if (air.back)
      exercise([
        { kind: 'run' },
        { kind: 'wheel' },
        { kind: 'flick' },
        { kind: 'flick' },
        air,
        { kind: 'salute' },
      ]);
    else exercise([{ kind: 'run' }, { kind: 'spring' }, air, { kind: 'salute' }]);
  }
  exercise([{ kind: 'run' }, { kind: 'roundoff' }, { kind: 'salute' }]);
  exercise([{ kind: 'mount' }, { kind: 'hold' }, { kind: 'dismount' }]);
});
test('leder och markkontakt genom alla rörelser, även mellan nyckelbilder', () => {
  const clips = [
    { kind: 'run', vault: true },
    ...['stand', 'run', 'mount', 'dismount', 'flick', 'roundoff', 'wheel', 'spring'].map((kind) => ({
      kind,
    })),
    ...allAir,
  ];
  for (const clip of clips) {
    let previous;
    for (let i = 0; i <= 120; i++) {
      const p = sample(clip, i / 120);
      assert.ok(p.root.y + floorY(p) > -0.00001, clip.kind + ' ' + i);
      assert.ok(p.face.y + p.root.y > 0.2);
      if (previous) assert.ok(p.root.distanceTo(previous) < 0.18, 'hopp i rörelse ' + clip.kind);
      previous = p.root;
      for (const l of p.side) {
        near(l.hip.distanceTo(l.knee), sizes.thigh);
        near(l.ankle.distanceTo(l.knee), sizes.shin);
        near(l.shoulder.distanceTo(l.elbow), sizes.arm);
        near(l.wrist.distanceTo(l.elbow), sizes.forearm);
      }
    }
  }
});
test('trampetten fjädrar, händerna stannar kvar när balansen ändras', () => {
  const low = sample({ kind: 'vault' }, 0),
    top = sample({ kind: 'vault' }, 0.095);
  near(low.root.y + floorY(low), TRAMP_HEIGHT);
  near(top.root.y + floorY(top), TRAMP_HEIGHT + 0.082);
  const a = sample({ kind: 'hold', lean: -1 }),
    b = sample({ kind: 'hold', lean: 1 });
  for (let i = 0; i < 2; i++) near(world(a, a.side[i].wrist).distanceTo(world(b, b.side[i].wrist)), 0);
  assert.ok(world(a, a.side[0].ankle).x < -0.65 && world(b, b.side[0].ankle).x > 0.65);
});
test('byggaren tillåter rätt uppföljningar och validerar sparade planer', () => {
  assert.deepEqual(validFloor(teamFloor), teamFloor);
  assert.deepEqual(validFloor([null, {}]), teamFloor);
  assert.deepEqual(validVault(3), teamVault);
  assert.equal(
    choices([]).some((c) => c.kind === 'flick'),
    false
  );
  assert.deepEqual(choices(teamFloor), []);
  assert.equal(choices([{ kind: 'wheel' }]).at(-1).back, true);
  const long = validFloor([{ kind: 'roundoff' }, ...Array(20).fill({ kind: 'flick' })]);
  assert.equal(long.length, 4);
  assert.equal(validFloor([...long, { kind: 'flip', shape: 'layout', twist: 4 }]).length, 5);
  assert.equal(validVault({ kind: 'vault', shape: 'doublePike', twist: 99 }).twist, 0);
  assert.equal(validFloor([{ kind: 'flip', back: true }])[0].back, false);
});
test('tidslinjen använder rätt gren och interpolerar inspelad balans', () => {
  const start = makeClip({ kind: 'mount' }),
    hold = makeClip({ kind: 'hold' }, start);
  hold.duration = 2;
  hold.samples = [
    [0, 0],
    [1, 0.55],
    [2, 0.1],
  ];
  const timeline = [start, hold, makeClip({ kind: 'dismount' }, hold)];
  const p = locateClip(timeline, 1.59);
  assert.equal(p.index, 1);
  near(p.clip.lean, 0.275);
  assert.equal(locateClip(timeline, 0).clip.kind, 'mount');
  assert.equal(locateClip(timeline, 100).clip.kind, 'dismount');
});

test('val i flygfasen påverkar inte avstampet eller skruvar för tidigt', () => {
  const reference = sample({ kind: 'vault', shape: 'layout', chooseInAir: true }, 0.141);
  for (const shape of vaultShapes) {
    const clip = { kind: 'vault', shape, chooseInAir: true, twist: 0 };
    const selected = sample(clip, 0.141);
    near(selected.root.distanceTo(reference.root), 0, 0.001);
    near(selected.body.angleTo(reference.body), 0, 0.001);
    const before = sample(clip, 0.201);
    for (const twist of allowedTwists(shape)) {
      const after = sample({ ...clip, twist }, 0.201);
      near(before.body.angleTo(after.body), 0);
      for (let i = 0; i < 2; i++) near(before.side[i].wrist.distanceTo(after.side[i].wrist), 0);
    }
  }
  for (const move of allBounces) {
    const clip = { ...move, chooseInAir: true };
    for (const [t, earliest] of [
      [0.135, { back: false, shape: 'jump', twist: 0 }],
      [0.16, { shape: 'jump', twist: 0 }],
      [0.219, { twist: 0 }],
    ]) {
      const current = sample(clip, t),
        previous = sample({ ...clip, ...earliest }, t);
      near(current.root.distanceTo(previous.root), 0);
      near(current.body.angleTo(previous.body), 0);
      for (let i = 0; i < 2; i++)
        for (const joint of ['ankle', 'knee', 'wrist'])
          near(current.side[i][joint].distanceTo(previous.side[i][joint]), 0);
    }
  }
});

const routine = danceClip(readFileSync(new URL('../assets/fristaende.bin', import.meta.url)));

test('fristående har stabila leder och håller sig över golvet även mellan filmrutorna', () => {
  assert.equal(routine.count, 3936);
  assert.equal(timeText(routine.duration), '2:11');
  assert.equal(sections[0][0], 0);
  for (const [i, [at]] of sections.entries()) assert.ok(at < (sections[i + 1]?.[0] ?? routine.duration));
  const last = 2 * (routine.count - 1);
  let prev;
  for (let frame = 0; frame <= last; frame++) {
    const p = sample(routine, frame / last);
    assert.ok(p.root.y + floorY(p) >= 0);
    assert.ok(Math.abs(p.root.x - 8) < 6 && Math.abs(p.root.z) < 6);
    if (prev) assert.ok(p.root.distanceTo(prev.root) < 0.06, 'Ryck vid ' + frame / 60);
    for (const q of [p.body, p.chest, p.head]) near(q.length(), 1);
    for (const l of p.side) {
      near(l.knee.distanceTo(l.hip), sizes.thigh);
      near(l.ankle.distanceTo(l.knee), sizes.shin);
      near(l.shoulder.distanceTo(l.elbow), sizes.arm);
      near(l.wrist.distanceTo(l.elbow), sizes.forearm);
      near(l.hand.length(), 1);
      near(l.foot.length(), 1);
    }
    prev = p;
  }
});

test('fristående följer balans, hjulning, grodstående, skruvhopp och avslutning i musiken', () => {
  const at = (seconds) => sample(routine, seconds / routine.duration);
  const balance = at(4.7);
  assert.ok(world(balance, balance.side[0].ankle).y > 0.9);
  near(world(balance, balance.side[1].ankle).y, sizes.sole, 0.001);
  const wheel = at(9.87);
  for (const limb of wheel.side) {
    assert.ok(world(wheel, limb.ankle).y > 1);
    assert.ok(world(wheel, limb.wrist).y < 0.055);
  }
  const frog = at(61.1), hold = at(62.2);
  for (const [i, limb] of frog.side.entries()) {
    assert.ok(world(frog, limb.ankle).y > 0.2);
    near(world(frog, limb.wrist).y, sizes.palm, 0.001);
    near(world(frog, limb.wrist).distanceTo(world(hold, hold.side[i].wrist)), 0, 0.001);
  }
  const jump = at(110.2);
  assert.ok(jump.root.y + floorY(jump) > 0.24);
  const end = at(routine.duration);
  assert.ok(world(end, end.face).y < 0.2);
  for (const limb of end.side) {
    near(world(end, limb.wrist).y, sizes.palm, 0.004);
    near(world(end, limb.knee).y, 0.054, 0.004);
  }
  assert.deepEqual(at(4.7), balance);
});

function placeCamera(camera, params, aspect, shiftX = 0) {
  const { x, y, z, azimuth, altitude, extra, shift, depth } = params;
  const forward = depth * Math.cos(altitude);
  camera.fov = (Math.atan(Math.tan((19 * Math.PI) / 180) * extra) * 360) / Math.PI;
  camera.setViewOffset(aspect, 1, aspect * shiftX, shift, aspect, 1);
  camera.position.set(
    x + Math.sin(azimuth) * forward,
    y + depth * Math.sin(altitude),
    z + Math.cos(azimuth) * forward
  );
  camera.lookAt(x, y, z);
  camera.updateMatrixWorld();
}

test('TM1 marscherar i takt med stadiga fotisättningar och viftar med flaggorna', () => {
  assert.equal(paradeDuration, 30);
  for (const lane of [0, -1, 1, -2, 2]) {
    const clip = { kind: 'march', lane };
    const first = sample(clip, 0), last = sample(clip, paradeDuration);
    assert.ok(last.root.z - first.root.z > 7);
    for (const t of [0, 10, 20]) {
      assert.ok(sample(clip, t + 10).root.z - sample(clip, t).root.z > 1.5);
    }
    near(last.side[0].ankle.y, last.side[1].ankle.y);
    const tilt = [];
    let planted;
    for (let i = 0; i <= 120 * paradeDuration; i++) {
      const p = sample(clip, i / 120);
      near(p.root.y + floorY(p), 0);
      near(p.side[1].wrist.distanceTo(p.flag.grip), 0.046);
      tilt.push(p.flag.tilt);
      for (const l of p.side) {
        near(l.hip.distanceTo(l.knee), sizes.thigh);
        near(l.knee.distanceTo(l.ankle), sizes.shin);
        near(l.shoulder.distanceTo(l.elbow), sizes.arm);
        near(l.elbow.distanceTo(l.wrist), sizes.forearm);
        const foot = world(p, l.ankle);
        if (foot.y > sizes.sole + 1e-8) continue;
        if (planted?.limb === p.side.indexOf(l)) near(foot.distanceTo(planted.at), 0, 0.0001);
        planted = { limb: p.side.indexOf(l), at: foot };
      }
    }
    assert.ok(Math.max(...tilt) - Math.min(...tilt) > 0.32);
  }
});

test('hela laget och de separata flaggorna ryms vid defilering och tävlingsstart', () => {
  const camera = new PerspectiveCamera();
  const avatar = { name: 'Kim' };
  for (const aspect of [390 / 844, 768 / 1024, 1, 4 / 3, 16 / 9, 2.4]) {
    for (const [ready, reduced] of [[false, false], [false, true], [true, false], [true, true]]) {
      for (let i = 0; i <= 30 * paradeDuration; i++) {
        const state = { clip: { ready, reduced }, id: 3, avatar, time: i / 30, bottom: 0.56 };
        const frame = paradeFrame(state, aspect);
        const { members } = frame;
        assert.ok(members.length >= 3);
        assert.equal(members[0].avatar, avatar);
        assert.equal(new Set(members.map((m) => m.id)).size, members.length);
        placeCamera(camera, framing(frame, members[0].pose, aspect), aspect, frame.shiftX);
        const edges = members.map(({ pose: p }) => {
          const { grip, tilt, wave } = p.flag;
          const top = new Vector3(0, flagTop + 0.075, 0);
          const corners = [top];
          for (const u of [0, 1]) for (const v of [0, 1]) {
            corners.push(new Vector3(-u * flagWidth, flagTop - v * flagHeight + flutter(u, wave), 0));
          }
          const xs = corners.map((corner) => {
            const pt = corner.applyAxisAngle(new Vector3(0, 0, 1), tilt).add(grip).add(p.root).project(camera);
            assert.ok(pt.x > -1 && pt.x < (ready && aspect > 1 ? -0.1 : 1), 'flagga utanför bild');
            assert.ok((1 - pt.y) * 0.5 > 0.10, 'flagga bakom knapparna');
            return pt.x;
          });
          for (const l of p.side) {
            const footY = (1 - world(p, l.ankle).project(camera).y) * 0.5;
            assert.ok(footY < (ready && aspect <= 1 ? state.bottom : 0.89));
          }
          return [Math.min(...xs), Math.max(...xs)];
        }).sort((a, b) => a[0] - b[0]);
        for (let j = 1; j < edges.length; j++) assert.ok(edges[j - 1][1] < edges[j][0], 'flaggorna går ihop');
      }
    }
  }
});

test('kameran rymmer hela rörelsen mellan spelfältets kontroller', async () => {
  const { extremities } = await import('../src/motion.mjs');
  const camera = new PerspectiveCamera();
  const clips = [
    { kind: 'run', vault: true },
    ...['run', 'roundoff', 'wheel', 'flick', 'spring', 'mount', 'hold'].map((kind) => ({ kind })),
    ...allAir,
    ...allBounces,
    routine,
  ];
  for (const aspect of [390 / 844, 768 / 1024, 1280 / 720]) {
    const portrait = aspect < 1;
    const safe = portrait ? [0.286, 0.673] : [0.216, 0.749];
    for (const clip of clips) {
      const dance = clip === routine;
      const steps = dance ? 655 : 24;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          p = sample(clip, t);
        const params = framing(
          {
            clip,
            t,
            branch: dance ? 4 : clip.kind === 'rebound' ? 3 : 0,
            view: dance ? i % 5 : 0,
            width: dance ? 2.26 : undefined,
            space: portrait ? 1.22 : 1.133,
            shift: portrait ? -0.004 : 0.014,
            safe,
          },
          p,
          aspect
        );
        placeCamera(camera, params, aspect);
        const all = [p.face];
        for (const limb of p.side)
          all.push(limb.wrist, limb.ankle, limb.knee, limb.elbow, ...Object.values(extremities(limb)));
        for (const v of all) {
          const pt = v.clone().add(p.root).project(camera);
          assert.ok(Math.abs(pt.x) < 0.96 && pt.z < 1, clip.kind + ' utanför bild');
          const y = (1 - pt.y) * 0.5;
          assert.ok(y > safe[0] && y < safe[1], clip.kind + ' bakom en knapp');
        }
      }
    }
  }
});

test('fall börjar i den sista spelade ställningen och slutar på underlaget', () => {
  for (const move of [
    { kind: 'run', vault: true },
    { kind: 'stand' },
    { kind: 'hold', lean: 0.46 },
    { kind: 'hold', lean: -0.46 },
    { kind: 'roundoff' },
    { kind: 'flick' },
    { kind: 'spring' },
    ...allAir,
  ]) {
    const src = makeClip(move);
    if (move.kind === 'run' || move.kind === 'stand') {
      src.until = 0.61;
      src.duration *= src.until;
    }
    const fail = makeClip({ kind: 'fall' }, src);
    let last = sample(src.clip, src.until ?? 1);
    const floor = move.kind === 'vault' ? LAND_HEIGHT : 0;
    for (let i = 0; i <= 120; i++) {
      const current = sample(fail.clip, i / 120);
      if (!i) {
        near(last.root.distanceTo(current.root), 0);
        for (const field of ['body', 'head', 'chest']) near(last[field].angleTo(current[field]), 0);
        for (let j = 0; j < 2; j++)
          for (const k of ['wrist', 'knee', 'ankle', 'elbow']) {
            near(world(current, current.side[j][k]).distanceTo(world(last, last.side[j][k])), 0);
          }
      }
      assert.ok(current.root.distanceTo(last.root) < 0.146, JSON.stringify(move) + ' at ' + i);
      assert.ok(current.root.y + floorY(current) >= floor - 0.0001);
      assert.ok(current.root.y + current.face.y >= floor + 0.2);
      last = current;
    }
    if (move.kind !== 'run') near(last.root.y - floor, 0.102, 0.025);
    if (src.until) near(locateClip([src, fail], src.duration).t, src.until);
  }
});

test('trampolinens duk, vändningar och avstamp följer varandra i en hel serie', async () => {
  const { BED_DIP, BED_HEIGHT, BED_X, bounceDeparture, bounceTouch } = await import('../src/motion.mjs');
  const { teamBounces, validBounces } = await import('../src/program.mjs');
  const wind = makeClip({ kind: 'windup' });
  const prep = makeClip({ kind: 'rebound', shape: 'jump', prep: true }, wind);
  compare(wind.clip, prep.clip);
  assert.deepEqual(validBounces(['fel', { shape: 'foo' }]), teamBounces);
  const turned = makeClip({ kind: 'rebound', shape: 'jump', twist: 1 }, prep);
  for (const previous of [prep, turned]) {
    const sign = previous === prep ? 1 : -1;
    for (const [i, group] of bounceGroups.entries())
      for (const shape of group.shapes) {
        for (const twist of allowedTwists(shape)) {
          const part = makeClip({ kind: 'rebound', shape, back: i === 2, twist, power: 0.91 }, previous);
          compare(previous.clip, part.clip);
          compare(part.clip, makeClip({ kind: 'salute' }, part).clip);
          compare(part.clip, makeClip({ kind: 'fall' }, part).clip);
          near(part.endX, BED_X);
          near(part.endY, BED_HEIGHT);
          const mid = sample(part.clip, 0.5);
          assert.ok(mid.root.y > BED_HEIGHT + 1.8);
          if (i === 0) near(mid.spin, 0);
          else assert.ok(mid.spin * sign * (i === 1 ? 1 : -1) > 100);
          for (let k = 0; k <= 60; k++) {
            const t = k / 60,
              pose = sample(part.clip, t);
            const height = pose.root.y + floorY(pose) - (BED_HEIGHT - BED_DIP * (pose.compress ?? 0));
            if (t <= bounceDeparture || t >= bounceTouch) near(height, 0);
            else assert.ok(height > -0.00001);
            for (const l of pose.side) {
              near(l.hip.distanceTo(l.knee), sizes.thigh);
              near(l.knee.distanceTo(l.ankle), sizes.shin);
              near(l.shoulder.distanceTo(l.elbow), sizes.arm);
              near(l.wrist.distanceTo(l.elbow), sizes.forearm);
            }
          }
        }
      }
  }
});

test('gymnastens namn och utseende tolkas försiktigt från sparade spel', async () => {
  const { cleanName, readAvatar, defaultLook, appearanceKey, customColors } = await import('../src/look.mjs');
  assert.equal(cleanName(' A\u030asa  \u202e   S  '), 'Åsa S');
  assert.equal(cleanName('12345678901234567'), '1234567890123456');
  assert.equal(readAvatar({ name: '\t \u0003' }), null);
  assert.equal(readAvatar(3), null);
  assert.equal(readAvatar({ name: {} }), null);
  const old = readAvatar({
    name: 'Nils',
    style: 8,
    hair: -1,
    skin: null,
    eyes: 1.75,
    cut: '2',
    glasses: 1,
    freckles: true,
  });
  assert.deepEqual(old, { ...defaultLook, name: 'Nils', freckles: true });
  assert.deepEqual(customColors(defaultLook), customColors(old));
  assert.equal(appearanceKey(old), appearanceKey({ ...old, name: 'Nora' }));
  for (const key of ['skin', 'cut', 'hair', 'style', 'eyes', 'glasses', 'freckles']) {
    assert.notEqual(appearanceKey(old), appearanceKey({ ...old, [key]: Number(!old[key]) }));
  }
});

test('banorna blir snabbare och alla varv går att bygga med grenens riktiga rörelser', () => {
  assert.deepEqual(courses[0][0].plan, [{ kind: 'flick' }]);
  assert.deepEqual(courses[0][3].plan, teamFloor);
  assert.deepEqual(courses[2], []);
  for (const [branch, lane] of courses.entries()) {
    if (branch === 2) continue;
    assert.equal(lane.length, 8);
    assert.equal(lane[0].seconds, 4);
    assert.equal(lane.at(-1).seconds, 1.6);
    let lastSeconds = Infinity,
      lastLevel = 0;
    for (const [i, { level, plan, seconds }] of lane.entries()) {
      assert.ok(seconds < lastSeconds && level >= lastLevel && level <= 2);
      lastSeconds = seconds;
      lastLevel = level;
      if (branch === 0 && i !== 0) assert.deepEqual(validFloor(plan), plan);
      if (branch === 1) assert.deepEqual([validVault(plan[0])], plan);
      if (branch === 3) {
        assert.equal(plan.length, Math.min(i + 1, 3));
        for (const m of plan) {
          const group = bounceGroups.findIndex((g) => g.shapes.includes(m.shape));
          assert.ok(group >= 0);
          assert.ok(!m.back || group !== 0);
          assert.ok(allowedTwists(m.shape).includes(m.twist));
        }
      }
    }
  }
  assert.deepEqual(readRoundScores(null), [[], [], [], []]);
  assert.deepEqual(readRoundScores([[215, 300, 0, 292], ['270'], [297], [250.1, 260]]), [
    [215, 300],
    [],
    [],
    [],
  ]);
  assert.deepEqual(readRoundScores([[301], Array(10).fill(277)]), [[], Array(8).fill(277), [], []]);
});
