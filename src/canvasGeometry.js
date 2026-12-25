import { TEXT_FONT_FAMILY, isErasableItem } from './whiteboardConstants';

let _measureCtx = null;
export function measureTextBox(text, fontSize = 24) {
  if (!_measureCtx && typeof document !== 'undefined') _measureCtx = document.createElement('canvas').getContext('2d');
  const lines = String(text || '').split('\n'), lineHeight = fontSize * 1.28; let maxW = 24;
  if (_measureCtx) { _measureCtx.font = `500 ${fontSize}px ${TEXT_FONT_FAMILY}`; for (const l of lines) maxW = Math.max(maxW, _measureCtx.measureText(l || ' ').width); }
  else maxW = Math.max(24, ...lines.map((l) => l.length * fontSize * 0.6));
  return { w: Math.max(24, maxW + 8), h: Math.max(lineHeight, lines.length * lineHeight), lineHeight, lines };
}
export const strokeSizeToFontSize = (s) => (s <= 4 ? 22 : s <= 6 ? 30 : 44);

export const isBoxType = (it) => it.type === 'image' || it.type === 'model3d' || it.type === 'text' || it.type === 'coord-grid' || it.type === 'xy-plane';

export function getBoxCorners(it, scaleBox = 1) {
  const { w, h } = it.type === 'text' ? measureTextBox(it.text, it.fontSize || 24) : { w: it.w, h: it.h };
  const cx = it.x + w * 0.5, cy = it.y + h * 0.5, rot = it.rotation || 0;
  const hw = w * 0.5 * scaleBox, hh = h * 0.5 * scaleBox;
  const raw = [{ x: cx - hw, y: cy - hh }, { x: cx + hw, y: cy - hh }, { x: cx + hw, y: cy + hh }, { x: cx - hw, y: cy + hh }];
  if (Math.abs(rot) < 0.0001) return raw;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  return raw.map((c) => { const dx = c.x - cx, dy = c.y - cy; return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }; });
}

export function computeBounds(it) {
  if (it.type === 'resistor') {
    const amp = Math.max(12, (it.size || 4) * 3.2);
    return { minX: Math.min(it.p1.x, it.p2.x) - amp, minY: Math.min(it.p1.y, it.p2.y) - amp, maxX: Math.max(it.p1.x, it.p2.x) + amp, maxY: Math.max(it.p1.y, it.p2.y) + amp };
  }
  if (isBoxType(it)) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of getBoxCorners(it)) { if (c.x < minX) minX = c.x; if (c.y < minY) minY = c.y; if (c.x > maxX) maxX = c.x; if (c.y > maxY) maxY = c.y; }
    return { minX, minY, maxX, maxY };
  }
  const pts = it.points || []; if (!pts.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) { if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y; if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y; }
  const pad = Math.max(4, (it.size || 6) * (it.type === 'highlighter' ? 1.8 : 0.8));
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

export function getCombinedBounds(items) {
  if (!items || !items.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const it of items) { const b = it.bounds || computeBounds(it); if (b.minX < minX) minX = b.minX; if (b.minY < minY) minY = b.minY; if (b.maxX > maxX) maxX = b.maxX; if (b.maxY > maxY) maxY = b.maxY; }
  return { minX, minY, maxX, maxY };
}

export const boxesIntersect = (a, b) => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

export function distToSegmentSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, lenSq = dx * dx + dy * dy; if (lenSq === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq)); return (px - (x1 + t * dx)) ** 2 + (py - (y1 + t * dy)) ** 2;
}

export function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) => (p3y - p1y) * (p2x - p1x) - (p2y - p1y) * (p3x - p1x);
  const d1 = ccw(cx, cy, dx, dy, ax, ay), d2 = ccw(cx, cy, dx, dy, bx, by), d3 = ccw(ax, ay, bx, by, cx, cy), d4 = ccw(ax, ay, bx, by, dx, dy);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  const onS = (px, py, qx, qy, rx, ry) => rx >= Math.min(px, qx) - 1e-6 && rx <= Math.max(px, qx) + 1e-6 && ry >= Math.min(py, qy) - 1e-6 && ry <= Math.max(py, qy) + 1e-6;
  return (Math.abs(d1) < 1e-6 && onS(cx, cy, dx, dy, ax, ay)) || (Math.abs(d2) < 1e-6 && onS(cx, cy, dx, dy, bx, by)) || (Math.abs(d3) < 1e-6 && onS(ax, ay, bx, by, cx, cy)) || (Math.abs(d4) < 1e-6 && onS(ax, ay, bx, by, dx, dy));
}

export function isPointInPolygon(wx, wy, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y; if ((yi > wy) !== (yj > wy) && wx < ((xj - xi) * (wy - yi)) / (yj - yi + 1e-9) + xi) inside = !inside; }
  return inside;
}

export function isPointInFullModelBox(wx, wy, item) {
  if (!item || item.type !== 'model3d') return false;
  const cx = item.x + item.w * 0.5, cy = item.y + item.h * 0.5, r = -(item.rotation || 0), cos = Math.cos(r), sin = Math.sin(r);
  const dx = wx - cx, dy = wy - cy, lx = cx + dx * cos - dy * sin, ly = cy + dx * sin + dy * cos;
  return Math.abs(lx - cx) <= item.w * 0.5 && Math.abs(ly - cy) <= item.h * 0.5;
}

export function isPointNearStroke(wx, wy, item, th) {
  const b = item.bounds || computeBounds(item);
  if (wx < b.minX - th || wx > b.maxX + th || wy < b.minY - th || wy > b.maxY + th) return false;
  if (isBoxType(item)) {
    const d = item.type === 'text' ? measureTextBox(item.text, item.fontSize || 24) : { w: item.w, h: item.h };
    const cx = item.x + d.w * 0.5, cy = item.y + d.h * 0.5, r = -(item.rotation || 0), cos = Math.cos(r), sin = Math.sin(r), dx = wx - cx, dy = wy - cy;
    const lx = cx + dx * cos - dy * sin, ly = cy + dx * sin + dy * cos;
    if (item.type === 'model3d') return Math.abs(lx - cx) <= d.w * 0.25 && Math.abs(ly - cy) <= d.h * 0.25;
    return lx >= item.x - th && lx <= item.x + d.w + th && ly >= item.y - th && ly <= item.y + d.h + th;
  }
  if (item.type === 'resistor') {
    const hitSq = (th + Math.max(12, (item.size || 4) * 3)) ** 2;
    return distToSegmentSq(wx, wy, item.p1.x, item.p1.y, item.p2.x, item.p2.y) <= hitSq;
  }
  const pts = item.points || []; if (!pts.length) return false;
  const hitSq = (th + (item.size || 6) * (item.type === 'highlighter' ? 1.5 : 0.65)) ** 2;
  if (pts.length === 1) return (wx - pts[0].x) ** 2 + (wy - pts[0].y) ** 2 <= hitSq;
  for (let i = 1; i < pts.length; i++) if (distToSegmentSq(wx, wy, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= hitSq) return true;
  if (item.closed && pts.length > 2 && distToSegmentSq(wx, wy, pts[pts.length - 1].x, pts[pts.length - 1].y, pts[0].x, pts[0].y) <= hitSq) return true;
  return Boolean(item.fill && item.fill !== 'none' && pts.length > 2 && isPointInPolygon(wx, wy, pts));
}

export function eraseStrokesAtPoint(strokes, wx, wy, th) {
  const hitGroupIds = new Set();
  const directHitIds = new Set();
  for (const s of strokes) {
    if (isErasableItem(s) && isPointNearStroke(wx, wy, s, th)) {
      directHitIds.add(s.id);
      if (s.groupId) hitGroupIds.add(s.groupId);
    }
  }
  if (!directHitIds.size) return strokes;
  return strokes.filter((s) => !(isErasableItem(s) && (directHitIds.has(s.id) || (s.groupId && hitGroupIds.has(s.groupId)))));
}

export function isItemHitByLasso(item, lPts, lB, tr) {
  if (!lPts || lPts.length < 2) return false;
  if (!boxesIntersect(item.bounds || computeBounds(item), { minX: lB.minX - tr, minY: lB.minY - tr, maxX: lB.maxX + tr, maxY: lB.maxY + tr })) return false;
  const closed = lPts.length >= 3;
  if (isBoxType(item)) {
    const isM = item.type === 'model3d';
    for (const lp of lPts) if (isPointNearStroke(lp.x, lp.y, item, isM ? 0 : tr)) return true;
    const c = getBoxCorners(item, isM ? 0.5 : 1);
    if (closed) { for (const p of c) if (isPointInPolygon(p.x, p.y, lPts)) return true; if (isPointInPolygon((c[0].x + c[2].x) * 0.5, (c[0].y + c[2].y) * 0.5, lPts)) return true; }
    for (let i = 1; i < lPts.length; i++) for (let e = 0; e < 4; e++) if (segmentsIntersect(lPts[i - 1].x, lPts[i - 1].y, lPts[i].x, lPts[i].y, c[e].x, c[e].y, c[(e + 1) % 4].x, c[(e + 1) % 4].y)) return true;
    return false;
  }
  if (item.type === 'resistor') {
    const hitSq = (tr + Math.max(10, (item.size || 4) * 2.5)) ** 2;
    if (closed && (isPointInPolygon(item.p1.x, item.p1.y, lPts) || isPointInPolygon(item.p2.x, item.p2.y, lPts))) return true;
    for (let j = 1; j < lPts.length; j++) if (segmentsIntersect(item.p1.x, item.p1.y, item.p2.x, item.p2.y, lPts[j - 1].x, lPts[j - 1].y, lPts[j].x, lPts[j].y) || distToSegmentSq(lPts[j].x, lPts[j].y, item.p1.x, item.p1.y, item.p2.x, item.p2.y) <= hitSq) return true;
    return false;
  }
  const pts = item.points || []; if (!pts.length) return false;
  const hitSq = (tr + (item.size || 6) * (item.type === 'highlighter' ? 1.4 : 0.65)) ** 2;
  if (closed) for (const p of pts) if (isPointInPolygon(p.x, p.y, lPts)) return true;
  if (item.fill && item.fill !== 'none' && pts.length > 2) for (const lp of lPts) if (isPointInPolygon(lp.x, lp.y, pts)) return true;
  if (pts.length === 1) { for (let i = 1; i < lPts.length; i++) if (distToSegmentSq(pts[0].x, pts[0].y, lPts[i - 1].x, lPts[i - 1].y, lPts[i].x, lPts[i].y) <= hitSq) return true; return false; }
  const sc = item.closed && pts.length > 2 ? pts.length : pts.length - 1;
  for (let i = 0; i < sc; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
    if (distToSegmentSq(lPts[0].x, lPts[0].y, p1.x, p1.y, p2.x, p2.y) <= hitSq) return true;
    for (let j = 1; j < lPts.length; j++) if (segmentsIntersect(p1.x, p1.y, p2.x, p2.y, lPts[j - 1].x, lPts[j - 1].y, lPts[j].x, lPts[j].y) || distToSegmentSq(lPts[j].x, lPts[j].y, p1.x, p1.y, p2.x, p2.y) <= hitSq) return true;
  }
  return false;
}

export function expandSelectionWithGroups(idSet, all) {
  if (!idSet || !idSet.size) return new Set();
  const gids = new Set(); for (const s of all) if (idSet.has(s.id) && s.groupId) gids.add(s.groupId);
  if (!gids.size) return new Set(idSet);
  const out = new Set(idSet); for (const s of all) if (s.groupId && gids.has(s.groupId)) out.add(s.id); return out;
}

export function translateItem(it, dx, dy) {
  const nextPivot = it.pivot ? { x: it.pivot.x + dx, y: it.pivot.y + dy } : undefined;
  const m = it.type === 'resistor'
    ? { ...it, p1: { x: it.p1.x + dx, y: it.p1.y + dy }, p2: { x: it.p2.x + dx, y: it.p2.y + dy }, pivot: nextPivot }
    : isBoxType(it) ? { ...it, x: it.x + dx, y: it.y + dy, pivot: nextPivot }
    : { ...it, points: it.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })), pivot: nextPivot };
  m.bounds = computeBounds(m); return m;
}

export function scaleItem(it, ax, ay, sx, sy) {
  const nextPivot = it.pivot ? { x: ax + (it.pivot.x - ax) * sx, y: ay + (it.pivot.y - ay) * sy } : undefined;
  if (it.type === 'resistor') {
    const s = { ...it, p1: { x: ax + (it.p1.x - ax) * sx, y: ay + (it.p1.y - ay) * sy }, p2: { x: ax + (it.p2.x - ax) * sx, y: ay + (it.p2.y - ay) * sy }, pivot: nextPivot };
    s.bounds = computeBounds(s); return s;
  }
  if (it.type === 'image' || it.type === 'model3d' || it.type === 'coord-grid' || it.type === 'xy-plane') {
    const nw = Math.max(20, it.w * Math.abs(sx)), nh = Math.max(20, it.h * Math.abs(sy));
    const s = { ...it, x: ax + (it.x + it.w * 0.5 - ax) * sx - nw * 0.5, y: ay + (it.y + it.h * 0.5 - ay) * sy - nh * 0.5, w: nw, h: nh, flipX: sx < 0 ? !it.flipX : Boolean(it.flipX), flipY: sy < 0 ? !it.flipY : Boolean(it.flipY), pivot: nextPivot };
    s.bounds = computeBounds(s); return s;
  }
  if (it.type === 'text') {
    const od = measureTextBox(it.text, it.fontSize || 24), nf = Math.max(10, Math.min(240, (it.fontSize || 24) * Math.max(0.2, (Math.abs(sx) + Math.abs(sy)) * 0.5))), nd = measureTextBox(it.text, nf);
    const s = { ...it, x: ax + (it.x + od.w * 0.5 - ax) * sx - nd.w * 0.5, y: ay + (it.y + od.h * 0.5 - ay) * sy - nd.h * 0.5, fontSize: nf, flipX: sx < 0 ? !it.flipX : Boolean(it.flipX), flipY: sy < 0 ? !it.flipY : Boolean(it.flipY), pivot: nextPivot };
    s.bounds = computeBounds(s); return s;
  }
  const s = { ...it, points: it.points.map((p) => ({ ...p, x: ax + (p.x - ax) * sx, y: ay + (p.y - ay) * sy })), pivot: nextPivot }; s.bounds = computeBounds(s); return s;
}

export function rotateItem(it, px, py, da) {
  const cos = Math.cos(da), sin = Math.sin(da);
  const rotPt = (pt) => { const dx = pt.x - px, dy = pt.y - py; return { x: px + dx * cos - dy * sin, y: py + dx * sin + dy * cos }; };
  const nextPivot = it.pivot ? rotPt(it.pivot) : undefined;
  if (it.type === 'resistor') { const r = { ...it, p1: rotPt(it.p1), p2: rotPt(it.p2), pivot: nextPivot }; r.bounds = computeBounds(r); return r; }
  if (isBoxType(it)) { const d = it.type === 'text' ? measureTextBox(it.text, it.fontSize || 24) : { w: it.w, h: it.h }, dx = it.x + d.w * 0.5 - px, dy = it.y + d.h * 0.5 - py, r = { ...it, x: px + dx * cos - dy * sin - d.w * 0.5, y: py + dx * sin + dy * cos - d.h * 0.5, rotation: (it.rotation || 0) + da, pivot: nextPivot }; r.bounds = computeBounds(r); return r; }
  const r = { ...it, points: it.points.map((p) => ({ ...p, ...rotPt(p) })), pivot: nextPivot }; r.bounds = computeBounds(r); return r;
}

export function samplePolyline(v, steps = 18) {
  const out = []; for (let i = 0; i < v.length - 1; i++) for (let s = 0; s < steps; s++) { const t = s / steps; out.push({ x: v[i].x + (v[i + 1].x - v[i].x) * t, y: v[i].y + (v[i + 1].y - v[i].y) * t, p: 0.56 }); }
  out.push({ x: v[v.length - 1].x, y: v[v.length - 1].y, p: 0.56 }); return out;
}

export function buildShapePoints(mode, st, en, shift = false) {
  let dx = en.x - st.x, dy = en.y - st.y;
  if (mode === 'rect') { if (shift) { const s = Math.max(Math.abs(dx), Math.abs(dy)); dx = (dx < 0 ? -1 : 1) * s; dy = (dy < 0 ? -1 : 1) * s; } const x1 = Math.min(st.x, st.x + dx), x2 = Math.max(st.x, st.x + dx), y1 = Math.min(st.y, st.y + dy), y2 = Math.max(st.y, st.y + dy); return samplePolyline([{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }, { x: x1, y: y1 }], 18); }
  if (mode === 'circle') { if (shift) { const s = Math.max(Math.abs(dx), Math.abs(dy)); dx = (dx < 0 ? -1 : 1) * s; dy = (dy < 0 ? -1 : 1) * s; } const cx = st.x + dx * 0.5, cy = st.y + dy * 0.5, rx = Math.max(1, Math.abs(dx) * 0.5), ry = Math.max(1, Math.abs(dy) * 0.5); return Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2; return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, p: 0.56 }; }); }
  if (mode === 'arrow') {
    let tx = en.x, ty = en.y; const rawL = Math.hypot(tx - st.x, ty - st.y); if (rawL < 2) return [{ x: st.x, y: st.y, p: 0.56 }, { x: tx, y: ty, p: 0.56 }];
    if (shift) { const sn = Math.PI / 12, a = Math.round(Math.atan2(ty - st.y, tx - st.x) / sn) * sn; tx = st.x + Math.cos(a) * rawL; ty = st.y + Math.sin(a) * rawL; }
    const fl = Math.hypot(tx - st.x, ty - st.y) || 1, ux = (tx - st.x) / fl, uy = (ty - st.y) / fl, hl = Math.max(14, Math.min(44, fl * 0.18)), ws = hl * 0.52, tip = { x: tx, y: ty };
    return samplePolyline([st, tip, { x: tx - ux * hl - uy * ws, y: ty - uy * hl + ux * ws }, tip, { x: tx - ux * hl + uy * ws, y: ty - uy * hl - ux * ws }], 18);
  }
  return [{ x: st.x, y: st.y, p: 0.56 }, { x: en.x, y: en.y, p: 0.56 }];
}

export function rdpSimplify(pts, eps) {
  if (pts.length <= 2) return pts; let md = 0, mi = 0; const f = pts[0], l = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) { const d = distToSegmentSq(pts[i].x, pts[i].y, f.x, f.y, l.x, l.y); if (d > md) { md = d; mi = i; } }
  return Math.sqrt(md) > eps ? rdpSimplify(pts.slice(0, mi + 1), eps).slice(0, -1).concat(rdpSimplify(pts.slice(mi), eps)) : [f, l];
}

export function recognizeHeldShape(pts) {
  if (!pts || pts.length < 8) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, pathLen = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y; if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y; if (i > 0) pathLen += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); }
  const w = maxX - minX, h = maxY - minY, diag = Math.hypot(w, h); if (diag < 18 || pathLen < 20) return null;
  const f = pts[0], l = pts[pts.length - 1], chord = Math.hypot(l.x - f.x, l.y - f.y);
  if (chord > 16 && chord / pathLen > 0.89) {
    let md = 0; for (let i = 1; i < pts.length - 1; i++) md = Math.max(md, distToSegmentSq(pts[i].x, pts[i].y, f.x, f.y, l.x, l.y));
    if (Math.sqrt(md) < Math.max(10, chord * 0.08)) {
      let x2 = l.x, y2 = l.y; const a = Math.abs(Math.atan2(y2 - f.y, x2 - f.x)), sr = (6 * Math.PI) / 180;
      if (a < sr || Math.abs(a - Math.PI) < sr) y2 = f.y; else if (Math.abs(a - Math.PI / 2) < sr) x2 = f.x;
      return { label: 'Line', points: samplePolyline([f, { x: x2, y: y2 }], 28) };
    }
  }
  let tipIdx = 0, maxD = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - f.x, pts[i].y - f.y); if (d > maxD) { maxD = d; tipIdx = i; } }
  if (tipIdx >= 4 && tipIdx <= pts.length - 3 && maxD > 28 && chord > maxD * 0.45) {
    const tip = pts[tipIdx]; let preL = 0, postL = 0, maxHR = 0, back = false;
    for (let i = 1; i <= tipIdx; i++) preL += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const uxR = (tip.x - f.x) / maxD, uyR = (tip.y - f.y) / maxD;
    for (let i = tipIdx + 1; i < pts.length; i++) { postL += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); maxHR = Math.max(maxHR, Math.hypot(pts[i].x - tip.x, pts[i].y - tip.y)); if ((pts[i].x - tip.x) * -uxR + (pts[i].y - tip.y) * -uyR > Math.max(6, maxD * 0.05)) back = true; }
    if (maxD / Math.max(1, preL) > 0.85 && back && postL >= Math.max(12, maxD * 0.08) && maxHR >= Math.max(8, maxD * 0.06) && maxHR <= maxD * 0.55) {
      let tx = tip.x, ty = tip.y; const a = Math.abs(Math.atan2(ty - f.y, tx - f.x)), sr = (6 * Math.PI) / 180;
      if (a < sr || Math.abs(a - Math.PI) < sr) ty = f.y; else if (Math.abs(a - Math.PI / 2) < sr) tx = f.x;
      const fl = Math.hypot(tx - f.x, ty - f.y) || 1, ux = (tx - f.x) / fl, uy = (ty - f.y) / fl, hl = Math.max(14, Math.min(46, Math.max(maxHR * 0.9, fl * 0.16))), ws = hl * 0.52, tp = { x: tx, y: ty };
      return { label: 'Arrow', points: samplePolyline([f, tp, { x: tx - ux * hl - uy * ws, y: ty - uy * hl + ux * ws }, tp, { x: tx - ux * hl + uy * ws, y: ty - uy * hl - ux * ws }], 18) };
    }
  }
  const isClosed = chord < Math.max(32, diag * 0.28) && pathLen > diag * 1.75;
  if (isClosed && w > 12 && h > 12) {
    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, rx = w * 0.5, ry = h * 0.5; let radE = 0, rectE = 0;
    for (const p of pts) { radE += Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1); rectE += Math.min(Math.abs(p.x - minX), Math.abs(p.x - maxX), Math.abs(p.y - minY), Math.abs(p.y - maxY)); }
    const mRad = radE / pts.length, mRect = rectE / pts.length / Math.min(w, h), cTh = Math.min(w, h) * 0.17; let cHit = 0;
    for (const bc of [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }]) if (pts.some((p) => Math.hypot(p.x - bc.x, p.y - bc.y) <= cTh)) cHit++;
    const verts = rdpSimplify(pts, Math.max(6, diag * 0.068)).slice();
    if (verts.length > 2 && Math.hypot(verts[0].x - verts[verts.length - 1].x, verts[0].y - verts[verts.length - 1].y) < Math.max(20, diag * 0.22)) verts.pop();
    if (mRad < 0.24 && (cHit <= 1 || (cHit === 2 && mRad < mRect * 1.25))) {
      const isC = w / h >= 0.76 && w / h <= 1.32, fRx = isC ? (rx + ry) * 0.5 : rx, fRy = isC ? (rx + ry) * 0.5 : ry;
      return { label: isC ? 'Circle' : 'Ellipse', ellipseMarkers: true, points: Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2; return { x: cx + Math.cos(a) * fRx, y: cy + Math.sin(a) * fRy, p: 0.56 }; }), closed: true };
    }
    if (verts.length === 3) return { label: 'Triangle', points: samplePolyline([verts[0], verts[1], verts[2], verts[0]], 20), closed: true };
    if (cHit >= 3 || (verts.length === 4 && mRect < 0.12)) {
      const isSq = w / h >= 0.82 && w / h <= 1.22; let left = minX, right = maxX, top = minY, bottom = maxY;
      if (isSq) { const s = (w + h) * 0.5; left = cx - s * 0.5; right = cx + s * 0.5; top = cy - s * 0.5; bottom = cy + s * 0.5; }
      return { label: isSq ? 'Square' : 'Rectangle', points: samplePolyline([{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }, { x: left, y: top }], 18), closed: true };
    }
    if (verts.length >= 3 && verts.length <= 6) return { label: 'Polygon', points: samplePolyline([...verts, verts[0]], 16), closed: true };
  }
  if (!isClosed && w > 18 && h > 18) {
    const sU = rdpSimplify(pts, Math.max(8, diag * 0.08));
    if (f.x - minX < w * 0.3 && f.y - minY < h * 0.35 && maxX - l.x < w * 0.3 && l.y - minY < h * 0.35 && Math.abs(f.y - l.y) < h * 0.38 && sU.length >= 4 && sU.length <= 6 && pts.some((p) => p.x - minX < w * 0.25 && maxY - p.y < h * 0.25) && pts.some((p) => maxX - p.x < w * 0.25 && maxY - p.y < h * 0.25)) {
      const ty = (f.y + l.y) * 0.5; return { label: 'Container', points: samplePolyline([{ x: minX, y: ty }, { x: minX, y: maxY }, { x: maxX, y: maxY }, { x: maxX, y: ty }], 20) };
    }
  }
  if (!isClosed && chord > 14) {
    const cp = rdpSimplify(pts, Math.max(10, diag * 0.075));
    if (cp.length >= 3 && cp.length <= 8) {
      const sm = [], pad = [cp[0], ...cp, cp[cp.length - 1]], segs = pad.length - 3;
      for (let s = 0; s < segs; s++) {
        const [p0, p1, p2, p3] = [pad[s], pad[s + 1], pad[s + 2], pad[s + 3]], sub = Math.max(6, Math.round(48 / segs));
        for (let k = 0; k < sub; k++) { const t = k / sub, t2 = t * t, t3 = t2 * t; sm.push({ x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3), y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3), p: 0.55 }); }
      }
      sm.push({ x: l.x, y: l.y, p: 0.55 }); return { label: 'Curve', points: sm };
    }
  }
  return null;
}
