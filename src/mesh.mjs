import {
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  SphereGeometry,
  BoxGeometry,
  CylinderGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  CanvasTexture,
  SRGBColorSpace,
  Quaternion,
  DoubleSide,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function material(color, roughness = 0.69, extra = {}) {
  return new MeshStandardMaterial({ color, roughness, ...extra });
}
export function flat(color, extra = {}) {
  return new MeshBasicMaterial({ color, ...extra });
}
export function texture(w, h, draw) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  const ctx = el.getContext('2d');
  draw(ctx, w, h);
  const tex = new CanvasTexture(el);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const obj = new Mesh(g, m);
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
const balls = new Map();
export function ball(p, m, x, y, z, sx, sy = sx, sz = sx, seg = 20) {
  if (!balls.has(seg)) balls.set(seg, new SphereGeometry(1, seg, Math.ceil(seg * 0.7)));
  const obj = mesh(p, balls.get(seg), m, x, y, z);
  obj.scale.set(sx, sy, sz);
  return obj;
}
const cube = new BoxGeometry(1, 1, 1);
export function box(p, m, x, y, z, w, h, d) {
  const obj = mesh(p, cube, m, x, y, z);
  obj.scale.set(w, h, d);
  return obj;
}
const up = V(0, 1, 0);
export function bar(p, m, a, b, r = 0.02, segments = 12, r2 = r) {
  const start = V(...a),
    end = V(...b),
    mid = start.clone().lerp(end, 0.5);
  const obj = mesh(p, new CylinderGeometry(r2, r, start.distanceTo(end), segments), m, ...mid.toArray());
  obj.quaternion.setFromUnitVectors(up, end.sub(start).normalize());
  return obj;
}
export function stroke(p, m, points, r = 0.003, n = 12, sides = 6) {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => V(x, y, z)));
  return mesh(p, new TubeGeometry(curve, n, r, sides, false), m);
}
// Build indexed grids. Adjacent columns can share a seam, while preserving
// distinct UVs for the left and right edges of a wraparound fabric texture.
export function grid(w, h, getPoint, reverse = false) {
  const g = new BufferGeometry(),
    pos = [],
    uv = [],
    index = [],
    colors = [];
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const v = getPoint(i / w, j / h, i, j);
      pos.push(v[0], v[1], v[2]);
      uv.push(v[3] ?? i / w, v[4] ?? j / h);
      if (v[5]) colors.push(...v[5]);
      if (i === w || j === h) continue;
      const a = j * (w + 1) + i,
        b = a + 1,
        c = a + w + 1,
        d = c + 1;
      if (reverse) index.push(a, b, c, c, b, d);
      else index.push(a, c, b, c, d, b);
    }
  g.setIndex(index);
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  if (colors.length) g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
function seamNormals(g, n) {
  const attr = g.attributes.normal;
  const v = V(),
    w = V();
  for (let i = 0; i < attr.count; i += n + 1) {
    v.fromBufferAttribute(attr, i);
    w.fromBufferAttribute(attr, i + n);
    v.add(w).normalize();
    attr.setXYZ(i, v.x, v.y, v.z);
    attr.setXYZ(i + n, v.x, v.y, v.z);
  }
  return g;
}
// Horizontal elliptic sections, each [height, depth radius, width radius,
// local forward offset, local side offset]. The front is at u = .5.
export function loft(parent, m, rows, n = 32, shade) {
  const low = rows[0][0],
    high = rows.at(-1)[0];
  const g = grid(n, rows.length - 1, (u, v, i, j) => {
    const [y, rx, rz = rx, cx = 0, cz = 0] = rows[j],
      a = Math.PI * (u * 2 - 1);
    const x = cx + rx * Math.cos(a),
      z = cz + rz * Math.sin(a);
    return [x, y, z, u, (y - low) / (high - low), shade?.(x, y, z, a)];
  });
  return mesh(parent, seamNormals(g, n), m);
}
export function lock(parent, m, points, radii, sides = 12, seg = 18, flatten = 1) {
  const curve = new CatmullRomCurve3(points.map((p) => V(...p)));
  const arc = curve.getPoints(seg);
  const q = new Quaternion();
  let prev = curve.getTangent(0);
  let forward = V(0, 0, 1);
  if (Math.abs(forward.dot(prev)) > 0.975) forward.set(1, 0, 0);
  const bases = arc.map((point, i) => {
    const t = curve.getTangent(i / seg);
    forward.applyQuaternion(q.setFromUnitVectors(prev, t));
    const b = t.clone().cross(forward).normalize();
    forward = b.clone().cross(t).normalize();
    prev = t;
    return [forward, b];
  });
  const g = grid(
    sides,
    seg,
    (u, v, i, j) => {
      const a = u * Math.PI * 2,
        f = v * (radii.length - 1),
        k = Math.min(radii.length - 2, Math.floor(f));
      const r = radii[k] + (radii[k + 1] - radii[k]) * (f - k);
      const pos = arc[j]
        .clone()
        .addScaledVector(bases[j][0], r * Math.cos(a))
        .addScaledVector(bases[j][1], r * flatten * Math.sin(a));
      return pos.toArray();
    },
    true
  );
  return mesh(parent, seamNormals(g, sides), m);
}
// Batch unchanging parts by material. Moving joints remain separate.
export function batch(parent, { colors = false } = {}) {
  parent.updateWorldMatrix(true, true);
  const inv = parent.matrixWorld.clone().invert();
  const buckets = new Map(),
    keep = [];
  const solid = material(0xffffff, 0.76, { vertexColors: true });
  parent.traverse((node) => {
    if (!node.isMesh) return;
    const m = node.material;
    if (!m || Array.isArray(m) || node.geometry.attributes.color || m.transparent) {
      keep.push(node);
      return;
    }
    const key =
      colors && !m.map && m.isMeshStandardMaterial && m.side !== DoubleSide && !m.emissive.getHex()
        ? solid
        : m;
    const g = node.geometry.clone().applyMatrix4(inv.clone().multiply(node.matrixWorld));
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    if (key === solid) {
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) m.color.toArray(col, i);
      g.setAttribute('color', new Float32BufferAttribute(col, 3));
    }
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(g);
  });
  for (const node of keep) parent.attach(node);
  const children = new Set(keep);
  for (const c of parent.children.slice()) if (!children.has(c)) parent.remove(c);
  for (const [m, geos] of buckets) {
    const g = geos.length === 1 ? geos[0] : mergeGeometries(geos);
    mesh(parent, g, m);
  }
  return parent;
}

export function radialShade() {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.52, 'rgba(255,255,255,.55)');
    g.addColorStop(0.83, 'rgba(255,255,255,.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}
