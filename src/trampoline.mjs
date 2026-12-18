import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DynamicDrawUsage } from 'three';
import { group, mesh, material, bar, box, grid, batch, texture } from './mesh.mjs';
import { BED_X, BED_HEIGHT, BED_DIP, smooth } from './motion.mjs';

// The same white bed, red cross and blue edge pads as the practice
// trampolines along the wall. In this lane there is room under the fabric.
export function makeTrampoline(scene, m) {
  const root = group(scene, BED_X, BED_HEIGHT, 0);
  const frame = group(root);
  function pad(mat, x, y, z, w, h, d, radius = 0.045) {
    return mesh(frame, new RoundedBoxGeometry(w, h, d, 2, radius), mat, x, y, z);
  }
  for (const sign of [-1, 1]) {
    const z = sign * 1.38;
    bar(frame, m.steel, [-2.57, -0.086, z], [2.57, -0.086, z], 0.056);
    pad(m.cobalt, 0, 0.044, sign * 1.335, 5.46, 0.153, 0.575);
    pad(m.ocean, sign * 2.444, 0.044, 0, 0.56, 0.151, 2.095);
    box(frame, m.powder, 0, 0.122, sign * 1.131, 5.24, 0.003, 0.019);
    box(frame, m.powder, sign * 2.254, 0.122, 0, 0.019, 0.003, 2.26);
    for (let i = -2; i <= 2; i++) {
      const x = i * 1.022;
      box(frame, m.midnight, x, -0.009, sign * 1.624, 0.156, 0.047, 0.008);
      box(frame, m.ocean, x, 0.005, sign * 1.63, 0.124, 0.024, 0.006);
      box(frame, m.midnight, x + 0.51, 0.121, sign * 1.33, 0.01, 0.004, 0.49);
    }
    for (const end of [-1, 1]) {
      const x = end * 1.52;
      bar(frame, m.steel, [x - 0.42, -0.067, z], [x + 0.38, -0.91, z], 0.032);
      bar(frame, m.silver, [x + 0.67, -0.067, z], [x + 0.38, -0.91, z], 0.039);
      bar(frame, m.silver, [x + 0.38, -0.91, z], [x - 0.38, -0.91, z], 0.039);
      bar(frame, m.silver, [x - 0.38, -0.91, z], [x - 0.67, -0.067, z], 0.039);
      bar(frame, m.steel, [x - 0.38, -0.91, z], [x + 0.42, -0.067, z], 0.033);
      for (const k of [-1, 1]) pad(m.midnight, x + k * 0.302, -0.929, z, 0.22, 0.092, 0.137, 0.026);
    }
    bar(frame, m.silver, [sign * 2.61, -0.08, -1.38], [sign * 2.61, -0.08, 1.38], 0.045);
    for (let j = -23; j <= 23; j++)
      bar(frame, m.silver, [0.09 * j, -0.01, 1.012 * sign], [0.09 * j, -0.083, 1.355 * sign], 0.012, 6);
    for (let j = -10; j <= 10; j++)
      bar(frame, m.silver, [2.12 * sign, -0.01, 0.096 * j], [2.43 * sign, -0.08, 0.096 * j], 0.012, 6);
    pad(m.cobalt, 3.54 * sign, -0.09, 0, 1.53, 0.312, 3.16, 0.065);
    pad(m.ocean, 3.54 * sign, 0.078, 0, 1.53, 0.129, 3.16);
  }
  batch(frame, { colors: true });
  const map = texture(1024, 512, (c, w, h) => {
    c.fillStyle = '#fffcf4';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#e24041';
    c.lineWidth = 7;
    c.strokeRect(62, 54, w - 124, h - 108);
    c.fillStyle = '#d43541';
    c.fillRect(w / 2 - 79, h / 2 - 6, 158, 12);
    c.fillRect(w / 2 - 6, h / 2 - 79, 12, 158);
    c.fillStyle = '#22446b22';
    for (let i = 0; i < w; i += 6) c.fillRect(i, 0, 1, h);
    for (let i = 0; i < h; i += 6) c.fillRect(0, i, w, 1);
    for (let i = 0; i < w; i += 6) for (let j = 0; j < h; j += 6) c.fillRect(i, j, 2, 2);
  });
  const bed = grid(48, 28, (u, v) => [4.29 * (u - 0.5), 0, 2.066 * (v - 0.5)]);
  const cloth = mesh(root, bed, material(0xffffff, 0.92, { map }));
  cloth.receiveShadow = true;
  const pos = bed.attributes.position;
  pos.setUsage(DynamicDrawUsage);
  const weights = Array.from(
    { length: pos.count },
    (_, i) =>
      (1 - smooth(Math.abs(pos.getX(i)), 0.77, 2.145)) * (1 - smooth(Math.abs(pos.getZ(i)), 0.29, 1.033))
  );
  let sag;
  function set(active, compress = 0) {
    root.visible = active;
    if (!active || sag === compress) return;
    sag = compress;
    for (let i = 0; i < pos.count; i++) pos.setY(i, -BED_DIP * sag * weights[i]);
    pos.needsUpdate = true;
    bed.computeVertexNormals();
  }
  return { root, set };
}
