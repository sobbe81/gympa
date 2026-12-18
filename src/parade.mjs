import { DoubleSide, DynamicDrawUsage } from 'three';
import { ball, bar, batch, grid, group, material, mesh, texture } from './mesh.mjs';
import { defaultLook } from './look.mjs';
import { paradeDuration, paradeEndZ, saluteTime, sample, smooth } from './motion.mjs';

// Keep the chosen gymnast in front. Two extra clubmates fill the outer
// lanes on wide screens without making the flags tiny on a phone.
const clubmates = {
  4: { ...defaultLook, hair: 4, cut: 3, eyes: 2, skin: 0 },
  5: { ...defaultLook, hair: 0, cut: 5, eyes: 0, skin: 2 },
};
export function paradeFrame(state, aspect) {
  const { ready, reduced } = state.clip;
  // Reduced motion keeps a fixed camera and holds the last pose at the
  // start panel. The team still marches for the whole recording.
  const time = ready ? paradeDuration + (reduced ? 0 : state.time * 0.47) : state.time;
  const count = ready || aspect < 0.9 ? 3 : 5;
  const ids = [state.id, ...[0, 1, 2, 4, 5].filter((id) => id !== state.id)];
  const members = [0, -1, 1, -2, 2].slice(0, count).map((lane, i) => ({
    id: ids[i],
    avatar: i ? clubmates[ids[i]] : state.avatar,
    pose: sample({ kind: 'march', lane }, time),
  }));
  const approach = reduced ? 0 : 1 - smooth(time, 0, saluteTime);
  const portrait = aspect <= 1;
  const lens = {
    x: 8 + 0.29 * approach, y: 1.22, z: reduced ? paradeEndZ : members[0].pose.root.z + 1.18 * approach,
    span: 3.74, azimuth: 0.2 * approach, altitude: 0.09 + 0.11 * approach,
  };
  const frame = { lens, members, width: count === 5 ? 6.2 : 3.93, shift: 0, shiftX: 0 };
  if (ready && portrait) {
    const bottom = (state.bottom ?? 0.55) - 0.024;
    frame.space = 2.7 / (lens.span * Math.max(0.25, bottom - 0.12));
    frame.shift = (1 - 0.12 - bottom) / 2;
  } else if (ready) {
    frame.width = 8.6;
    frame.shiftX = 0.277;
    frame.shift = -0.035;
  }
  return frame;
}

// The hoist is on the right, with the lettering facing the stands. Share
// the same artwork and travelling wave in WebGL, Canvas and the menu art.
export const flagWidth = 0.78, flagHeight = 0.46, flagTop = 1.08;
export function paintFlag(c, w, h) {
  const blue = c.createLinearGradient(0, 0, w * 0.45, h);
  blue.addColorStop(0, '#079bff');
  blue.addColorStop(0.54, '#075ce2');
  blue.addColorStop(1, '#06288f');
  c.fillStyle = blue;
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffdb42';
  c.fillRect(0, 0, w, h * 0.052);
  c.fillRect(0, h * 0.948, w, h * 0.052);
  c.fillStyle = '#fff';
  c.fillRect(0, h * 0.067, w, h * 0.018);
  c.fillRect(0, h * 0.915, w, h * 0.018);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 0.79 * h + 'px Lilita, sans-serif';
  c.fillStyle = '#042573';
  c.fillText('TM1', 0.5 * w, 0.596 * h, 0.77 * w);
  c.fillStyle = 'white';
  c.fillText('TM1', 0.5 * w, 0.556 * h, 0.77 * w);
  for (const x of [0.087, 0.913]) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      const r = (i % 2 ? 0.047 : 0.093) * h;
      c.lineTo(x * w + r * Math.sin(a), h / 2 - r * Math.cos(a));
    }
    c.fillStyle = '#ffe34d';
    c.fill();
  }
}
export function flutter(u, wave) {
  return u * (0.036 * Math.sin(8 * u - wave * 1.48) - 0.029);
}
export function flagMaker(parent) {
  const gold = material(0xffbf22, 0.35);
  const white = material(0xfff9e4, 0.44);
  const fabric = material(0xffffff, 0.81, { map: texture(512, 304, paintFlag), side: DoubleSide });
  return () => {
    const root = group(parent);
    const pole = group(root);
    bar(pole, white, [0, -0.15, 0], [0, flagTop + 0.018, 0], 0.015);
    ball(pole, gold, 0, flagTop + 0.04, 0, 0.037);
    ball(pole, gold, 0, -0.15, 0, 0.023);
    batch(pole, { colors: true });
    const cols = 20, rows = 5;
    const cloth = grid(cols, rows, () => [0, 0, 0], true);
    const { position, normal } = cloth.attributes;
    position.setUsage(DynamicDrawUsage);
    normal.setUsage(DynamicDrawUsage);
    mesh(root, cloth, fabric).frustumCulled = false;
    return {
      root,
      set(pose) {
        const { grip, tilt, wave } = pose.flag;
        root.position.copy(pose.root).add(grip);
        root.rotation.z = tilt;
        for (let i = 0; i <= cols; i++) {
          const u = 1 - i / cols;
          const dy = flutter(u, wave);
          for (let j = 0; j <= rows; j++) {
            const v = j / rows;
            const z = (0.12 + 0.88 * u) * 0.053 * Math.sin(10 * u - wave * 1.48 + v);
            position.setXYZ(j * (cols + 1) + i, -flagWidth * u, flagTop - flagHeight * (1 - v) + dy, z);
          }
        }
        position.needsUpdate = true;
        cloth.computeVertexNormals();
      },
    };
  };
}
