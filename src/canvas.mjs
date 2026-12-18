// Some mobile file viewers disable WebGL. Use the same 3D joints, timing,
// and camera in a lightweight Canvas projection so all controls still work.
import { Vector3 } from 'three';
import {
  sample,
  extremities,
  TRAMP_X,
  TRAMP_HEIGHT,
  LAND_HEIGHT,
  BED_HEIGHT,
  BED_X,
  BED_DIP,
  smooth,
} from './motion.mjs';
import { framing } from './view.mjs';
import { customColors, hex } from './look.mjs';
import { flagHeight, flagTop, flagWidth, flutter, paintFlag, paradeFrame } from './parade.mjs';
const { PI, cos, sin } = Math;
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const palette = [
  ['#ffbf95', '#572015', '#84331f'],
  ['#b86845', '#30181a', '#4c2628'],
  ['#ffc498', '#c67324', '#e79830'],
];
export function canvasView(canvas, emblem, studio = false) {
  const c = canvas.getContext('2d', { alpha: studio });
  canvas.dataset.graphics = 'canvas';
  let w, h, s, origin, ca, sa, ct, st, l, root, flagArt, centreX, perspective;
  function paint(color) {
    c.fillStyle = color;
    c.fill();
  }
  function outline(color, size) {
    c.strokeStyle = color;
    c.lineWidth = size;
    c.stroke();
  }
  function ellipse(x, y, rx, ry, color) {
    c.beginPath();
    c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, 2 * PI);
    paint(color);
  }
  function line(a, b, width, color) {
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    outline(color, width);
  }
  function poly(points, color) {
    c.beginPath();
    for (const p of points) c.lineTo(p.x, p.y);
    c.closePath();
    paint(color);
  }
  function world(x, y, z) {
    const dx = x - l.x,
      dy = y - l.y;
    z -= l.z;
    const d = sa * dx + ca * z;
    const depth = ct * d + st * dy;
    const scale = h / (l.span * l.extra) / (1 - Math.min(0.45, Math.max(-1.65, depth * perspective)));
    return { x: centreX + (ca * dx - sa * z) * scale, y: origin + (st * d - ct * dy) * scale, depth };
  }
  function point(v) {
    return world(v.x + root.x, v.y + root.y, v.z + root.z);
  }
  const local = (q, x, y, z) => point(V(x, y, z).applyQuaternion(q));
  function rect(x, y, z, width, depth, fill, rise = 0) {
    poly(
      [
        world(x - width / 2, y - rise, z - depth / 2),
        world(x + width / 2, y + rise, z - depth / 2),
        world(x + width / 2, y + rise, z + depth / 2),
        world(x - width / 2, y - rise, z + depth / 2),
      ],
      fill
    );
  }
  function hall(branch, p, team) {
    const floor = origin + (0.22 - l.y * 0.28) * s - st * 2.6 * s;
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#a6d2fb');
    grad.addColorStop(0.52, '#d7efff');
    grad.addColorStop(1, '#6da4d4');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    const ht = Math.max(h * 0.4, floor);
    if (floor > 0) {
      c.save();
      c.beginPath();
      c.rect(0, 0, w, floor);
      c.clip();
      const oak = c.createLinearGradient(0, 0, 0, ht);
      oak.addColorStop(0, '#efc196');
      oak.addColorStop(1, '#d2925b');
      c.fillStyle = oak;
      c.fillRect(0, 0, w, ht);
      for (let y = floor; y >= 0; y -= s * 0.072) {
        c.fillStyle = '#70463245';
        c.fillRect(0, y, w, s * 0.008);
      }
      const period = s * 3.86;
      const left = -((l.x * 0.336 * s) % period) - period;
      for (let x = left; x < w + period; x += period) {
        c.fillStyle = '#bae6ff';
        c.fillRect(x, floor - s * 2.56, period, s * 0.94);
        for (let i = 0; i < 5; i++) {
          c.fillStyle = '#faf9ff';
          c.fillRect(x + i * period * 0.2, floor - s * 2.56, 0.027 * s, 0.95 * s);
          c.fillStyle = '#3071c8';
          c.fillRect(x + i * 0.27 * s, floor - 0.67 * s, 0.258 * s, 0.67 * s);
        }
        c.fillStyle = '#fff9ee';
        c.fillRect(x, floor - 1.6 * s, period, 0.05 * s);
        c.fillStyle = '#164b9f';
        c.fillRect(x, floor - 1.46 * s, 2.77 * s, 0.692 * s);
        c.strokeStyle = '#cde4ff';
        c.lineWidth = 0.01 * s;
        c.strokeRect(x + 0.03 * s, floor - 1.43 * s, 2.71 * s, 0.63 * s);
        if (emblem) c.drawImage(emblem, x + 0.075 * s, floor - 1.39 * s, 0.5 * s, 0.54 * s);
        c.fillStyle = '#fff';
        c.textAlign = 'center';
        c.font = 0.22 * s + 'px Lilita, sans-serif';
        c.fillText('VENDELSÖ GF', x + 1.655 * s, floor - 1.125 * s);
        c.font = 0.111 * s + 'px Nunito, sans-serif';
        c.fillText('VIKINGAHALLEN  ·  TM 1', x + 1.655 * s, floor - 0.922 * s);
        c.fillStyle = '#efc895';
        for (let i = 0; i < 2; i++)
          c.fillRect(x + (3.01 + 0.63 * i) * s, floor - 1.31 * s, 0.041 * s, 1.31 * s);
        for (let i = 0; i < 10; i++) c.fillRect(x + 3.01 * s, floor - i * 0.13 * s, 0.66 * s, 0.025 * s);
      }
      c.restore();
    }
    if (branch === 4) {
      rect(8, 0, 0, 14, 14, '#3983da');
      for (let x = 2; x < 15; x += 2) rect(x, 0, 0, 0.012, 14, '#337bce');
      for (const side of [-1, 1]) {
        rect(8, 0, side * 6, 12.05, 0.05, 'white');
        rect(8 + side * 6, 0, 0, 0.05, 12, 'white');
      }
      for (const { pose } of team ?? [{ pose: p }]) {
        const { x, y, z } = pose.root;
        const sh = world(x, 0, z);
        ellipse(sh.x, sh.y, 0.41 * s, (0.068 + st * 0.1) * s, 'rgba(6,23,78,' + 0.26 / (y + 0.42) + ')');
      }
      return;
    }
    const vault = branch === 1,
      end = vault ? TRAMP_X - 0.69 : 24,
      start = -4,
      width = vault ? 1.26 : branch === 2 ? 3.5 : 2.55;
    for (const z of [-5.45, 5.45]) {
      if (z * ca > 0 && st < 0.63) continue;
      rect(9, 0, z, 12, 2.81, '#105ab7');
      for (const x of [6.16, 11.67]) {
        rect(x, 0.012, z, 4.52, 1.96, '#f3f5ff');
        rect(x, 0.03, z, 0.32, 0.052, '#ef5046');
        rect(x, 0.03, z, 0.052, 0.32, '#ef5046');
      }
    }
    if (branch === 3) {
      const x = BED_X,
        y = BED_HEIGHT,
        dip = BED_DIP * (p.compress || 0);
      for (const z of [-1.32, 1.32]) {
        for (const j of [-1.5, 1.5]) {
          line(world(x + j - 0.64, y - 0.05, z), world(x + j + 0.36, -0.1, z), s * 0.063, '#475674');
          line(world(x + j + 0.64, y - 0.05, z), world(x + j - 0.36, -0.1, z), s * 0.063, '#99b3ce');
          line(world(x + j - 0.39, -0.1, z), world(x + j + 0.39, -0.1, z), s * 0.065, '#445e7d');
        }
      }
      rect(x, y - 0.08, 0, 5.46, 3.24, '#0e3885');
      rect(x, y + 0.035, 0, 5.46, 3.24, '#0966cd');
      const surface = (dx, z) =>
        world(
          x + dx,
          y - dip * (1 - smooth(Math.abs(dx), 0.28, 2.1)) * (1 - smooth(Math.abs(z), 0.13, 1.04)),
          z
        );
      for (let i = 0; i < 16; i++) {
        const a = i / 8 - 1,
          b = (i + 1) / 8 - 1;
        const row = [];
        for (let j = -10; j <= 10; j++) row.push(surface(j * 0.21, a));
        for (let j = 10; j >= -10; j--) row.push(surface(j * 0.21, b));
        poly(row, '#fcfcff');
        outline('#e1eaf9', 0.007 * s);
      }
      for (const z of [-0.81, 0.81]) {
        line(surface(-1.89, z), surface(1.89, z), 0.026 * s, '#ed4e4e');
        line(surface(1.89 * Math.sign(z), -0.81), surface(1.89 * Math.sign(z), 0.81), 0.026 * s, '#ed4e4e');
      }
      line(surface(-0.31, 0), surface(0.31, 0), 0.05 * s, '#db4352');
      line(surface(0, -0.31), surface(0, 0.31), 0.05 * s, '#db4352');
      const shadow = world(x, y - dip, 0);
      ellipse(shadow.x, shadow.y, 0.396 * s, 0.092 * s, 'rgba(6,23,78,' + 0.34 / (root.y - y + 0.5) + ')');
      return;
    }
    rect((start + end) / 2, -0.12, 0, end - start, width, '#0e3885');
    rect((start + end) / 2, 0, 0, end - start, width, '#2c71d0');
    for (const a of [-1, 1])
      rect((start + end) / 2, 0.001, a * (width * 0.5 - 0.078), end - start, 0.038, '#eaf6ff');
    for (let i = 1.6; i < end; i += 3) rect(i, 0.001, 0, 0.012, width - 0.22, '#1d5eb1');
    if (vault) {
      const x = TRAMP_X,
        y = TRAMP_HEIGHT + 0.082,
        x2 = x + 3.414;
      for (const side of [-0.53, 0.53]) {
        line(world(x - 0.57, -0.09, side), world(x + 0.54, y + 0.11, side), 0.042 * s, '#41526c');
        line(world(x + 0.57, -0.09, side), world(x - 0.54, y - 0.11, side), 0.042 * s, '#41526c');
      }
      rect(x, y - 0.07, 0, 1.28, 1.32, '#a62b2c', 0.145);
      rect(x, y + 0.045, 0, 1.28, 1.32, '#fb5140', 0.145);
      rect(x, y + 0.046, 0, 0.878, 0.878, '#ffd43d', 0.1);
      rect(x, y - 0.051 * (p.compress || 0), 0, 0.747, 0.747, 'white', 0.085);
      rect(x2, 0.06, 0, 5.3, 4, '#12569f');
      rect(x2, LAND_HEIGHT, 0, 5.3, 4, '#4693e9');
      for (const sign of [-1, 1]) {
        rect(x2, LAND_HEIGHT + 0.002, sign * 1.48, 4.36, 0.037, 'white');
        rect(x2 + sign * 2.16, LAND_HEIGHT + 0.002, 0, 0.04, 2.99, 'white');
      }
    }
    const sh = world(
      root.x,
      vault && root.x > TRAMP_X - 0.68 ? (root.x > TRAMP_X + 0.7 ? LAND_HEIGHT : TRAMP_HEIGHT) : 0,
      root.z
    );
    ellipse(sh.x, sh.y, 0.396 * s, 0.069 * s, 'rgba(6,23,78,' + 0.34 / (root.y + 0.33) + ')');
  }
  function face(p, id, skin, hair, gloss, avatar) {
    const o = point(p.face),
      up = point(p.face.clone().add(V(0, 0.1, 0).applyQuaternion(p.head)));
    const f = V(1, 0, 0).applyQuaternion(p.head);
    const forward = (f.x * sa + f.z * ca) * ct + f.y * st;
    const angle = Math.atan2(up.x - o.x, o.y - up.y);
    const shift = (f.x * ca - f.z * sa) * cos(angle) + (st * (sa * f.x + ca * f.z) - ct * f.y) * sin(angle);
    const side = shift > 0 ? -1 : 1;
    c.save();
    c.translate(o.x, o.y);
    c.rotate(angle);
    c.scale(s, s);
    if (id === 3) {
      ellipse(0.083 * side, -0.175, 0.083, 0.057, '#0757be');
      ellipse(0.103 * side, -0.24, 0.092, 0.089, hair);
      ellipse(0.088 * side, -0.285, 0.053, 0.015, gloss);
    }
    if (id === 5)
      for (const d of [-1, 1]) {
        ellipse(0.153 * d, -0.13, 0.04, 0.036, '#0757be');
        ellipse(0.192 * d, -0.04, 0.064, 0.132, hair);
        ellipse(0.21 * d, -0.092, 0.013, 0.068, gloss);
      }
    if (id === 1) ellipse(0.079 * side, -0.16, 0.145, 0.145, hair);
    if (id === 0) {
      c.beginPath();
      c.moveTo(0.078 * side, -0.115);
      c.bezierCurveTo(0.245 * side, -0.34, 0.359 * side, -0.027, 0.371 * side, 0.083);
      c.bezierCurveTo(0.186 * side, 0.032, 0.257 * side, -0.126, 0.078 * side, -0.115);
      paint(hair);
      ellipse(0.098 * side, -0.122, 0.05, 0.043, '#0a6fed');
    }
    ellipse(0, -0.013, 0.16, 0.17, hair);
    ellipse(0, 0.015, 0.15, 0.152, skin);
    if (forward > -0.14) {
      c.save();
      c.beginPath();
      c.ellipse(0, 0.015, 0.15, 0.152, 0, 0, 2 * PI);
      c.clip();
      const dx = shift * 0.106;
      for (const sign of [-1, 1]) {
        const x = dx + sign * 0.061;
        ellipse(x, 0.01, 0.024, 0.029, '#fff');
        ellipse(x + 0.004 * shift, 0.011, 0.019, 0.023, avatar ? hex(customColors(avatar).eyes) : '#2f1e20');
        if (avatar) {
          ellipse(x + 0.006 * shift, 0.011, 0.011, 0.014, '#28141f');
          c.beginPath();
          c.moveTo(x - 0.02, -0.032);
          c.quadraticCurveTo(x, -0.043, x + 0.02, -0.032);
          outline(hair, avatar.style ? 0.009 : 0.005);
          if (avatar.glasses) {
            c.beginPath();
            c.ellipse(x, 0.012, 0.05, 0.043, 0, 0, 2 * PI);
            outline('#102e5b', 0.009);
            c.beginPath();
            c.moveTo(dx - 0.011, 0.009);
            c.lineTo(dx + 0.011, 0.009);
            outline('#102e5b', 0.009);
          }
          if (avatar.freckles)
            for (let k = 0; k < 3; k++)
              ellipse(x + sign * (0.003 + k * 0.016), 0.066 + (k % 2) * 0.01, 0.004, 0.004, '#7c3d21');
        }
        ellipse(x - 0.004, 0.003, 0.006, 0.007, '#fff');
        ellipse(dx + sign * 0.079, 0.061, 0.027, 0.014, '#ff746f88');
      }
      c.beginPath();
      c.moveTo(dx - 0.039, 0.082);
      c.quadraticCurveTo(dx, 0.127, dx + 0.036, 0.082);
      outline('#832327', 0.009);
      c.restore();
      c.beginPath();
      c.moveTo(-0.152, -0.007);
      c.bezierCurveTo(-0.193, -0.216, 0.123, -0.286, 0.16, -0.02);
      c.quadraticCurveTo(0.079, -0.04, 0.04, -0.086);
      c.quadraticCurveTo(-0.112, -0.067, -0.152, -0.007);
      paint(hair);
      ellipse(-0.034, -0.14, 0.056, 0.011, gloss);
    } else ellipse(0, -0.019, 0.157, 0.18, hair);
    if (id === 4)
      for (let i = 0; i < 14; i++) {
        const a = (i / 13) * PI;
        ellipse(0.13 * cos(a), -0.081 - 0.087 * sin(a), 0.045, 0.048, i % 5 ? hair : gloss);
      }
    if (id === 2)
      for (let i = 0; i < 4; i++)
        ellipse(-0.06 + i * 0.04, -0.114 - 0.02 * sin(i * 1.72), 0.045, 0.069, hair);
    c.restore();
  }
  function flag({ grip, tilt, wave }, skin) {
    if (!flagArt) {
      flagArt = document.createElement('canvas');
      flagArt.width = 512;
      flagArt.height = 304;
      paintFlag(flagArt.getContext('2d'), flagArt.width, flagArt.height);
    }
    const pos = point(grip);
    c.save();
    c.translate(pos.x, pos.y);
    c.rotate(-tilt);
    c.scale(s, s);
    line({ x: 0, y: 0.15 }, { x: 0, y: -flagTop }, 0.031, '#fff9e4');
    ellipse(0, -flagTop - 0.028, 0.037, 0.037, '#ffc421');
    ellipse(0, 0.15, 0.022, 0.022, '#ffc421');
    ellipse(0, 0, 0.041, 0.044, skin);
    // Shear each strip between two samples of the cloth, so the lettering
    // and gold trim follow a continuous curve even on a large screen.
    const strips = 24;
    const dx = flagWidth / strips;
    for (let i = 0; i < strips; i++) {
      const u = 1 - i / strips;
      const dy = flutter(u, wave);
      const width = dx + (i + 1 < strips ? 1 / s : 0);
      c.save();
      c.transform(1, (dy - flutter(u - 1 / strips, wave)) / dx, 0, 1, -u * flagWidth, -flagTop - dy);
      c.drawImage(flagArt, i * flagArt.width / strips, 0, width * flagArt.width / flagWidth, flagArt.height,
        0, 0, width, flagHeight);
      c.restore();
    }
    c.restore();
  }
  function figure(p, id, avatar) {
    const pal = avatar && customColors(avatar);
    const [skin, hair, gloss] = pal ? [pal.skin, pal.hair, pal.lights].map(hex) : palette[id];
    const parts = [];
    const segment = (a, b, r1, r2, color, shine) => {
      const u = point(a),
        v = point(b);
      const dx = v.x - u.x,
        dy = v.y - u.y,
        d = Math.hypot(dx, dy) || 1;
      const i = (-dy / d) * s,
        j = (dx / d) * s;
      const q = (o, k) => ({ x: o.x + i * k, y: o.y + j * k });
      parts.push([
        (u.depth + v.depth) / 2,
        () => {
          ellipse(u.x, u.y, s * r1, s * r1, color);
          ellipse(v.x, v.y, s * r2, s * r2, color);
          poly([q(u, r1), q(v, r2), q(v, -r2), q(u, -r1)], color);
          if (shine) line(q(u, -r1 * 0.38), q(v, -r2 * 0.32), s * r2 * 0.54, shine);
        },
      ]);
    };
    for (const limb of p.side) {
      const ext = extremities(limb);
      segment(limb.hip, limb.knee, 0.082, 0.053, '#111729', '#23283b');
      segment(limb.knee, limb.ankle, 0.053, 0.031, '#111729', '#23283b');
      segment(ext.heel, ext.toe, 0.036, 0.026, skin);
      segment(limb.shoulder, limb.elbow, 0.051, 0.035, '#101324', '#232938');
      segment(limb.elbow, limb.wrist, 0.037, 0.026, '#101324', '#232938');
      segment(limb.wrist, p.flag && limb === p.side[1] ? p.flag.grip : ext.fingers, 0.026, 0.018, skin);
    }
    const depth = point(p.neck).depth;
    parts.push([
      (depth + point(V()).depth) * 0.5,
      () => {
        line(point(p.neck), point(p.face), s * 0.114, skin);
        const neck = local(p.chest, 0, 0.342, 0),
          hips = point(V());
        line(hips, neck, 0.192 * s, '#0d1020');
        line(point(p.side[0].hip), point(p.side[1].hip), s * 0.148, '#111729');
        for (const arm of p.side) line(neck, point(arm.shoulder), s * 0.11, '#0d1020');
        const sign = V(1, 0, 0).applyQuaternion(p.chest);
        const front = sign.x * sa + sign.z * ca > 0 ? 1 : -1;
        const centre = local(p.chest, 0.075 * front, 0.183, 0);
        for (const z of [-0.121, 0.121]) {
          const seam = local(p.chest, 0.036 * front, 0.291, z);
          line(seam, centre, s * 0.067, '#dae9ff');
          line(seam, centre, s * 0.05, '#0860db');
        }
      },
    ]);
    parts.push([point(p.face).depth, () => face(p, avatar?.cut ?? id, skin, hair, gloss, avatar)]);
    parts.sort((a, b) => a[0] - b[0]);
    parts.forEach(([, draw]) => draw());
    if (p.flag) flag(p.flag, skin);
  }
  return {
    software: true,
    draw(state) {
      const { clip, t = 0, id = 0, branch = 0 } = state;
      const factor = Math.min(devicePixelRatio || 1, 1.66, 1650 / Math.max(1, canvas.clientWidth));
      w = studio ? canvas.width : Math.round(canvas.clientWidth * factor);
      h = studio ? canvas.height : Math.round(canvas.clientHeight * factor);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const parade = clip.kind === 'parade' ? paradeFrame(state, w / h) : null;
      const p = parade ? parade.members[0].pose : state.pose ?? sample(clip, t);
      l = framing(parade ?? state, p, w / h);
      centreX = w * (0.5 - (parade?.shiftX ?? 0));
      perspective = parade ? 1 / l.depth : 0.097;
      s = h / (l.span * l.extra);
      ca = cos(l.azimuth);
      sa = sin(l.azimuth);
      ct = cos(l.altitude);
      st = sin(l.altitude);
      origin = h * (0.5 - l.shift);
      root = p.root;
      c.lineCap = c.lineJoin = 'round';
      if (studio) c.clearRect(0, 0, w, h);
      else hall(branch, p, parade?.members);
      if (parade) {
        const baseScale = s;
        for (let i = parade.members.length - 1; i >= 0; i--) {
          const member = parade.members[i];
          root = member.pose.root;
          s = baseScale / (1 - point(V()).depth * perspective);
          figure(member.pose, member.id, member.avatar);
        }
        return;
      }
      figure(p, id, state.avatar);
    },
  };
}
