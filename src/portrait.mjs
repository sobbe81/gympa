import { Scene, OrthographicCamera, WebGLRenderer, HemisphereLight, DirectionalLight } from 'three';
import { makeAthlete, discardAthlete } from './athlete.mjs';
import { sample } from './motion.mjs';
import { canvasView } from './canvas.mjs';
import { appearanceKey } from './look.mjs';

export function portraitLights(scene) {
  scene.add(new HemisphereLight(0xfffaff, 0xdbe4ff, 1.92));
  function key(x, y, z, color, n) {
    const light = new DirectionalLight(color, n);
    light.position.set(x, y, z);
    scene.add(light);
  }
  key(3, 4, 5, 0xffefcf, 2.1);
  key(-4, 1, -4, 0xffeacf, 3.8);
  key(-1, 3, 5, 0xfffaff, 0.59);
  key(5, 2, -5, 0xa4e3ff, 2.7);
}
export const poses = [
  {
    yaw: 63,
    roll: 12,
    look: 10,
    turn: 25,
    hip: [29, 39],
    split: [76, 85],
    knee: 0,
    point: 71,
    arm: [45, 157],
    flare: [80, 30],
    wrist: [9, 7],
  },
  {
    yaw: 52,
    roll: 6,
    look: 12,
    turn: 27,
    hip: [29, 39],
    split: [75, 77],
    point: 71,
    arm: [160, 161],
    flare: [54, 29],
  },
  {
    yaw: 55,
    roll: 1,
    look: 3,
    turn: 21,
    hip: [34, 28],
    split: [68, 79],
    point: 71,
    arm: [25, 161],
    flare: [68, 42],
  },
];
// One reusable studio for editor, menu and roster. Draw once per change,
// even if several controls are visible, and share the geometry between poses.
let studio;
function makeStudio() {
  const source = document.createElement('canvas');
  const context = source.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas: source, context, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 15);
  portraitLights(scene);
  let actor, key;
  return function draw(canvas, avatar, p, span, y, angle, tilt) {
    const next = appearanceKey(avatar);
    if (next !== key) {
      discardAthlete(actor);
      actor = makeAthlete(scene, 3, false, avatar);
      key = next;
    }
    const w = canvas.width,
      h = canvas.height;
    if (source.width !== w || source.height !== h) renderer.setSize(w, h, false);
    actor.set(p, 0.35);
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.left = (-span * w) / (2 * h);
    camera.right = -camera.left;
    camera.position.set(Math.sin(angle) * 5, y + tilt * 5, Math.cos(angle) * 5);
    camera.lookAt(0, y, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, w, h);
    g.drawImage(source, 0, 0);
  };
}
export function paintAvatar(canvas, avatar, mode, angle = 0) {
  const jump = mode === 'hero',
    full = mode === 'body',
    portrait = mode === 'portrait';
  const w = jump ? 1080 : portrait ? 320 : 600,
    h = jump ? 810 : w;
  const heading = avatar.style === 1 ? 2 : 0;
  const clip = jump
    ? { kind: 'pose', pose: poses[heading] }
    : full
      ? { kind: 'idle', yaw: 50 }
      : { kind: 'pose', pose: { yaw: 65, turn: 17, arm: 7, flare: 14 } };
  const pose = sample(clip, 0);
  pose.root.set(0, 0, 0);
  if (jump && avatar.cut === 0) pose.ribbon = 1.32;
  const span = jump ? 1.509 : full ? 1.992 : portrait ? 0.879 : 1.04;
  const y = jump ? 0.255 : full ? 0.104 : portrait ? 0.581 : 0.512;
  const tilt = jump ? 0.03 : 0.036;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  if (studio === undefined) studio = makeStudio();
  if (studio) studio(canvas, avatar, pose, span, y, angle, tilt);
  else
    canvasView(canvas, null, true).draw({
      pose,
      clip,
      avatar,
      id: 3,
      lens: { x: 0, y, span, azimuth: angle, altitude: tilt },
      width: 0,
    });
}
