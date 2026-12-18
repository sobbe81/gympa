import { mesh, radialShade, flat } from './mesh.mjs';
import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  PlaneGeometry,
  Color,
  Fog,
  HemisphereLight,
  DirectionalLight,
  PCFSoftShadowMap,
} from 'three';
import { makeAthlete, discardAthlete } from './athlete.mjs';
import { appearanceKey } from './look.mjs';
import { makeHall } from './hall.mjs';
import { paradeFrame, flagMaker } from './parade.mjs';
import { sample, distances, smooth, extremities, danceCentre, BED_HEIGHT } from './motion.mjs';

export const cameras = ['Följ', 'Från sidan', 'Snett framifrån', 'Uppifrån', 'Andra sidan'];
export const danceCameras = ['Följ', 'Som i filmen', 'Från sidan', 'Uppifrån', 'Andra hållet'];
const mix = (a, b, u) => a + (b - a) * u;
function danceLens(clip, t, view) {
  const { x, z } = danceCentre(clip, t);
  const time = t * clip.duration;
  const during = (a, b, c, d) => smooth(time, a, b) * (1 - smooth(time, c, d));
  const low = during(50.2, 52, 81.9, 83.8) + smooth(time, 120.8, 122.6);
  const floor = during(65, 66.8, 74.3, 76.4) + smooth(time, 127.9, 129.6);
  const wheel = during(7.5, 9.2, 10.6, 12.6);
  const jump = during(17, 18.9, 19.7, 21.3) + during(25.4, 27.1, 28, 29.8)
    + during(108.5, 109.9, 110.6, 112.2);
  const sweep = during(66.3, 68.5, 70.1, 71.8);
  const turn = during(80, 81.8, 82.4, 84.2) + during(125.9, 127.6, 128.4, 129.7);
  const y = 0.83 - 0.39 * low - 0.1 * floor + 0.14 * jump + 0.32 * sweep - 0.1 * turn;
  // Open the view along the cartwheel and the hand balance. The fixed
  // views keep the same compass direction for the entire routine.
  const follow = 0.08 - 1.06 * during(5.6, 9.2, 10.6, 15.2)
    + 1.08 * during(54.9, 60.2, 63.6, 67.7) + 0.86 * during(118.8, 122, 124.3, 127.6);
  const azimuth = [follow, 0, Math.PI / 2, 0, Math.PI][view];
  const altitude = view === 3 ? 1.22 : 0.16 + 0.18 * low + 0.12 * floor;
  // Give the arms room before they rise. Otherwise the safety clamp would
  // move the camera each time the fingertips approach the controls.
  const height = 1.94 - 0.44 * low - 0.14 * floor + 0.15 * wheel + 0.29 * jump
    + 0.53 * sweep + 0.22 * turn + (view === 2 || view === 3 ? 0.18 : 0);
  const span = height * 1.5;
  return { x, y, z, span, height, azimuth, altitude };
}
export function lens(clip, t, branch, p, view = 0) {
  if (clip.kind === 'dance') return danceLens(clip, t, view);
  const x0 = clip.x || 0,
    y0 = clip.y || 0;
  let x = x0,
    y = y0 + 0.94,
    span = 3.25,
    look = 0,
    azimuth = 0.28,
    altitude = 0.1;
  const back = clip.back || clip.kind === 'flick' || clip.yaw % 360 === 180;
  if (back) azimuth = -0.28;
  switch (clip.kind) {
    case 'stand':
      look = 0.47 * smooth(t);
      break;
    case 'run': {
      x = p.root.x;
      look = 0.47;
      if (clip.vault) {
        const k = smooth(t, 0.54, 1);
        y += 0.48 * k;
        span += 0.38 * k;
        look += 0.32 * k;
      }
      break;
    }
    case 'vault':
    case 'flip': {
      const v = clip.kind === 'vault';
      const progress = smooth(t, 0.011, 0.938) * 0.43 + 0.57 * Math.min(1, t / 0.877);
      x += (clip.distance ?? (v ? 3.82 : distances.flip)) * progress;
      const arc = Math.sin(Math.PI * smooth(t, 0.001, 0.962));
      const height = v
        ? clip.chooseInAir
          ? 1.55
          : clip.shape?.startsWith('double')
            ? 1.83
            : clip.shape === 'jump'
              ? 1.04
              : 1.55
        : 0.78;
      y += arc * height * (0.84 + 0.16 * (clip.power ?? 1)) + (v ? mix(0.48, 0.29, progress) : 0);
      if (clip.twist % 2 === 1) azimuth *= 1 - 2 * smooth(t, 0.31, 0.95);
      span += arc * (v ? 1.32 : 0.51) + (v ? 0.38 * (1 - progress) : 0);
      look = (v ? 0.79 : 0.47) * (1 - progress);
      break;
    }
    case 'roundoff':
    case 'wheel':
    case 'spring':
    case 'flick':
      x += distances[clip.kind] * t;
      look = 0.47;
      if (clip.kind === 'roundoff' || clip.kind === 'wheel')
        azimuth = mix(0.28, -0.28, smooth(t, 0.09, 0.96));
      break;
    case 'mount':
    case 'hold':
    case 'dismount':
      x -= clip.kind === 'mount' ? 0.54 * (1 - smooth(t)) : clip.kind === 'dismount' ? 0.54 * smooth(t) : 0;
      y = 0.963;
      span = 3.21;
      azimuth = -0.38;
      break;
    case 'salute':
      look = clip.landed ? 0 : 0.47 * (1 - smooth(t, 0, 0.39));
      azimuth *= 1 + smooth(t) * 0.55;
      break;
    case 'fall': {
      const last = lens(clip.source, clip.at, branch, sample(clip.source, clip.at));
      const settle = smooth(t, 0, 0.74);
      x = mix(last.x, p.root.x, settle);
      y = mix(last.y, y0 + 0.61, settle);
      span = mix(last.span, 2.64, settle);
      azimuth = mix(last.azimuth, azimuth * 1.65, settle);
      altitude = mix(last.altitude, 0.18, settle);
      break;
    }
    case 'idle':
      azimuth = 0.49;
      y = 0.88;
      look = 0.37;
      span = 2.86;
      break;
  }
  if (branch === 3) {
    const arc =
      clip.kind === 'rebound' ? Math.sin(Math.PI * smooth(t, 0.012, 0.992)) * (clip.prep ? 0.51 : 1) : 0;
    look = 0;
    y = BED_HEIGHT + 0.74 + 1.68 * arc;
    altitude = 0.343 - 0.12 * arc;
    azimuth = 0.709;
    span = 3.78 + 1.15 * arc;
  }
  if (view === 1) {
    azimuth = 0;
    altitude = 0.041;
  }
  if (view === 2) {
    azimuth = 1.054;
    altitude = 0.169;
  }
  if (view === 3) {
    azimuth = 0.08;
    altitude = 1.118;
    span *= 1.225;
  }
  if (view === 4) {
    azimuth = Math.PI + 0.29;
    altitude = 0.218;
  }
  if (branch === 3) altitude = Math.max(altitude, 0.294);
  return { x: x + look, lead: look, y, span, azimuth, altitude };
}

// Constrain the subject to the gap between the cue strip and the controls.
// These corrections are deterministic so a paused replay can be scrubbed
// backwards without carrying the previous frame's camera position.
export function framing(state, p, aspect) {
  const { clip, t = 0, branch = 0, view = 0 } = state;
  const rig = state.lens ?? lens(clip, t, branch, p, view);
  const { y, z = 0, span, azimuth, altitude, lead = 0 } = rig;
  const x = rig.x - lead * 0.807 * (1 - smooth(aspect, 0.58, 1.12));
  const depth = span / (2 * Math.tan((19 * Math.PI) / 180));
  let extra = Math.max(1, (state.width ?? 3.11) / (span * aspect), state.space ?? 1);
  let shift = state.shift ?? 0;
  if (state.safe) {
    const [top, bottom] = state.safe;
    if (rig.height) extra = Math.max(extra, rig.height / (span * (bottom - top)));
    const c = Math.cos(azimuth),
      s = Math.sin(azimuth),
      c2 = Math.cos(altitude),
      s2 = Math.sin(altitude);
    let hi = -1,
      lo = 1;
    const project = (v, r) => {
      const dx = p.root.x + v.x - x,
        dy = p.root.y + v.y - y,
        dz = p.root.z + v.z - z;
      const d = s * dx + c * dz,
        distance = c2 * d + s2 * dy;
      const k = 1 / (span * (1 - distance / depth)),
        a = (s2 * d - c2 * dy) * k;
      lo = Math.min(lo, a - r * k);
      hi = Math.max(hi, a + r * k);
      const width = Math.abs(c * dx - s * dz) + r;
      extra = Math.max(extra, (width * k) / (0.468 * aspect));
    };
    project(p.face, 0.2);
    for (const limb of p.side) {
      project(limb.wrist, 0.037);
      project(limb.ankle, 0.043);
      project(limb.hip, 0.083);
      project(limb.knee, 0.056);
      project(limb.elbow, 0.038);
      const ends = extremities(limb);
      project(ends.fingers, 0.019);
      project(ends.toe, 0.026);
      project(ends.heel, 0.026);
    }
    extra = Math.max(extra, (hi - lo) / (bottom - top));
    shift = Math.min(0.5 + lo / extra - top, Math.max(shift, 0.5 + hi / extra - bottom));
  }
  return { x, y, z, span, azimuth, altitude, extra, shift, depth };
}

function lightRig(scene, cast) {
  scene.background = new Color(0xbde2ff);
  scene.fog = new Fog(0xc5deff, 6.6, 32);
  scene.add(new HemisphereLight(0xfffaf5, 0xc0d5ff, 1.59));
  const main = new DirectionalLight(0xfff0d7, 2.1);
  main.castShadow = cast;
  main.shadow.mapSize.set(1024, 1024);
  Object.assign(main.shadow.camera, { left: -2.3, right: 2.3, top: 2.3, bottom: -2.3, near: 0.3, far: 16 });
  main.shadow.bias = -0.0002;
  main.shadow.normalBias = 0.008;
  main.shadow.radius = 3;
  scene.add(main, main.target);
  const edge = new DirectionalLight(0xfff8ea, 2.02);
  edge.position.set(-4, 5, -4);
  scene.add(edge);
  const fill = new DirectionalLight(0xc8e1ff, 0.51);
  fill.position.set(-1, 1, 6);
  scene.add(fill);
  return main;
}

export function makeView(canvas, emblem, settings = {}) {
  const canvas3d = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    preserveDrawingBuffer: !!settings.keep,
  });
  if (!canvas3d) return null;
  canvas.dataset.graphics = 'webgl2';
  const software =
    !!canvas3d.getExtension('WEBGL_debug_renderer_info') &&
    /swiftshader|llvmpipe|software/i.test(
      canvas3d.getParameter(canvas3d.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    );
  const shadows = settings.shadows ?? !software;
  const renderer = new WebGLRenderer({ canvas, context: canvas3d, antialias: true });
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene(),
    camera = new PerspectiveCamera(38, 1, 0.04, 66);
  const light = lightRig(scene, shadows);
  const hall = makeHall(scene, emblem);
  const actors = [],
    partners = [],
    flags = [];
  let makeFlag;
  const spot = flat(0x001441, { transparent: true, opacity: 0.36, map: radialShade(), depthWrite: false });
  const teammates = [0, 1].map((i) => {
    const foot = mesh(scene, new PlaneGeometry(0.864, 0.537), spot, 14.61 + i * 0.916, -0.138, -3.04);
    foot.rotation.x = -Math.PI * 0.5;
    return foot;
  });
  function actor(id, avatar) {
    const key = avatar ? appearanceKey(avatar) : null;
    if (!actors[id] || actors[id].key !== key) {
      discardAthlete(actors[id]);
      actors[id] = makeAthlete(scene, id, false, avatar);
      actors[id].key = key;
      actors[id].root.traverse((obj) => {
        if (obj.isMesh) obj.castShadow = shadows;
      });
    }
    return actors[id];
  }
  let ratio = Math.min(software ? 1 : 1.75, window.devicePixelRatio || 1);
  const tier = software ? 940 : 1850;

  function draw(state) {
    const { clip, t = 0, time = 0, branch = 0, id = 0 } = state;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(ratio, tier / Math.max(w, h));
    const W = Math.round(w * scale),
      H = Math.round(h * scale);
    if (canvas.width !== W || canvas.height !== H) renderer.setSize(W, H, false);
    const aspect = w / h;
    const parade = clip.kind === 'parade' ? paradeFrame(state, aspect) : null;
    const p = parade ? parade.members[0].pose : sample(clip, t);
    actors.forEach((g) => (g.root.visible = false));
    flags.forEach((flag) => (flag.root.visible = false));
    if (parade) {
      makeFlag ??= flagMaker(scene);
      parade.members.forEach(({ id, avatar, pose }, i) => {
        const gymnast = actor(id, avatar);
        const flag = flags[i] ??= makeFlag();
        gymnast.root.visible = flag.root.visible = true;
        gymnast.set(pose, time);
        flag.set(pose);
      });
    } else {
      const gymnast = actor(id, state.avatar);
      gymnast.root.visible = true;
      gymnast.set(p, time);
    }
    const { x, y, z, azimuth, altitude, extra, shift, depth } = framing(parade ?? state, p, aspect);
    hall.set(branch, p, azimuth, altitude, parade?.members);
    // In the bird’s-eye replay the lens can rise above the ceiling.
    // Clip the roof, lights and girders while retaining the whole jump.
    camera.near = altitude > 0.88 ? Math.max(0.04, depth - 3) : 0.04;
    const forward = depth * Math.cos(altitude);
    // Expand vertical FOV on narrow touchscreens without moving the lens
    // through the equipment along the opposite wall.
    camera.fov = (Math.atan(Math.tan((19 * Math.PI) / 180) * extra) * 360) / Math.PI;
    camera.aspect = aspect;
    camera.setViewOffset(W, H, Math.round(W * (parade?.shiftX ?? 0)), Math.round(H * shift), W, H);
    camera.updateProjectionMatrix();
    camera.position.set(
      x + Math.sin(azimuth) * forward,
      y + depth * Math.sin(altitude),
      z + Math.cos(azimuth) * forward
    );
    camera.lookAt(x, y, z);
    const lightZ = parade ? p.root.z : z;
    light.target.position.set(x, 0.67, lightZ);
    light.position.set(x + 3.1, 7.56, lightZ + 3.8);
    // Cover the outer lanes as the whole team crosses the floor.
    const shadowCamera = light.shadow.camera;
    const zoom = parade ? 0.6 : 1;
    if (shadowCamera.zoom !== zoom) {
      shadowCamera.zoom = zoom;
      shadowCamera.updateProjectionMatrix();
    }
    // The other two members of TM 1 cheer at the end of the runway.
    partners.forEach((g) => (g.root.visible = false));
    for (let i = 0; i < 2; i++) {
      const mark = teammates[i];
      mark.visible = branch !== 2 && branch !== 4 && Math.cos(azimuth) > 0.03 && x > 5.8 && x < 23;
      if (!mark.visible) continue;
      const key = (id + i + 1) % 3;
      const friend = partners[key] ?? (partners[key] = makeAthlete(scene, key, true));
      friend.root.scale.setScalar(i ? 0.95 : 0.93);
      const dx = mark.position.x - p.root.x;
      const yaw = (Math.atan2(3.04, -dx) * 180) / Math.PI;
      const pose = sample(
        { kind: 'team', lane: i, yaw, watch: Math.max(-2, Math.min(16, (p.root.y - 1) * 6)) },
        time
      );
      pose.root.multiplyScalar(friend.root.scale.x).add(mark.position);
      friend.root.visible = true;
      friend.set(pose, time);
    }
    renderer.render(scene, camera);
  }
  return { draw, renderer, scene, camera, software };
}
