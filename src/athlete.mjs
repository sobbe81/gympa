import { Color, Quaternion, DynamicDrawUsage } from 'three';
import { V, group, material, flat, ball, stroke, loft, lock, grid, mesh, batch, texture } from './mesh.mjs';
import { radians } from './motion.mjs';
import { customColors } from './look.mjs';

const palettes = [
  { skin: 0xffbd92, cheek: 0xf87769, hair: 0x552015, lights: 0x84331d, shadow: 0x38120f, eyes: 0x7d3913 },
  { skin: 0xad6140, cheek: 0xbb4436, hair: 0x241315, lights: 0x412222, shadow: 0x150d13, eyes: 0x4c200c },
  { skin: 0xffc49b, cheek: 0xf78069, hair: 0xb66018, lights: 0xe6972f, shadow: 0x763709, eyes: 0x16639c },
];
const night = 0x0b0d17;
const { sin, cos, PI } = Math;
const Y = V(0, 1, 0),
  Z = V(0, 0, 1);

function leotard() {
  // Continuous front and back panel. The white piping follows the lower
  // edge of a wide, metallic royal blue V as in the supplied team kit.
  return texture(1024, 512, (c, w, h) => {
    c.fillStyle = '#0c0d15';
    c.fillRect(0, 0, w, h);
    const line = (y, width, color) => {
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(-2, y + 7);
      c.bezierCurveTo(104, y - 29, 161, y - 117, 256, y - 119);
      c.bezierCurveTo(335, y - 117, 412, y - 52, 503, y - 1);
      c.quadraticCurveTo(512, y + 5, 521, y - 1);
      c.bezierCurveTo(612, y - 52, 689, y - 117, 768, y - 119);
      c.bezierCurveTo(863, y - 117, 920, y - 29, 1026, y + 7);
      c.stroke();
    };
    line(273, 8, '#fafbff');
    const foil = c.createLinearGradient(0, 0, w, 0);
    [
      '#054eb7',
      '#0074e8',
      '#003aaf',
      '#0874ed',
      '#004eca',
      '#0068e7',
      '#003eac',
      '#0066dc',
      '#024cb6',
    ].forEach((col, i) => foil.addColorStop(i / 8, col));
    line(240, 60, foil);
    line(211, 2, '#1479ec');
    line(268, 2, '#003498');
    c.save();
    c.translate(655, 242);
    c.rotate(Math.PI / 2);
    c.fillStyle = '#cacbd0';
    c.font = 'bold 14px sans-serif';
    c.fillText('C H O P A R', 0, 0);
    c.restore();
    // Fine collar seam
    c.fillStyle = '#191a24';
    c.fillRect(0, 0, w, 8);
  });
}

function trunk(parent, m) {
  const g = group(parent);
  loft(
    g,
    m.suit,
    [
      [-0.093, 0.008, 0.02, -0.014],
      [-0.079, 0.066, 0.096, -0.019],
      [-0.054, 0.089, 0.133, -0.019],
      [-0.017, 0.1, 0.152, -0.012],
      [0.02, 0.101, 0.148, -0.006],
      [0.065, 0.089, 0.129, -0.002],
      [0.11, 0.079, 0.114, 0.002],
      [0.163, 0.075, 0.108, 0.004],
      [0.218, 0.081, 0.115, 0.005],
      [0.26, 0.092, 0.129, 0.006],
      [0.307, 0.093, 0.141, 0.007],
      [0.355, 0.083, 0.15, 0.003],
      [0.379, 0.073, 0.152, 0],
      [0.397, 0.062, 0.139, -0.002],
      [0.408, 0.056, 0.097, -0.002],
      [0.423, 0.05, 0.058, 0],
      [0.427, 0.046, 0.048, 0],
    ],
    40
  );
  loft(
    g,
    m.skin,
    [
      [0.411, 0.049, 0.048],
      [0.426, 0.047, 0.046],
      [0.46, 0.045, 0.045],
      [0.529, 0.06, 0.053, 0.003],
    ],
    20
  );
  // Rolled collar and waistband seams
  loft(
    g,
    m.trim,
    [
      [0.414, 0.053, 0.08],
      [0.423, 0.052, 0.066],
      [0.429, 0.05, 0.051],
    ],
    32
  );
  loft(
    g,
    m.legs,
    [
      [-0.098, 0, 0, -0.015],
      [-0.098, 0.023, 0.049, -0.015],
      [-0.086, 0.072, 0.126, -0.019],
      [-0.067, 0.094, 0.149, -0.017],
      [-0.026, 0.108, 0.166, -0.009],
      [0.011, 0.105, 0.157, -0.007],
      [0.034, 0.102, 0.15, -0.006],
      [0.044, 0.099, 0.144, -0.005],
    ],
    32
  );
  return g;
}

function glasses(g, m) {
  const rim = material(0x102e5b, 0.28);
  for (const s of [-1, 1]) {
    const ring = Array.from({ length: 29 }, (_, i) => {
      const a = (i / 28) * PI * 2;
      return [0.178 - 0.017 * cos(a), -0.009 + 0.046 * sin(a), s * (0.066 + 0.055 * cos(a))];
    });
    stroke(g, rim, ring, 0.0051, 30);
    stroke(
      g,
      rim,
      [
        [0.159, 0.001, s * 0.119],
        [0.071, 0.006, s * 0.153],
        [0.008, 0.004, s * 0.163],
        [-0.022, -0.027, s * 0.16],
      ],
      0.0045,
      14
    );
    ball(g, m.blue, 0.158, -0.002, 0.121 * s, 0.008, 0.008, 0.008, 10);
  }
  stroke(
    g,
    rim,
    [
      [0.195, 0.001, -0.013],
      [0.197, 0.005, 0],
      [0.195, 0.001, 0.013],
    ],
    0.0043,
    6
  );
}
function headMesh(parent, m, palette, id, avatar) {
  const boy = avatar ? avatar.style === 1 : id === 2;
  const dark = avatar ? avatar.skin > 3 : id === 1;
  const skinTone = new Color(palette.skin),
    blush = new Color(palette.cheek);
  const c = new Color();
  const g = group(parent);
  const face = material(0xffffff, 0.72, { vertexColors: true });
  loft(
    g,
    face,
    [
      [-0.162, 0.007, 0.012, 0.058],
      [-0.156, 0.042, 0.049, 0.057],
      [-0.146, 0.069, 0.073, 0.052],
      [-0.127, 0.096, 0.097, 0.042],
      [-0.094, 0.12, 0.119, 0.03],
      [-0.062, 0.137, 0.139, 0.022],
      [-0.027, 0.147, 0.147, 0.014],
      [0.017, 0.153, 0.151, 0.006],
      [0.052, 0.152, 0.151, 0.003],
      [0.088, 0.139, 0.138, 0],
      [0.118, 0.12, 0.116, 0],
      [0.14, 0.093, 0.088, 0],
      [0.157, 0.056, 0.055, 0],
      [0.165, 0.007, 0.009, 0],
    ],
    60,
    (x, y, z) => {
      const warmth = Math.exp(-((y + 0.054) ** 2 / 0.00067 + (Math.abs(z) - 0.087) ** 2 / 0.0014));
      const shade = 1 - 0.23 * Math.exp(-((y - 0.084) ** 2 / 0.0009)) - 0.12 * Math.max(0, -y * 8);
      return c
        .copy(skinTone)
        .lerp(blush, 0.59 * warmth)
        .multiplyScalar(shade)
        .toArray();
    }
  );
  const inner = material(new Color(palette.skin).lerp(blush, 0.61));
  const brow = material(palette.shadow, 0.74),
    lashes = material(0x28141a, 0.75);
  const lip = material(dark ? 0x612723 : 0xab4039);
  const smile = material(0x54171d, 0.84);
  const white = material(0xfffaf3, 0.47);
  const eyes = [];
  for (const s of [-1, 1]) {
    ball(g, m.skin, -0.008, -0.031, s * 0.145, 0.03, 0.042, 0.022);
    ball(g, inner, 0.006, -0.03, s * 0.155, 0.018, 0.026, 0.014);
    ball(g, m.skin, 0.016, -0.039, s * 0.157, 0.009, 0.014, 0.009, 12);
    const orbit = group(parent, 0.142, -0.008, 0.062 * s);
    orbit.rotation.y = -s * 0.422;
    eyes.push(orbit);
    ball(orbit, white, 0, 0, 0, 0.017, 0.031, 0.033, 24);
    const iris = group(orbit, 0.011, -0.0005, -s * 0.002);
    ball(iris, lashes, 0.002, 0, 0, 0.008, 0.028, 0.0235, 24);
    ball(iris, m.iris, 0.005, -0.003, 0, 0.006, 0.024, 0.021, 24);
    ball(iris, m.pupil, 0.008, 0.003, 0, 0.005, 0.019, 0.016, 24);
    ball(iris, m.glint, 0.013, 0.012, 0.007, 0.003, 0.0068, 0.0068, 12);
    ball(iris, m.glint, 0.012, -0.01, -0.009, 0.002, 0.003, 0.003, 10);
    const eyelid = [
      [-0.001, 0.007, -0.032 * s],
      [0.004, 0.024, -0.018 * s],
      [0.004, 0.032, 0.002 * s],
      [0.002, 0.026, 0.024 * s],
      [-0.003, 0.009, 0.034 * s],
    ];
    stroke(orbit, lashes, eyelid, 0.0035, 16);
    if (!boy) {
      lock(
        orbit,
        lashes,
        [
          [0.002, 0.021, 0.029 * s],
          [0.002, 0.025, 0.038 * s],
          [0, 0.03, 0.042 * s],
        ],
        [0.0045, 0.0029, 0.0002],
        8,
        6
      );
      lock(
        orbit,
        lashes,
        [
          [0, 0.013, 0.033 * s],
          [0.001, 0.014, 0.039 * s],
          [0, 0.017, 0.044 * s],
        ],
        [0.0033, 0.002, 0.0001],
        8,
        6
      );
    }
    lock(
      g,
      brow,
      [
        [0.155, 0.044, s * 0.032],
        [0.146, 0.051, s * 0.055],
        [0.134, 0.05, s * 0.073],
        [0.119, 0.039, s * 0.092],
      ],
      boy ? [0.004, 0.0085, 0.0066, 0.001] : [0.003, 0.006, 0.0044, 0.0005],
      10,
      13
    );
    if (avatar ? avatar.freckles : id !== 1)
      for (const [z, y] of [
        [0.078, -0.048],
        [0.092, -0.041],
        [0.098, -0.055],
      ]) {
        const x = 0.021 + 0.138 * Math.sqrt(1 - (z / 0.14) ** 2);
        const size = avatar ? 0.00345 : 0.002;
        ball(g, m.freckle, x + 0.001, y, s * z, size, size * 1.1, size * 1.15, 8);
      }
    batch(orbit, { colors: true });
  }
  ball(g, m.skin, 0.154, -0.045, 0, 0.016, 0.012, 0.014, 18);
  // A smile that follows the curvature of the cheeks.
  const lips = (u, top) => {
    const z = (u - 0.5) * 0.084,
      a = Math.abs(z) / 0.042;
    const y = top ? -0.085 + 0.01 * a * a : -0.107 + 0.032 * a * a;
    return [0.1585 - 0.007 * a * a + 0.3 * (y + 0.075) + 0.18 * Math.min(0, y + 0.094), y, z];
  };
  mesh(
    g,
    grid(22, 4, (u, v) => {
      const a = lips(u, false),
        b = lips(u, true);
      return a.map((n, i) => n * (1 - v) + b[i] * v);
    }),
    smile
  );
  mesh(
    g,
    grid(20, 2, (u, v) => {
      const a = lips(0.08 + u * 0.84, true);
      const depth = (1 - v) * 0.0075 * (1 - (u - 0.5) ** 2 * 3.25);
      return [a[0] + 0.0012 - depth * 0.29, a[1] - depth, a[2]];
    }),
    white
  );
  stroke(
    g,
    lip,
    Array.from({ length: 11 }, (_, i) => lips(i / 10, false)),
    0.0016,
    14
  );
  if (avatar?.glasses) glasses(g, m);
  batch(g, { colors: true });
  return eyes;
}

function hairStyle(parent, m, id) {
  const base = group(parent);
  const dark = m.hair,
    light = m.streak,
    shadow = m.under;
  // Hairline around temples and nape
  mesh(
    base,
    grid(52, 19, (u, v) => {
      const a = (u - 0.5) * 2 * PI;
      const edge = 1.935 - 0.91 * cos(a) + 0.047 * cos(a * 3) - 0.057 * sin(4 * a);
      const b = (1 - v) * edge + 0.001;
      const lift = 0.0035 * cos(a * 7 + b * 1.1);
      return [
        -0.014 + (0.177 + lift) * sin(b) * cos(a),
        0.018 + 0.182 * cos(b),
        (0.164 + lift) * sin(b) * sin(a),
      ];
    }),
    dark
  );
  ball(base, dark, -0.049, 0.049, 0, 0.154, 0.151, 0.155, 28);
  for (const side of [-1, 1]) {
    const s = side;
    lock(
      base,
      dark,
      [
        [0.119, 0.112, s * 0.06],
        [0.102, 0.087, s * 0.115],
        [0.057, 0.029, s * 0.14],
        [0.04, -0.045, s * 0.139],
      ],
      [0.044, 0.039, 0.022, 0.001],
      12,
      18
    );
    for (let i = 0; i < 5; i++) {
      const v = i / 4;
      const pts = [
        [0.12 - v * 0.075, 0.108 + v * 0.061, 0.065 * s],
        [0.03 - v * 0.065, 0.051 + v * 0.107, s * (0.168 - 0.041 * v)],
        [-0.119, 0.023 + 0.124 * v, s * (0.136 - 0.03 * v)],
        [-0.19, 0.084 + 0.039 * v, s * 0.04],
      ];
      lock(base, i % 2 ? light : dark, pts, [0.004, 0.009, 0.01, 0.004], 7, 14, 0.62);
    }
  }
  if (id === 4) {
    // Layer short, tightly curled locks around the crown and hairline.
    for (let i = 0; i < 88; i++) {
      const a = 2.399963 * i,
        r = Math.sqrt((i + 0.5) / 88);
      const b = r * (1.48 - 0.32 * cos(a));
      const size = 0.034 + 0.014 * (0.5 + 0.5 * sin(7.7 * i));
      ball(
        base,
        i % 9 === 0 ? light : dark,
        -0.012 + 0.173 * sin(b) * cos(a),
        0.048 + 0.152 * cos(b),
        0.15 * sin(b) * sin(a),
        size,
        size * 0.94,
        size,
        12
      );
    }
    batch(base);
    return null;
  }
  if (id === 2) {
    for (let i = 0; i < 7; i++) {
      const z = -0.128 + i * 0.041;
      lock(
        base,
        i % 3 ? dark : light,
        [
          [0.018, 0.14, z * 0.75],
          [0.097, 0.154 + sin(i) * 0.01, z * 0.91],
          [0.148, 0.111 + sin(i * 1.3) * 0.024, z - 0.024],
          [0.137, 0.07 + sin(i * 1.3) * 0.021, z - 0.052],
        ],
        [0.038, 0.052, 0.034, 0.002],
        14,
        18
      );
    }
    lock(
      base,
      dark,
      [
        [-0.073, 0.143, 0.03],
        [0.029, 0.184, 0.017],
        [0.073, 0.212, -0.042],
        [0.054, 0.238, -0.055],
      ],
      [0.053, 0.066, 0.035, 0.001]
    );
    batch(base);
    return null;
  }
  lock(
    base,
    dark,
    [
      [0.036, 0.14, 0.088],
      [0.125, 0.149, 0.032],
      [0.153, 0.125, -0.014],
      [0.117, 0.076, -0.102],
      [0.038, 0.036, -0.151],
    ],
    [0.021, 0.055, 0.049, 0.033, 0.002],
    14,
    22
  );
  lock(
    base,
    light,
    [
      [0.04, 0.179, 0.059],
      [0.135, 0.176, 0.015],
      [0.176, 0.137, -0.023],
      [0.133, 0.09, -0.105],
      [0.045, 0.044, -0.155],
    ],
    [0.002, 0.011, 0.012, 0.009, 0.001],
    8,
    18,
    0.53
  );
  lock(
    base,
    dark,
    [
      [0.096, 0.128, 0.03],
      [0.144, 0.133, 0.079],
      [0.112, 0.074, 0.127],
      [0.07, 0.041, 0.148],
      [0.053, 0.002, 0.158],
    ],
    [0.032, 0.049, 0.036, 0.023, 0.001],
    14,
    18
  );
  lock(
    base,
    light,
    [
      [0.109, 0.141, 0.041],
      [0.157, 0.16, 0.072],
      [0.145, 0.097, 0.124],
      [0.091, 0.055, 0.153],
    ],
    [0.003, 0.008, 0.009, 0.001],
    9,
    15,
    0.55
  );
  if (id === 3) {
    const bun = group(base, -0.083, 0.188, 0);
    ball(bun, m.blue, 0, 0, 0, 0.095, 0.041, 0.096);
    ball(bun, dark, -0.012, 0.078, 0, 0.111, 0.095, 0.109);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * PI * 2;
      const offset = (v, dist, y) => [-0.011 + dist * cos(a + v), y, dist * sin(a + v)];
      lock(
        bun,
        i % 5 === 1 ? light : dark,
        [
          offset(0, 0.07, 0.007),
          offset(0.5, 0.095, 0.089),
          offset(1.05, 0.067, 0.142),
          offset(1.5, 0.018, 0.162),
        ],
        [0.013, 0.024, 0.022, 0.012],
        8,
        12
      );
    }
    batch(base);
    return null;
  }
  if (id === 5) {
    for (const s of [-1, 1]) {
      const t = group(base, -0.09, 0.091, 0.131 * s);
      ball(t, m.blue, 0, 0, 0, 0.062, 0.053, 0.051);
      for (let j = 0; j < 4; j++) {
        const a = (j * PI) / 2;
        lock(
          t,
          j === 2 ? light : dark,
          [
            [-0.008, 0.008, 0.026 * s],
            [-0.045 + 0.023 * cos(a), 0.034 + 0.034 * sin(a), 0.085 * s],
            [-0.089 + 0.035 * cos(a), -0.049, (0.117 + 0.031 * sin(a)) * s],
            [-0.101 + 0.021 * cos(a), -0.176, (0.127 + 0.018 * sin(a)) * s],
            [-0.118, -0.228 + 0.027 * sin(a), 0.184 * s],
          ],
          [0.023, 0.055, 0.044, 0.029, 0.002],
          10,
          18
        );
      }
    }
    batch(base);
    return null;
  }
  const band = group(base, -0.15, 0.16, 0);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * PI * 2;
    ball(band, m.blue, 0.044 * cos(a), 0.038 * cos(a), 0.065 * sin(a), 0.026, 0.028, 0.027, 12);
    if (i % 3 === 0) ball(band, m.trim, 0.05 * cos(a), 0.044 * cos(a), 0.07 * sin(a), 0.017, 0.016, 0.02, 10);
  }
  batch(base);
  const tail = group(parent, -0.151, 0.168, 0);
  if (id === 1) {
    // Tight curls in a high puff.
    ball(tail, dark, -0.104, 0.056, 0, 0.149, 0.14, 0.169, 24);
    for (let i = 0; i < 73; i++) {
      const z = 2 * ((i + 0.5) / 73) - 1,
        angle = i * 2.399963;
      const r = Math.sqrt(1 - z * z);
      const size = 0.032 + 0.014 * (0.5 + 0.5 * sin(i * 7.9));
      ball(
        tail,
        i % 9 === 0 ? light : dark,
        -0.108 + 0.125 * cos(angle) * r,
        0.062 + 0.123 * sin(angle) * r,
        0.148 * z,
        size,
        size,
        size,
        10
      );
    }
  } else {
    const path = [
      [0, 0, 0],
      [-0.072, 0.048, 0],
      [-0.142, 0.042, 0],
      [-0.206, -0.049, 0],
      [-0.213, -0.171, 0.012],
      [-0.252, -0.246, -0.006],
      [-0.295, -0.24, -0.02],
    ];
    const radii = [0.055, 0.084, 0.085, 0.077, 0.055, 0.032, 0.0004];
    lock(tail, dark, path, radii, 18, 28);
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4;
      const pts = path.map(([x, y, z], j) => [
        x + cos(a) * radii[j] * (j > 2 ? 1 : 0.1),
        y + cos(a) * radii[j] * (j > 2 ? 0.1 : 1) + sin(j * 3 + i) * 0.008,
        z + sin(a) * radii[j] * 0.93,
      ]);
      lock(
        tail,
        i % 3 === 2 ? light : i % 3 === 0 ? shadow : dark,
        pts,
        [0.004, 0.013, 0.016, 0.018, 0.014, 0.008, 0.001],
        8,
        25
      );
    }
    lock(
      tail,
      dark,
      [
        [0, 0, 0.027],
        [-0.077, 0.065, 0.044],
        [-0.152, 0.06, 0.073],
        [-0.228, -0.044, 0.093],
        [-0.253, -0.133, 0.081],
        [-0.297, -0.165, 0.051],
      ],
      [0.025, 0.039, 0.029, 0.026, 0.018, 0.001],
      12,
      21
    );
  }
  return batch(tail);
}

// A continuous sleeve or legging follows its two links. A parallel-transport
// frame and three bend rings keep fabric closed over the knees and elbows.
function sleeve(parent, m, leg, distant = false) {
  const profile = leg
    ? [
        [-0.18, 0.005],
        [-0.14, 0.046],
        [-0.071, 0.074],
        [0, 0.087],
        [0.14, 0.086],
        [0.34, 0.08],
        [0.63, 0.068],
        [0.82, 0.056],
        [0.93, 0.054],
        [1, 0.055],
        [1.08, 0.052],
        [1.24, 0.056],
        [1.36, 0.055],
        [1.54, 0.047],
        [1.77, 0.035],
        [1.92, 0.032],
        [1.955, 0.032],
        [1.97, 0.03],
        [1.97, 0.011],
      ]
    : [
        [-0.195, 0.004],
        [-0.167, 0.034],
        [-0.088, 0.051],
        [0.014, 0.055],
        [0.21, 0.053],
        [0.42, 0.046],
        [0.67, 0.042],
        [0.9, 0.035],
        [1, 0.035],
        [1.12, 0.036],
        [1.25, 0.04],
        [1.48, 0.036],
        [1.69, 0.031],
        [1.93, 0.025],
        [1.96, 0.026],
        [1.98, 0.024],
        [1.98, 0.008],
      ];
  const n = distant ? 8 : 16;
  const g = grid(n, profile.length - 1, () => [0, 0, 0], true);
  const object = mesh(parent, g, m);
  object.frustumCulled = false;
  const { position, normal } = g.attributes;
  position.setUsage(DynamicDrawUsage);
  normal.setUsage(DynamicDrawUsage);
  const cs = Array.from({ length: n + 1 }, (_, i) => cos((i * PI * 2) / n)),
    sn = Array.from({ length: n + 1 }, (_, i) => sin((i * PI * 2) / n));
  const ax = V(),
    bx = V(),
    start = V(),
    t = V(),
    second = V(),
    u = V(),
    normalVec = V(),
    prev = V(),
    r = V(),
    q = new Quaternion();
  return function update(a, b, c, across) {
    ax.subVectors(b, a).normalize();
    bx.subVectors(c, b).normalize();
    u.copy(across);
    if (Math.abs(u.dot(ax)) > 0.98) u.copy(Y);
    if (Math.abs(u.dot(ax)) > 0.98) u.set(1, 0, 0);
    prev.copy(ax);
    let k = 0;
    for (let j = 0; j < profile.length; j++) {
      const [f, radius] = profile[j];
      if (f <= 1) start.lerpVectors(a, b, f);
      else start.lerpVectors(b, c, f - 1);
      const mix = Math.max(0, Math.min(1, (f - 0.81) / 0.38));
      t.lerpVectors(ax, bx, mix).normalize();
      q.setFromUnitVectors(prev, t);
      u.applyQuaternion(q);
      second.crossVectors(t, u).normalize();
      u.crossVectors(second, t).normalize();
      const f0 = profile[Math.max(0, j - 1)],
        f1 = profile[Math.min(j + 1, profile.length - 1)];
      const slope = (f1[1] - f0[1]) / Math.max(0.001, (f1[0] - f0[0]) * (leg ? 0.35 : 0.23));
      for (let i = 0; i <= n; i++) {
        r.copy(u).multiplyScalar(cs[i]).addScaledVector(second, sn[i]);
        normalVec.copy(r).addScaledVector(t, -slope).normalize();
        normal.setXYZ(k, normalVec.x, normalVec.y, normalVec.z);
        position.setXYZ(k, start.x + radius * r.x, start.y + radius * r.y, start.z + radius * r.z);
        k++;
      }
      prev.copy(t);
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
}

function extremity(parent, skin, s, leg) {
  const g = group(parent);
  if (leg) {
    loft(
      g,
      skin,
      [
        // The soles face the camera in kneeling poses and during rolls.
        [-0.062, 0, 0, 0.035],
        [-0.062, 0.07, 0.019, 0.035],
        [-0.059, 0.091, 0.032, 0.037],
        [-0.052, 0.096, 0.037, 0.038],
        [-0.037, 0.091, 0.038, 0.036],
        [-0.029, 0.082, 0.036, 0.027],
        [-0.016, 0.061, 0.033, 0.014],
        [0.002, 0.041, 0.031, 0.006],
        [0.024, 0.029, 0.027, 0.001],
        [0.039, 0.02, 0.021, 0],
        [0.041, 0, 0, 0],
      ],
      20
    );
    for (let i = 0; i < 5; i++) {
      const r = 0.0108 - i * 0.00093;
      ball(g, skin, 0.136 - i * 0.004, -0.05, -s * (0.03 - i * 0.0154), r * 1.52, r, r * 0.94, 10);
    }
  } else {
    ball(g, skin, 0, -0.013, 0, 0.023, 0.035, 0.023, 16);
    ball(g, skin, 0, -0.047, 0, 0.018, 0.039, 0.034, 16);
    for (let i = 0; i < 4; i++) {
      const f = 1 - 0.075 * (i - 1) ** 2;
      const z = s * (-0.023 + 0.0154 * i);
      ball(g, skin, 0, -0.065 - 0.029 * f, z, 0.009, 0.038 * f, 0.0089, 12).rotation.x = 0.032 * s * (1 - i);
    }
    ball(g, skin, -0.007, -0.047, -s * 0.032, 0.011, 0.029, 0.013, 12).rotation.x = 0.52 * s;
  }
  return batch(g);
}

function flagHand(parent, skin) {
  const hand = group(parent);
  ball(hand, skin, 0, 0, -0.015, 0.038, 0.043, 0.038, 12);
  for (let i = 0; i < 4; i++) {
    ball(hand, skin, 0.006, -0.024 + i * 0.016, 0.015, 0.028, 0.011, 0.016, 10);
  }
  ball(hand, skin, -0.019, 0.013, 0.018, 0.013, 0.025, 0.014, 10).rotation.z = 0.58;
  return batch(hand);
}

// Fewer facial and hand details are needed on the two teammates in the
// background, especially on machines running WebGL in software.
function distantHead(parent, m, id) {
  const g = group(parent),
    hair = m.hair;
  ball(g, m.skin, 0.018, -0.003, 0, 0.149, 0.158, 0.146, 12);
  ball(g, hair, -0.034, 0.058, 0, 0.156, 0.143, 0.163, 12);
  ball(g, hair, 0.092, 0.116, 0.022, 0.079, 0.063, 0.078, 10);
  if (id === 1) ball(g, hair, -0.122, 0.202, 0, 0.127, 0.123, 0.14, 10);
  if (id === 0) {
    ball(g, hair, -0.219, 0.066, 0, 0.094, 0.186, 0.094, 10).rotation.z = 0.33;
    ball(g, m.blue, -0.14, 0.167, 0, 0.073, 0.065, 0.067, 8);
  }
  for (const s of [-1, 1]) {
    ball(g, m.glint, 0.151, 0, s * 0.056, 0.015, 0.029, 0.022, 8);
    ball(g, m.pupil, 0.164, 0, s * 0.056, 0.008, 0.021, 0.015, 8);
    ball(g, m.skin, 0, -0.041, s * 0.139, 0.023, 0.035, 0.02, 8);
  }
  ball(g, m.freckle, 0.149, -0.079, 0, 0.007, 0.013, 0.034, 8);
  batch(g, { colors: true });
}
// Models are rebuilt only when a visible attribute changes. Dispose the
// previous meshes and texture before replacing a custom gymnast on iPad.
export function discardAthlete(actor) {
  if (!actor) return;
  actor.root.removeFromParent();
  const materials = new Set();
  actor.root.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    materials.add(node.material);
  });
  for (const mat of materials) {
    mat.map?.dispose();
    mat.dispose();
  }
}
export function makeAthlete(parent, id = 0, distant = false, avatar = null) {
  const pal = avatar ? customColors(avatar) : palettes[id];
  const cut = avatar?.cut ?? id;
  const m = {
    suit: material(0xffffff, 0.415, { map: leotard(), metalness: 0.08 }),
    trim: material(0x191b29, 0.48),
    arms: material(night, 0.397, { metalness: 0.07 }),
    legs: material(0x0d0f18, 0.735),
    skin: material(pal.skin, 0.72),
    hair: material(pal.hair, 0.44),
    streak: material(pal.lights, 0.47),
    under: material(pal.shadow, 0.62),
    iris: material(pal.eyes, 0.51),
    pupil: material(0x160e19, 0.48),
    blue: material(0x055cd7, 0.36),
    freckle: material(avatar ? (avatar.skin > 2 ? 0x592715 : 0xb45a31) : 0xd57850),
    glint: flat(0xffffff),
  };
  const root = group(parent);
  const body = trunk(root, m);
  const head = group(root);
  if (distant) distantHead(head, m, id);
  const eyes = distant ? [] : headMesh(head, m, pal, id, avatar);
  const tail = distant ? null : hairStyle(head, m, cut);
  const limbs = [1, -1].map((s) => {
    const foot = distant ? group(root) : extremity(root, m.skin, s, true);
    const hand = distant ? group(root) : extremity(root, m.skin, s, false);
    if (distant) {
      ball(foot, m.skin, 0.046, -0.024, 0, 0.096, 0.037, 0.036, 8);
      ball(hand, m.skin, 0, -0.054, 0, 0.021, 0.064, 0.034, 8);
    }
    return {
      leg: sleeve(root, m.legs, true, distant),
      arm: sleeve(root, m.arms, false, distant),
      foot,
      hand,
    };
  });
  const across = V(),
    localDown = V(),
    inverse = new Quaternion();
  let grip;
  return {
    root,
    set(p, time = 0) {
      root.position.copy(p.root);
      body.quaternion.copy(p.chest);
      head.position.copy(p.face);
      head.quaternion.copy(p.head);
      const period = (time + 0.41 * id) % 3.74;
      const blink = Math.abs(period - 2.37);
      for (const eye of eyes) eye.scale.y = blink < 0.082 ? 0.06 + 0.94 * (blink / 0.082) ** 1.4 : 1;
      if (tail) {
        localDown.set(0, -1, 0).applyQuaternion(inverse.copy(p.head).invert());
        tail.rotation.z =
          cut === 1
            ? 0.68 * Math.max(0, localDown.y + 0.68) + 0.17 * localDown.x + 0.045 * sin(time * 6)
            : 0.41 * (localDown.y + 1) +
              localDown.x * 0.26 +
              0.045 * sin(time * 4) +
              radians * (p.swing || 0) * 0.62;
        tail.rotation.x = localDown.z * 0.23 + sin(time * 5) * 0.032;
        tail.rotation.y = p.ribbon ?? 0.076 * sin(time * 3.1) + 0.14 * localDown.z;
      }
      if (p.flag) {
        grip ??= flagHand(root, m.skin);
        grip.position.copy(p.flag.grip);
        grip.rotation.z = p.flag.tilt;
      }
      if (grip) grip.visible = !!p.flag;
      limbs[1].hand.visible = !p.flag;
      across.copy(Z).applyQuaternion(p.body);
      for (let i = 0; i < 2; i++) {
        const a = p.side[i],
          b = limbs[i];
        b.leg(a.hip, a.knee, a.ankle, across);
        b.arm(a.shoulder, a.elbow, a.wrist, across);
        b.foot.position.copy(a.ankle);
        b.foot.quaternion.copy(a.foot);
        b.hand.position.copy(a.wrist);
        b.hand.quaternion.copy(a.hand);
      }
    },
  };
}
