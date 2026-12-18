import { Scene, OrthographicCamera, WebGLRenderer } from 'three';
import { defaultLook } from '../src/look.mjs';
import { portraitLights, poses, paintAvatar } from '../src/portrait.mjs';
import { makeAthlete } from '../src/athlete.mjs';
import { danceClip, paradeDuration, sample } from '../src/motion.mjs';
import { balanceTime } from '../src/dance.mjs';
import { flagMaker } from '../src/parade.mjs';
import font from '../assets/fonts/lilita-one.woff2';
import routine from '../assets/fristaende.bin';
import { group, material, bar, mesh, box } from '../src/mesh.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
const scene = new Scene();
const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 15);
portraitLights(scene);
const gym = [0, 1, 2].map((id) => makeAthlete(scene, id));
const kit = group(scene),
  blue = material(0x0d51ce),
  sky = material(0x46c9ff),
  red = material(0xff442a),
  steel = material(0x868ea0),
  gold = material(0xffc42c),
  white = material(0xfffaf3);
const mat = group(kit),
  tramp = group(kit);
mesh(mat, new RoundedBoxGeometry(1.69, 0.195, 1.32, 2, 0.07), blue, 0, -0.106, 0);
mesh(mat, new RoundedBoxGeometry(1.68, 0.084, 1.32, 2, 0.038), sky, 0, -0.041, 0);
for (const s of [-1, 1]) {
  bar(tramp, steel, [-0.54, -0.22, 0.42 * s], [0.54, -0.22, 0.42 * s], 0.038);
  bar(tramp, steel, [-0.44, -0.22, 0.42 * s], [0.48, 0.105, 0.42 * s], 0.033);
  bar(tramp, steel, [0.49, -0.22, 0.42 * s], [-0.49, -0.105, 0.42 * s], 0.034);
}
const pad = group(tramp);
pad.rotation.z = 0.125;
for (const s of [-1, 1]) {
  mesh(pad, new RoundedBoxGeometry(1.5, 0.175, 0.273, 2, 0.068), red, 0, 0, s * 0.533);
  mesh(pad, new RoundedBoxGeometry(0.251, 0.175, 0.805, 2, 0.065), red, s * 0.603, 0, 0);
  box(pad, gold, 0, 0.088, s * 0.51, 1.3, 0.005, 0.06);
}
box(pad, white, 0, 0, 0, 0.995, 0.116, 0.84);
const bed = group(kit);
box(bed, white, 0, 0, 0, 1.66, 0.048, 1.14);
box(bed, red, 0, 0.027, 0, 0.47, 0.012, 0.05);
box(bed, red, 0, 0.027, 0, 0.05, 0.012, 0.47);
for (const s of [-1, 1]) {
  mesh(bed, new RoundedBoxGeometry(2.16, 0.16, 0.24, 2, 0.05), blue, 0, 0, s * 0.65);
  mesh(bed, new RoundedBoxGeometry(0.25, 0.16, 1.12, 2, 0.05), sky, s * 0.945, 0, 0);
  for (const z of [-0.62, 0.62]) {
    bar(bed, steel, [s * 0.88, -0.05, z], [s * 0.59, -0.31, z], 0.037);
    bar(bed, steel, [s * 0.48, -0.05, z], [s * 0.79, -0.31, z], 0.037);
    bar(bed, steel, [s * 0.53, -0.31, z], [s * 0.84, -0.31, z], 0.038);
  }
}
function draw(name, i, width, height) {
  const hero = name === 'gymnaster',
    portrait = name === 'portratt',
    event = name === 'grenar-tm1' || name === 'fristaende';
  const id = name === 'fristaende' ? 0 : event ? [1, 2, 0, 0][i] : hero || portrait ? i : 0;
  let p,
    y = 0,
    tilt = 0.071,
    az = 0,
    span = 1.54;
  if (hero) {
    p = sample({ kind: 'pose', pose: poses[i] });
    p.ribbon = i === 0 ? 1.32 : 0;
    y = 0.255;
    tilt = 0.03;
    span = 1.509;
  } else if (portrait) {
    p = sample({ kind: 'pose', pose: { yaw: 68, turn: 13, flare: 16 } });
    y = 0.498;
    span = 0.746;
    tilt = 0.066;
  } else if (name === 'fristaende') {
    const clip = danceClip(routine);
    p = sample(clip, balanceTime / clip.duration);
    y = -0.23;
    span = 2.03;
    tilt = 0.07;
    az = -0.18;
  } else if (event) {
    if (i === 0) {
      p = sample({ kind: 'wheel' }, 0.548);
      y = -0.087;
      span = 2.29;
      tilt = 0.09;
      az = 0.28;
    }
    if (i === 1) {
      p = sample({
        kind: 'pose',
        pose: { yaw: 45, turn: 31, hip: 87, knee: 119, arm: 145, flare: 57, point: 45 },
      });
      span = 2.37;
      y = 0.028;
      tilt = 0.089;
    }
    if (i === 3) {
      p = sample({
        kind: 'pose',
        pose: { yaw: 65, turn: 25, flare: 46, arm: 166, point: 67, split: 49, hip: 9 },
      });
      p.ribbon = 1.28;
      span = 2.78;
      y = -0.26;
      az = -0.21;
      tilt = 0.212;
    }
    if (i === 2) {
      p = sample({ kind: 'hold' });
      y = -0.096;
      span = 2.36;
      az = -1.24;
      tilt = 0.098;
    }
  } else {
    const options = [
      [{ kind: 'roundoff' }, 0.449, 0.23],
      [{ kind: 'wheel' }, 0.545, 0.19],
      [{ kind: 'spring' }, 0.36, 0.41],
      [{ kind: 'flick' }, 0.371, -0.41],
      [{ kind: 'flip', back: true, shape: 'tuck' }, 0.405, -0.42],
      [{ kind: 'flip', shape: 'tuck' }, 0.311, 0.52],
      [{ kind: 'vault', shape: 'pike' }, 0.32, 0.46],
      [{ kind: 'vault', shape: 'layout' }, 0.31, 0.45],
      [{ kind: 'pose', pose: { arm: 176, flare: 18, point: 63 } }, 0, 0.77],
      [{ kind: 'salute', landed: true }, 0.86, 0.79],
      [{ kind: 'rebound', shape: 'star' }, 0.5, 1.14],
      [{ kind: 'rebound', shape: 'tuckJump' }, 0.5, 0.55],
      [{ kind: 'rebound', shape: 'pikeJump' }, 0.5, 0.33],
      [{ kind: 'rebound', shape: 'straddle' }, 0.5, 0.98],
    ];
    const [clip, t, angle] = options[i];
    p = sample(clip, t);
    az = angle;
    span = i === 4 || i === 5 ? 1.57 : 1.99;
  }
  kit.visible = event;
  mat.visible = i !== 1 && i !== 3;
  bed.visible = i === 3;
  bed.position.y = -1.05;
  tramp.visible = i === 1;
  mat.position.y = -p.root.y;
  tramp.position.y = -0.742;
  p.root.set(0, 0, 0);
  gym.forEach((g, k) => (g.root.visible = k === id));
  gym[id].set(p, 0.35);
  renderer.setSize(width * 2, height * 2);
  camera.top = span / 2;
  camera.bottom = -span / 2;
  camera.left = (-span * width) / (height * 2);
  camera.right = -camera.left;
  camera.position.set(Math.sin(az) * 5, y + tilt * 5, Math.cos(az) * 5);
  camera.lookAt(0, y, 0);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return renderer.domElement;
}
async function teamPicture(w, h) {
  document.fonts.add(await new FontFace('Lilita', font).load());
  const flag = flagMaker(scene)();
  kit.visible = false;
  for (const [i, x] of [0, -0.74, 0.74].entries()) {
    const arms = (outer, inner) => x < 0 ? [outer, inner] : [inner, outer];
    const pose = i === 0
      ? sample({ kind: 'march', lane: 0 }, paradeDuration - 0.48)
      : sample({
          kind: 'pose',
          pose: { yaw: 90 + x * 19, turn: -x * 17, arm: arms(163, 9), flare: arms(36, 21) },
        });
    pose.root.set(x, 0.765, i ? -0.32 : 0);
    gym[i].root.visible = true;
    gym[i].set(pose, 0.35);
    if (!i) flag.set(pose);
  }
  renderer.setSize(w * 2, h * 2);
  camera.top = camera.right = 1.33;
  camera.bottom = camera.left = -1.33;
  camera.position.set(0, 1.25, 5);
  camera.lookAt(0, 1.25, 0);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  flag.root.visible = false;
  return renderer.domElement;
}
window.paint = async (name) => {
  const [n, w, h] = {
    gymnaster: [3, 1200, 900],
    portratt: [3, 360, 360],
    frisyrer: [6, 200, 200],
    'grenar-tm1': [4, 416, 416],
    fristaende: [1, 416, 416],
    tavling: [1, 416, 416],
    ovningar: [14, 224, 224],
  }[name];
  const canvas = document.createElement('canvas');
  canvas.width = n * w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  c.imageSmoothingQuality = 'high';
  for (let i = 0; i < n; i++) {
    if (name === 'frisyrer') {
      const preview = document.createElement('canvas');
      const style = i === 2 || i === 4 ? 1 : 0;
      paintAvatar(preview, { ...defaultLook, style, cut: i }, 'portrait', -0.64);
      c.drawImage(preview, i * w, 0, w, h);
    } else if (name === 'tavling') c.drawImage(await teamPicture(w, h), 0, 0, w, h);
    else c.drawImage(draw(name, i, w, h), i * w, 0, w, h);
  }
  return canvas.toDataURL();
};
