import { PlaneGeometry, RepeatWrapping } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { group, material, flat, mesh, batch, texture, bar, box, grid, radialShade } from './mesh.mjs';
import { TRAMP_X, TRAMP_HEIGHT, LAND_HEIGHT, BED_HEIGHT, BED_DIP } from './motion.mjs';
import { makeTrampoline } from './trampoline.mjs';

const PI = Math.PI;
const canvasPlane = new PlaneGeometry(1, 1);
function plane(p, m, x, y, z, w, h, angle = 0) {
  const b = mesh(p, canvasPlane, m, x, y, z);
  b.scale.set(w, h, 1);
  b.rotation.x = angle;
  return b;
}
const floorPlane = (p, m, x, y, z, w, d) => plane(p, m, x, y, z, w, d, -PI / 2);
function cushion(p, m, x, y, z, w, h, d, r = 0.055) {
  return mesh(p, new RoundedBoxGeometry(w, h, d, 1, Math.min(r, h * 0.47, w * 0.47, d * 0.47)), m, x, y, z);
}
function palette() {
  const m = {};
  for (const [name, col] of Object.entries({
    cobalt: 0x0b54bc,
    ocean: 0x1e82d6,
    midnight: 0x0a285d,
    powder: 0x9cc9fb,
    white: 0xf7fbff,
    red: 0xe7463b,
    lemon: 0xffbc2c,
    teal: 0x10bfc3,
    coral: 0xff7954,
    light: 0xdfebf5,
    steel: 0x637b99,
    silver: 0xb1c3d2,
    grey: 0x3f5069,
    oak: 0xc08352,
    wood: 0xf3b068,
    birch: 0xefc399,
    rope: 0xe6d6ad,
    black: 0x1b2537,
  }))
    m[name] = material(col);
  return m;
}
function makeBoards() {
  const map = texture(1024, 1024, (c, w, h) => {
    const colors = ['#d69762', '#da9a62', '#e6ac72', '#e8af77', '#efb67e', '#e8a96e', '#e6af7b'];
    c.fillStyle = '#885c3c';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) {
      const y = i * 16;
      c.fillStyle = colors[(i * 1747 + i * i * 39) % colors.length];
      c.fillRect(0, y, w, 14);
      c.fillStyle = '#ffcb95';
      c.fillRect(0, y, w, 1.8);
      c.fillStyle = '#ba825c';
      c.fillRect(0, y + 13, w, 1.6);
      c.fillStyle = '#996746';
      c.fillRect(257 + ((i * 543) % 719), y, 1.5, 14);
      c.fillStyle = '#fff4c914';
      for (let j = 0; j < 4; j++)
        c.fillRect((i * 735 + j * j * 235) % 1024, y + 2 + j * 3, 84 + ((i * 65 + j * 36) % 380), 0.8);
    }
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#2b2d4d70');
    shade.addColorStop(0.15, '#2b2d4d08');
    shade.addColorStop(0.52, '#fff5bf1a');
    shade.addColorStop(0.82, '#f8aa7304');
    shade.addColorStop(1, '#663f3c6b');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    for (let x = 127; x < w; x += 256) {
      const light = c.createRadialGradient(x, 70, 8, x, 120, 164);
      light.addColorStop(0, '#fff8dabb');
      light.addColorStop(1, '#fff8da00');
      c.fillStyle = light;
      c.fillRect(x - 171, 0, 342, 350);
    }
  });
  map.wrapS = RepeatWrapping;
  map.repeat.x = 3;
  return material(0xfff9ea, 0.94, { map });
}
function brandMap(logo, vertical) {
  return texture(vertical ? 512 : 1536, vertical ? 768 : 404, (c, w, h) => {
    const gradient = c.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#005bc4');
    gradient.addColorStop(0.58, '#064399');
    gradient.addColorStop(1, '#022767');
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1b8bf65c';
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(w * 0.37, h * 0.6);
    c.lineTo(w, h * 0.18);
    c.lineTo(w, h * 0.28);
    c.lineTo(w * 0.58, h * 0.8);
    c.fill();
    c.strokeStyle = '#ffffffca';
    c.lineWidth = 5;
    c.strokeRect(16, 16, w - 32, h - 32);
    c.fillStyle = 'white';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (vertical) {
      if (logo) c.drawImage(logo, 93, 76, 326, 352);
      c.font = '142px Lilita, sans-serif';
      c.fillText('TM 1', w / 2, 562);
      c.fillStyle = '#9ddfff';
      c.font = 'bold 34px Nunito, sans-serif';
      c.fillText('VENDELSÖ GF', w / 2, 674);
    } else {
      if (logo) c.drawImage(logo, 70, 42, 296, 319);
      c.font = '146px Lilita, sans-serif';
      c.fillText('VENDELSÖ GF', 922, 163, 1042);
      c.font = 'bold 56px Nunito, sans-serif';
      c.fillStyle = '#c3e6ff';
      c.fillText('V I K I N G A H A L L E N', 922, 299, 940);
    }
  });
}
function hallShell(parent, m, logo) {
  const g = group(parent);
  const ceiling = material(0xdce9f0),
    boards = makeBoards();
  const lamp = flat(0xfffcf4);
  const glass = flat(0xffffff, {
    map: texture(256, 128, (c) => {
      const sky = c.createLinearGradient(0, 0, 0, 128);
      sky.addColorStop(0, '#85cdfb');
      sky.addColorStop(0.83, '#e4faff');
      sky.addColorStop(1, '#fffde9');
      c.fillStyle = sky;
      c.fillRect(0, 0, 256, 128);
      c.fillStyle = '#ffffff4d';
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.ellipse(86 + i * 45, 74 + i * 6, 39, 14 + i * 2, 0, 0, Math.PI * 2);
        c.fill();
      }
    }),
  });
  const banner = material(0xffffff, 0.82, { map: brandMap(logo, false) });
  const flag = material(0xffffff, 0.86, { map: brandMap(logo, true) });
  const cork = texture(1024, 512, (c, w, h) => {
    c.fillStyle = '#86b7d7';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i <= w; i += 128) {
      c.fillStyle = '#709ec0';
      c.fillRect(i, 0, 2, h);
      c.fillStyle = '#c0ddef';
      c.fillRect(i + 2, 0, 1.5, h);
    }
    c.fillStyle = '#5198c0';
    c.fillRect(1, 0, w, 1);
    c.fillStyle = '#a9d1e9';
    c.fillRect(1, 1, w, 1);
  });
  cork.wrapS = cork.wrapT = RepeatWrapping;
  cork.repeat.set(3.6, 4);
  floorPlane(g, material(0xffffff, 0.81, { map: cork }), 8, -0.157, 0, 41, 21);
  box(g, ceiling, 8, 7.63, 0, 40, 0.18, 21);
  for (const side of [1, -1]) {
    const wall = group(g, 8, 0, -10 * side);
    if (side === -1) wall.rotation.y = PI;
    plane(wall, boards, 0, 3.7, 0, 40, 7.8);
    box(wall, m.oak, 0, 0.006, 0.052, 40, 0.27, 0.12);
    box(wall, m.white, 0, 7.27, 0.12, 40, 0.19, 0.28);
    // High glass strips and the steel lintels
    for (let j = -4; j <= 4; j++) {
      const x = j * 4.4;
      box(wall, m.silver, x, 5.91, 0.039, 4.14, 1.24, 0.13);
      plane(wall, glass, x, 5.91, 0.133, 3.99, 1.08);
      box(wall, m.white, x, 5.31, 0.157, 4.19, 0.084, 0.144);
      for (let k = -1; k <= 1; k++) box(wall, m.white, x + k * 1.04, 5.91, 0.153, 0.049, 1.1, 0.06);
      box(wall, m.white, x, 5.94, 0.152, 4, 0.038, 0.06);
      box(wall, m.birch, x + 2.2, 3.59, 0.01, 0.163, 7.35, 0.24);
      box(wall, m.cobalt, x + 2.2, 1.046, 0.164, 0.25, 2.4, 0.336);
    }
    for (const x of [-10.91, 2.23, 15.46]) {
      box(wall, m.midnight, x, 3.685, 0.159, 7.31, 1.985, 0.128);
      plane(wall, banner, x, 3.7, 0.229, 7.25, 1.92);
    }
    for (const x of [-17.6, -4.43, 8.8]) {
      box(wall, m.oak, x, 4.87, 0.213, 2.02, 0.08, 0.113);
      const cloth = mesh(
        wall,
        grid(
          12,
          10,
          (u, v) => [1.88 * (u - 0.5), 2.79 * (v - 0.5), 0.05 * Math.cos(14 * u) * (1 - v) + 0.007],
          true
        ),
        flag
      );
      cloth.rotation.y = 0;
      cloth.position.set(x, 3.438, 0.259);
      // A hanging pennant faces into the gym.
    }
    // Climbing bars below the wall signs.
    for (let j = 0; j < 4; j++) {
      const x = -16 + j * 9;
      for (let i = 0; i <= 3; i++) box(wall, m.oak, x + i * 0.95, 1.244, 0.2, 0.08, 2.79, 0.138);
      for (let i = 0; i < 12; i++)
        bar(wall, m.birch, [x, 0.157 + i * 0.215, 0.25], [x + 2.85, 0.157 + i * 0.215, 0.25], 0.032, 8);
    }
    for (const x of [-10, -3, 6, 16]) {
      for (let j = 0; j < 3; j++) {
        box(wall, j === 1 ? m.ocean : m.cobalt, x + j * 0.78, 0.855, 0.208, 0.754, 2.013, 0.32);
        box(wall, m.midnight, x + j * 0.78, 0.835, 0.381, 0.75, 0.054, 0.03);
      }
    }
    const end = group(g, 8 + 20 * side, 0, 0);
    end.rotation.y = (-PI / 2) * side;
    plane(end, boards, 0, 3.7, 0, 20.2, 7.8);
    for (let j = -2; j < 3; j++) box(end, m.cobalt, 3.1 * j, 0.95, 0.1, 3.08, 2.2, 0.15);
    plane(end, banner, 0, 3.94, 0.133, 10, 2.63);
  }
  for (let x = -10; x <= 27; x += 4.4) {
    box(g, m.light, x, 7.16, 0, 0.19, 0.41, 20);
    box(g, m.white, x, 6.936, 0, 0.28, 0.09, 20);
    for (const z of [-8, -4, 0, 4, 8]) {
      box(g, m.silver, x, 6.8, z, 1.72, 0.133, 0.62);
      box(g, lamp, x, 6.718, z, 1.606, 0.04, 0.504);
    }
  }
  for (const z of [-6.31, 6.31]) {
    bar(g, m.silver, [-12, 6.64, z], [28, 6.64, z], 0.308, 16);
    for (let x = -10; x < 27; x += 3.8) bar(g, m.light, [x, 6.64, z], [x + 0.053, 6.64, z], 0.323, 16);
  }
  batch(g, { colors: true });
}
function apparatus(parent, m) {
  const g = group(parent);
  const sides = [];
  // Fixed trampoline beds and foam-pit borders.
  for (const side of [-1, 1]) {
    const area = group(g, 8, 0, side * 5.61);
    sides.push({ area, side });
    if (side === 1) area.rotation.y = PI;
    for (const x of [1.32, 6.94]) {
      box(area, m.midnight, x, -0.088, 0, 5.62, 0.16, 3.72);
      box(area, m.white, x, 0.008, 0, 4.14, 0.11, 2.09);
      for (const s of [-1, 1]) {
        cushion(area, m.cobalt, x, 0.08, s * 1.396, 5.5, 0.205, 0.789);
        cushion(area, m.ocean, x + s * 2.381, 0.08, 0, 0.76, 0.201, 2.09);
      }
      box(area, m.red, x, 0.07, 0, 0.56, 0.013, 0.047);
      box(area, m.red, x, 0.07, 0, 0.047, 0.013, 0.56);
      for (const s of [-1, 1]) box(area, m.red, x, 0.07, s * 0.805, 3.76, 0.013, 0.021);
    }
    box(area, m.midnight, -5.18, -0.087, 0, 6.79, 0.134, 3.56);
    for (const s of [-1, 1]) {
      cushion(area, m.ocean, -5.18, 0.042, s * 1.693, 6.72, 0.314, 0.392);
      cushion(area, m.cobalt, -5.18 + s * 3.1, 0.042, 0, 0.47, 0.31, 3);
    }
    for (let i = 0; i < 19; i++)
      for (let j = 0; j < 9; j++) {
        const a = i * 65 + j * 97 + i * j * 21;
        const cube = box(
          area,
          [m.powder, m.white, m.ocean, m.cobalt][(a * 47) % 4],
          -7.99 + i * 0.315,
          0.011 + 0.063 * Math.sin(a),
          -1.355 + j * 0.335,
          0.289,
          0.294,
          0.284
        );
        cube.rotation.set(Math.sin(a), Math.cos(a * 4), Math.sin(a * 7));
      }
    // Vaulting boxes, pads, folded mats, and spring blocks.
    for (const x of [-11.4, 11.73]) {
      for (let j = 0; j < 4; j++) {
        cushion(area, j % 2 ? m.ocean : m.cobalt, x, 0.034 + 0.25 * j, -0.321, 2.42, 0.259, 1.63);
        for (const s of [1, -1])
          box(area, m.midnight, x + s * 0.758, 0.064 + j * 0.25, 0.5, 0.22, 0.049, 0.015);
      }
      for (let j = 0; j < 3; j++)
        cushion(
          area,
          [m.red, m.lemon, m.cobalt][j],
          x - 1.961,
          0.04 + 0.328 * j,
          -0.227,
          1.341,
          0.315,
          0.953
        );
    }
    // A balance beam and two striped stacks of practice blocks.
    const beam = group(area, -6.47, 0, 2.17);
    cushion(beam, m.birch, 0, 0.98, 0, 4.32, 0.161, 0.156, 0.036);
    for (const sign of [-1, 1]) {
      bar(beam, m.cobalt, [sign * 1.6, 0.892, 0], [sign * 1.85, -0.051, 0], 0.059);
      box(beam, m.steel, sign * 1.86, -0.082, 0, 0.13, 0.099, 0.96);
      const stack = group(area, sign * 2.56, 0, -2.61);
      for (let j = 0; j < 4; j++)
        cushion(
          stack,
          [m.cobalt, m.red, m.lemon, m.ocean][j],
          0,
          0.053 + j * 0.35,
          0,
          1.02 - j * 0.07,
          0.343,
          0.9,
          0.03
        );
      for (let j = 0; j < 3; j++) box(stack, m.white, 0, 0.12 + j * 0.35, 0.46, 0.184, 0.049, 0.015);
    }
    for (const x of [-13, 1.5, 9, 15.7]) {
      const a = group(area, x, 0, -2.682);
      for (const s of [1, -1]) {
        bar(a, m.silver, [s * 1.236, -0.14, 0], [s * 1.236, 2.65, 0], 0.039);
        bar(a, m.midnight, [s * 1.236, -0.14, 0], [s * 1.236, 1.09, 0], 0.067);
        bar(a, m.silver, [s * 1.236, 2.59, 0], [s * 1.81, -0.12, 0.891], 0.009, 6);
      }
      bar(a, m.birch, [-1.236, 2.53, 0], [1.236, 2.53, 0], 0.029);
      cushion(a, m.cobalt, 0, 0.039, 0, 3.2, 0.388, 1.84);
    }
    // Rings hung on pairs of straps.
    for (const x of [-7.53, 6.17, 12.76]) {
      for (const s of [-1, 1]) {
        const x1 = x + s * 0.271;
        bar(area, m.rope, [x1, 6.97, -1.62], [x1, 2.09, -1.62], 0.016, 6);
        box(area, m.grey, x1, 2.485, -1.62, 0.071, 0.54, 0.046);
        for (let i = 0; i < 16; i++) {
          const a = (i * PI) / 8,
            b = a + PI / 8;
          bar(
            area,
            m.wood,
            [x1 + Math.cos(a) * 0.116, 1.971 + Math.sin(a) * 0.116, -1.62],
            [x1 + Math.cos(b) * 0.116, 1.971 + Math.sin(b) * 0.116, -1.62],
            0.016,
            5
          );
        }
      }
    }
    batch(area, { colors: true });
  }
  return (azimuth, altitude, visible) => {
    g.visible = visible;
    for (const { area, side } of sides) area.visible = altitude > 0.76 || side * Math.cos(azimuth) < 0.01;
  };
}

// Soft contact shading is baked once in floor coordinates. No extra
// shadow maps are needed for the foam pit, folded mats and apparatus.
function floorShading(parent) {
  const map = texture(1536, 768, (c, w, h) => {
    const u = w / 40;
    function shadow(x, z, width, depth, blur, opacity) {
      c.save();
      c.fillStyle = 'rgba(10,30,73,' + opacity + ')';
      c.shadowColor = 'rgba(10,30,73,' + opacity + ')';
      c.shadowBlur = blur * u;
      c.fillRect(w / 2 + (x - 8 - width / 2) * u, h / 2 + (z - depth / 2) * u, width * u, depth * u);
      c.restore();
    }
    for (const sign of [-1, 1]) {
      shadow(8, sign * 9.98, 40, 0.47, 1.9, 0.61);
      shadow(8 + sign * 20, 0, 0.36, 20, 1.3, 0.51);
      shadow(8, sign * 5.61, 18.3, 3.65, 0.907, 0.56);
      shadow(8, sign * 5.61, 18.3, 3.77, 0.164, 0.41);
      shadow(8, sign * 8.15, 32, 1.35, 0.9, 0.34);
      shadow(8 - 6.47 * sign, sign * 3.47, 4.58, 0.26, 0.56, 0.27);
      for (const x of [-11.4, 11.73]) shadow(8 - sign * x, sign * 5.61, 3.97, 2.31, 0.86, 0.54);
    }
  });
  const mat = flat(0xffffff, { transparent: true, map, depthWrite: false });
  return floorPlane(parent, mat, 8, -0.151, 0, 40, 20);
}
// Long, diffuse bands of afternoon light from the upper windows.
function sunlight(parent, track = null) {
  const map = texture(1024, 512, (c, w, h) => {
    const length = track ? track.length : 40,
      depth = track ? track.width : 20,
      mid = track ? track.x : 8;
    for (let i = 0; i < h; i++) {
      const z = depth * (i / h - 0.5);
      const line = c.createLinearGradient(0, 0, w, 0);
      line.addColorStop(0, '#ffecb600');
      line.addColorStop(1, '#ffecb600');
      const stops = [];
      for (let j = -5; j < 10; j++) {
        const x = 1.6 + j * 5.88 - 0.75 * z - mid;
        for (const [delta, light] of [
          [-1.6, '00'],
          [-1.28, '18'],
          [-0.71, '29'],
          [-0.65, '10'],
          [-0.47, '0c'],
          [-0.31, '29'],
          [0.38, '20'],
          [0.46, '0d'],
          [0.59, '0a'],
          [0.73, '23'],
          [1.46, '11'],
          [1.83, '00'],
        ]) {
          const u = 0.5 + (x + delta) / length;
          if (u >= 0 && u <= 1) stops.push([u, light]);
        }
      }
      for (const [u, light] of stops) line.addColorStop(u, '#ffe9ba' + light);
      c.fillStyle = line;
      c.fillRect(0, i, w, 1);
    }
  });
  floorPlane(
    parent,
    flat(0xffffff, { transparent: true, map, depthWrite: false }),
    track?.x ?? 8,
    track?.y ?? -0.146,
    0,
    track?.length ?? 40,
    track?.width ?? 20
  );
}
function carpetMap() {
  const pattern = texture(256, 256, (c, w, h) => {
    c.fillStyle = '#eeeeef';
    c.fillRect(0, 0, w, h);
    let r = 8609;
    for (let i = 0; i < 23000; i++) {
      r = (r * 16807) % 2147483647;
      c.fillStyle = i % 2 ? '#ffffff66' : '#30364712';
      c.fillRect(r % 256, (r >> 10) % 256, 1, 1);
    }
    c.fillStyle = '#fefefe22';
    for (let y = 0; y < 256; y += 4) c.fillRect(0, y, 256, 1);
  });
  pattern.wrapS = pattern.wrapT = RepeatWrapping;
  return pattern;
}
function danceFloor(parent, m, trackMap) {
  const g = group(parent);
  const edges = group(g);
  const cover = trackMap.clone();
  cover.repeat.set(18, 18);
  box(edges, m.midnight, 8, -0.084, 0, 14, 0.145, 14);
  const blue = material(0x397cca, 0.92, { map: cover });
  floorPlane(g, blue, 8, 0, 0, 14, 14).receiveShadow = true;
  sunlight(g, { x: 8, length: 14, width: 14, y: 0.001 });
  // The straight joining seams give a reference for travelling steps.
  const seam = material(0x3673c0);
  for (let x = 2; x < 15; x += 2) floorPlane(edges, seam, x, 0.0015, 0, 0.012, 14);
  for (const sign of [-1, 1]) {
    floorPlane(edges, m.white, 8, 0.002, sign * 6, 12.05, 0.05);
    floorPlane(edges, m.white, 8 + sign * 6, 0.002, 0, 0.05, 12);
    floorPlane(edges, m.cobalt, 8, 0.002, sign * 6.85, 14, 0.3);
    floorPlane(edges, m.cobalt, 8 + sign * 6.85, 0.002, 0, 0.3, 13.4);
  }
  batch(edges, { colors: true });
  return g;
}
function tumbling(parent, m, trackMap, branch) {
  const vault = branch === 1;
  const g = group(parent),
    walls = group(g);
  const xStart = -2.41,
    xEnd = vault ? TRAMP_X - 0.704 : 22.3;
  const w = xEnd - xStart,
    x = (xStart + xEnd) / 2,
    d = vault ? 1.26 : branch === 2 ? 3.5 : 2.55;
  const cover = trackMap.clone();
  cover.repeat.set(w * 1.32, d * 1.32);
  const blue = material(vault ? 0x126ad1 : 0x266dd8, 0.91, { map: cover });
  box(walls, m.midnight, x, -0.119, 0, w, 0.079, d);
  box(walls, m.cobalt, x, -0.06, 0, w, 0.112, d);
  const mat = floorPlane(g, blue, x, 0, 0, w, d);
  mat.receiveShadow = true;
  sunlight(g, { x, length: w, width: d, y: 0.0013 });
  for (const s of [-1, 1]) {
    floorPlane(walls, m.white, x, 0.002, s * (d / 2 - 0.078), w, 0.038);
    floorPlane(walls, m.ocean, x, 0.001, s * (d / 2 - 0.027), w, 0.052);
    box(walls, m.powder, x, -0.104, s * (d / 2 + 0.001), w, 0.015, 0.004);
    for (let i = 0; i < w - 1; i += 2) {
      const offset = xStart + 0.408 + i;
      box(walls, m.midnight, offset, -0.079, s * (d / 2 + 0.006), 0.21, 0.06, 0.01);
      box(walls, m.ocean, offset, -0.061, s * (d / 2 + 0.011), 0.165, 0.026, 0.009);
    }
  }
  for (let ix = 1.6; ix < xEnd; ix += 3) {
    floorPlane(walls, m.cobalt, ix, 0.0016, 0, 0.009, d - 0.22);
    floorPlane(walls, m.ocean, ix + 0.011, 0.0016, 0, 0.007, d - 0.22);
  }
  if (branch === 0) {
    for (let i = 0; i < 5; i++) {
      const ix = 4.02 + 0.304 * i;
      for (const sign of [-1, 1]) {
        const stripe = box(walls, m.powder, ix, 0.002, sign * (d * 0.5 - 0.225), 0.065, 0.003, 0.191);
        stripe.rotation.y = -sign * 0.528;
      }
    }
  }
  if (vault) {
    for (let i = 0; i < 3; i++)
      floorPlane(walls, i === 2 ? m.lemon : m.powder, xEnd - 0.34 + i * 0.124, 0.003, 0, 0.04, d - 0.23);
    const x = TRAMP_X + 3.414,
      top = LAND_HEIGHT;
    cushion(walls, m.ocean, x, top - 0.215, 0, 5.3, 0.426, 3.98, 0.06);
    const pad = trackMap.clone();
    pad.repeat.set(5.2, 3.93);
    floorPlane(g, material(0x418ee9, 0.87, { map: pad }), x, top, 0, 5.18, 3.88).receiveShadow = true;
    sunlight(g, { x, length: 5.18, width: 3.88, y: top + 0.0007 });
    for (const s of [-1, 1]) {
      box(walls, m.cobalt, x, top - 0.18, s * 1.991, 5.18, 0.21, 0.012);
      box(walls, m.powder, x, top - 0.08, s * 1.998, 5.15, 0.016, 0.006);
      box(walls, m.white, x, top + 0.001, s * 1.493, 4.36, 0.003, 0.038);
      box(walls, m.white, x + s * 2.15, top + 0.001, 0, 0.042, 0.003, 3.01);
      for (let j = 0; j < 4; j++)
        box(walls, m.midnight, x - 1.837 + 1.23 * j, top - 0.192, s * 2.016, 0.26, 0.061, 0.036);
    }
  }
  batch(walls, { colors: true });
  return g;
}
function trampett(parent, m) {
  const g = group(parent, TRAMP_X, TRAMP_HEIGHT + 0.082, 0);
  const pad = group(g);
  pad.rotation.z = 0.217;
  const base = group(g);
  for (const s of [-1, 1]) {
    const z = s * 0.516;
    bar(base, m.silver, [-0.54, -0.54, z], [0.54, -0.54, z], 0.03);
    for (const x of [-0.495, 0.495]) {
      bar(base, m.grey, [x, -0.55, z], [x, -0.508, z], 0.055);
      bar(base, m.silver, [x, -0.516, z], [x + 0.027, x * 0.221 - 0.054, z], 0.03);
      bar(base, m.midnight, [x, -0.37, z], [x, -0.12, z], 0.034);
    }
    bar(base, m.steel, [-0.51, -0.14, z], [0.51, -0.52, z], 0.024);
    bar(base, m.steel, [-0.51, -0.52, z], [0.51, 0.005, z], 0.024);
    bar(pad, m.grey, [-0.6, -0.053, s * 0.53], [0.6, -0.053, s * 0.53], 0.038);
    bar(pad, m.grey, [s * 0.55, -0.053, -0.595], [s * 0.55, -0.053, 0.595], 0.038);
    for (let j = -4; j <= 4; j++) {
      bar(pad, m.silver, [j * 0.074, 0, s * 0.318], [j * 0.074, -0.028, s * 0.555], 0.012, 8);
      bar(pad, m.silver, [s * 0.318, 0, j * 0.074], [s * 0.555, -0.028, j * 0.074], 0.012, 8);
    }
    cushion(pad, m.red, 0, 0.03, s * 0.51, 1.26, 0.143, 0.278, 0.049);
    cushion(pad, m.red, s * 0.51, 0.03, 0, 0.278, 0.14, 0.754, 0.049);
    box(pad, m.lemon, 0, 0.103, s * 0.431, 1.124, 0.007, 0.036);
    box(pad, m.lemon, s * 0.51, 0.105, 0, 0.05, 0.007, 0.775);
    box(pad, m.white, 0, 0.025, s * 0.655, 0.358, 0.048, 0.007);
  }
  batch(base, { colors: true });
  batch(pad, { colors: true });
  const bed = group(pad);
  box(bed, m.white, 0, -0.013, 0, 0.692, 0.028, 0.692);
  box(bed, m.red, 0, 0.002, 0, 0.058, 0.004, 0.377);
  box(bed, m.red, 0, 0.002, 0, 0.377, 0.004, 0.058);
  batch(bed, { colors: true });
  return { root: g, bed };
}

function shadows(parent) {
  const map = radialShade();
  const one = () => flat(0x001048, { transparent: true, opacity: 0.26, depthWrite: false, map });
  const root = group(parent);
  const centre = floorPlane(root, one(), 0, 0, 0, 1.14, 0.638);
  const spots = Array.from({ length: 4 }, () => floorPlane(root, one(), 0, 0, 0, 0.42, 0.202));
  let bedHeight;
  function height(x, branch) {
    if (branch === 3) return bedHeight;
    if (branch !== 1 || x < TRAMP_X - 0.7) return 0;
    if (x > TRAMP_X + 0.735) return LAND_HEIGHT;
    return TRAMP_HEIGHT + 0.108;
  }
  return (pose, branch) => {
    root.visible = !!pose;
    if (!pose) return;
    const { x, y, z } = pose.root;
    bedHeight = BED_HEIGHT - BED_DIP * (pose.compress || 0);
    const h = height(x, branch),
      spread = Math.min(1.8, 0.72 + Math.max(0, y - 0.8) * 0.49);
    centre.position.set(x - 0.087, h + 0.008, z);
    centre.scale.set(1.22 * spread, 0.591 * spread, 1);
    centre.material.opacity = Math.min(0.57, 0.46 / (y + 0.32));
    for (let i = 0; i < 4; i++) {
      const part = pose.side[i % 2];
      const joint = i < 2 ? part.ankle : part.wrist;
      const x0 = x + joint.x,
        h0 = height(x0, branch);
      const gap = y + joint.y - h0;
      const a = spots[i];
      a.position.set(x0, h0 + 0.009, z + joint.z);
      a.material.opacity = Math.max(0, Math.min(0.6, 0.64 * (1 - gap / 0.32)));
      a.visible = gap < 0.32;
    }
  };
}
export function makeHall(scene, logo) {
  const m = palette();
  const parent = group(scene);
  hallShell(parent, m, logo);
  const shade = floorShading(parent);
  sunlight(parent);
  const equipment = apparatus(parent, m);
  const map = carpetMap();
  const tracks = [0, 1, 2].map((b) => tumbling(parent, m, map, b));
  const tramp = trampett(parent, m);
  const marks = [shadows(parent)];
  let largeBed, carpet;
  return {
    set(branch, pose, azimuth, altitude, team) {
      equipment(azimuth, altitude, branch !== 4);
      shade.visible = branch !== 4;
      if (branch === 4 && !carpet) carpet = danceFloor(parent, m, map);
      if (carpet) carpet.visible = branch === 4;
      if (branch === 3 && !largeBed) largeBed = makeTrampoline(parent, m);
      largeBed?.set(branch === 3, pose.compress);
      tracks.forEach((g, i) => (g.visible = i === branch));
      tramp.root.visible = branch === 1;
      tramp.bed.position.y = -0.082 * (pose.compress || 0);
      while (team && marks.length < team.length) marks.push(shadows(parent));
      marks[0](pose, branch);
      for (let i = 1; i < marks.length; i++) marks[i](team?.[i]?.pose, branch);
    },
  };
}
