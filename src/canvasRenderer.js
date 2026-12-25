import React, { useEffect, useRef } from 'react';
import {
  CANVAS_THEMES,
  TEXT_FONT_FAMILY,
  getAdaptiveColor,
  isDarkTheme,
  isModelLivePlaying,
} from './whiteboardConstants';
import { getCombinedBounds, measureTextBox } from './canvasGeometry';
import { renderBackgroundModelFrame } from './Model3DViewer';

const hatchPatternCache = new Map();
const pencilPatternCache = new Map();

function getHatchPattern(ctx, hex) {
  if (hatchPatternCache.has(hex)) return hatchPatternCache.get(hex);
  const c = document.createElement('canvas'); c.width = 14; c.height = 14; const g = c.getContext('2d');
  g.strokeStyle = hex; g.globalAlpha = 0.36; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-2, 14); g.lineTo(14, -2); g.moveTo(0, 16); g.lineTo(16, 0); g.stroke();
  const p = ctx.createPattern(c, 'repeat'); hatchPatternCache.set(hex, p); return p;
}

function getPencilPattern(ctx, hex) {
  if (pencilPatternCache.has(hex)) return pencilPatternCache.get(hex);
  const sz = 28, c = document.createElement('canvas'); c.width = sz; c.height = sz; const g = c.getContext('2d'); g.fillStyle = hex;
  let sd = 1337; const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) { const r = rnd(); if (r > 0.24) { g.globalAlpha = 0.35 + (r - 0.24) * 0.85; g.fillRect(x, y, 1, 1); } }
  const p = ctx.createPattern(c, 'repeat'); pencilPatternCache.set(hex, p); return p;
}

function buildNaturalRibbon(pts, baseSize) {
  const n = pts.length; if (n < 2) return null; const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const curr = pts[i], prev = pts[Math.max(0, i - 1)], next = pts[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x, dy = next.y - prev.y; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const vel = Math.max(0.68, Math.min(1.18, 1.12 - (i > 0 ? Math.hypot(curr.x - prev.x, curr.y - prev.y) : 0) * 0.012)), press = 0.65 + (typeof curr.p === 'number' ? curr.p : 0.55) * 0.72;
    let taper = 1; const tLen = Math.min(6, Math.floor(n / 3));
    if (tLen > 0) { if (i < tLen) taper = 0.35 + 0.65 * (i / tLen); else if (i > n - 1 - tLen) taper = 0.35 + 0.65 * ((n - 1 - i) / tLen); }
    const r = Math.max(0.8, baseSize * 0.5 * vel * press * taper);
    left.push({ x: curr.x - dy * r, y: curr.y + dx * r }); right.push({ x: curr.x + dy * r, y: curr.y - dx * r });
  }
  return { left, right };
}

function drawCoordinateGrid(ctx, it, tid) {
  const w = Math.max(20, it.w), h = Math.max(20, it.h), hex = getAdaptiveColor(it.colorId, tid), axW = Math.max(2.4, (it.size || 4) * 0.7), grW = Math.max(1, axW * 0.35);
  const arr = Math.max(8, Math.min(18, Math.min(w, h) * 0.085)), tail = Math.min(14, Math.min(w, h) * 0.06);
  const left = -w * 0.5, right = w * 0.5, top = -h * 0.5, bottom = h * 0.5, ox = left + tail, oy = bottom - tail, qW = Math.max(10, right - arr * 1.15 - ox), qH = Math.max(10, oy - (top + arr * 1.15));
  const step = Math.max(10, Math.min(qW, qH) / Math.max(3, Math.min(10, Math.round(Math.min(qW, qH) / 42))));
  ctx.save(); ctx.translate(it.x + w * 0.5, it.y + h * 0.5); if (it.rotation) ctx.rotate(it.rotation);
  if (it.flipX || it.flipY) ctx.scale(it.flipX ? -1 : 1, it.flipY ? -1 : 1);
  ctx.strokeStyle = hex; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const nc = Math.floor(qW / step + 0.001), nr = Math.floor(qH / step + 0.001);
  ctx.lineWidth = grW; ctx.globalAlpha = 0.42; ctx.beginPath();
  for (let c = 1; c <= nc; c++) { const gx = ox + c * step; ctx.moveTo(gx, oy); ctx.lineTo(gx, oy - nr * step); }
  for (let r = 1; r <= nr; r++) { const gy = oy - r * step; ctx.moveTo(ox, gy); ctx.lineTo(ox + nc * step, gy); }
  ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = axW; ctx.beginPath();
  ctx.moveTo(ox, bottom); ctx.lineTo(ox, top); ctx.moveTo(left, oy); ctx.lineTo(right, oy);
  ctx.moveTo(ox - arr * 0.55, top + arr * 0.85); ctx.lineTo(ox, top); ctx.lineTo(ox + arr * 0.55, top + arr * 0.85);
  ctx.moveTo(right - arr * 0.85, oy - arr * 0.55); ctx.lineTo(right, oy); ctx.lineTo(right - arr * 0.85, oy + arr * 0.55);
  ctx.stroke(); ctx.restore();
}

function drawPerspectiveXYGrid(ctx, it, tid) {
  const w = Math.max(40, it.w), h = Math.max(40, it.h), dark = isDarkTheme(tid);
  const ox = -w * 0.44, oy = h * 0.38, ux = w * 0.72, uy = h * 0.08, vx = w * 0.24, vy = -h * 0.76, rows = 10, cols = 10;
  ctx.save(); ctx.translate(it.x + w * 0.5, it.y + h * 0.5); if (it.rotation) ctx.rotate(it.rotation);
  if (it.flipX || it.flipY) ctx.scale(it.flipX ? -1 : 1, it.flipY ? -1 : 1);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 1;
  for (let i = 1; i <= rows; i++) {
    const t = i / rows;
    ctx.strokeStyle = dark ? `rgba(255,255,255,${(0.45 - t * 0.22).toFixed(2)})` : `rgba(15,23,42,${(0.38 - t * 0.18).toFixed(2)})`;
    ctx.beginPath(); ctx.moveTo(ox + vx * t, oy + vy * t); ctx.lineTo(ox + vx * t + ux, oy + vy * t + uy); ctx.stroke();
  }
  for (let j = 1; j <= cols; j++) {
    const t = j / cols;
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.3)' : 'rgba(15,23,42,0.25)';
    ctx.beginPath(); ctx.moveTo(ox + ux * t, oy + uy * t); ctx.lineTo(ox + ux * t + vx, oy + uy * t + vy); ctx.stroke();
  }
  const drawAxisArrow = (dx, dy, color, label) => {
    const len = Math.hypot(dx, dy) || 1, nx = dx / len, ny = dy / len, head = Math.max(9, Math.min(15, len * 0.08));
    const tx = ox + dx, ty = oy + dy;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(2.6, (it.size || 4) * 0.65);
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.lineTo(tx - nx * head - ny * head * 0.45, ty - ny * head + nx * head * 0.45);
    ctx.lineTo(tx - nx * head + ny * head * 0.45, ty - ny * head - nx * head * 0.45);
    ctx.closePath(); ctx.fill();
    ctx.font = `700 ${Math.max(12, Math.round(Math.min(w, h) * 0.075))}px ${TEXT_FONT_FAMILY}`;
    ctx.fillText(label, tx + nx * 10, ty + ny * 10);
  };
  drawAxisArrow(ux * 1.05, uy * 1.05, '#FF3B30', 'X');
  drawAxisArrow(vx * 1.05, vy * 1.05, '#34C759', 'Y');
  ctx.fillStyle = dark ? '#ffffff' : '#0f172a';
  ctx.beginPath(); ctx.arc(ox, oy, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawResistor(ctx, it, tid) {
  const { p1, p2 } = it, dx = p2.x - p1.x, dy = p2.y - p1.y, L = Math.hypot(dx, dy);
  if (L < 2) return;
  const angle = Math.atan2(dy, dx), hex = getAdaptiveColor(it.colorId, tid), sw = it.size || 4;
  const coils = it.coilCount || 5, leadLen = Math.min(L * 0.24, Math.max(14, L * 0.2));
  const coilSpan = Math.max(4, L - leadLen * 2), amp = Math.min(18, Math.max(9, sw * 2.8, coilSpan * 0.14)), halfSegs = coils * 2;
  ctx.save(); ctx.translate(p1.x, p1.y); ctx.rotate(angle);
  ctx.strokeStyle = hex; ctx.fillStyle = hex; ctx.lineWidth = sw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(leadLen, 0);
  for (let i = 0; i < halfSegs; i++) ctx.lineTo(leadLen + ((i + 0.5) / halfSegs) * coilSpan, i % 2 === 0 ? -amp : amp);
  ctx.lineTo(L - leadLen, 0); ctx.lineTo(L, 0); ctx.stroke();
  const dotR = Math.max(4, sw * 1.35);
  ctx.beginPath(); ctx.arc(0, 0, dotR, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(L, 0, dotR, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawStroke(ctx, it, tid, imgCache, liveCtx = null) {
  if (it.type === 'coord-grid') { drawCoordinateGrid(ctx, it, tid); return; }
  if (it.type === 'xy-plane') { drawPerspectiveXYGrid(ctx, it, tid); return; }
  if (it.type === 'resistor') { drawResistor(ctx, it, tid); return; }
  if (it.type === 'image' || it.type === 'model3d') {
    ctx.save(); ctx.translate(it.x + it.w * 0.5, it.y + it.h * 0.5); if (it.rotation) ctx.rotate(it.rotation);
    if (it.flipX || it.flipY) ctx.scale(it.flipX ? -1 : 1, it.flipY ? -1 : 1);
    let drewLive = false;
    if (liveCtx && it.type === 'model3d' && isModelLivePlaying(it)) {
      const pxSize = Math.max(it.w, it.h) * (liveCtx.zoom || 1) * Math.min(window.devicePixelRatio || 1, 1.5);
      const liveCanvas = renderBackgroundModelFrame(it, getAdaptiveColor(it.colorId, tid), liveCtx.now, pxSize, liveCtx.onReady);
      if (liveCanvas) { ctx.drawImage(liveCanvas, -it.w * 0.5, -it.h * 0.5, it.w, it.h); drewLive = true; }
    }
    if (!drewLive) {
      const img = imgCache?.get(it.id);
      if (img && img.complete && img.naturalWidth > 0) ctx.drawImage(img, -it.w * 0.5, -it.h * 0.5, it.w, it.h);
      else { ctx.fillStyle = isDarkTheme(tid) ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'; ctx.fillRect(-it.w * 0.5, -it.h * 0.5, it.w, it.h); }
    }
    ctx.restore(); return;
  }
  if (it.type === 'text') {
    const fs = it.fontSize || 24, d = measureTextBox(it.text, fs); ctx.save(); ctx.translate(it.x + d.w * 0.5, it.y + d.h * 0.5); if (it.rotation) ctx.rotate(it.rotation);
    if (it.flipX || it.flipY) ctx.scale(it.flipX ? -1 : 1, it.flipY ? -1 : 1);
    ctx.font = `500 ${fs}px ${TEXT_FONT_FAMILY}`; ctx.fillStyle = getAdaptiveColor(it.colorId, tid); ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    for (let i = 0; i < d.lines.length; i++) ctx.fillText(d.lines[i], -d.w * 0.5 + 2, -d.h * 0.5 + i * d.lineHeight);
    ctx.restore(); return;
  }
  const pts = it.points; if (!pts || !pts.length) return;
  const isCavity = it.fill === 'cavity';
  if ((it.size ?? 4) <= 0 && !it.fill && !it.outlineColorId && !isCavity) return;
  const hex = getAdaptiveColor(it.colorId, tid);
  const tObj = CANVAS_THEMES[tid] || CANVAS_THEMES['dark-1'];
  if (it.type === 'pencil') {
    if ((it.size ?? 4) <= 0) return;
    const bs = Math.max(1.2, (it.size || 4) * 1.05), pat = getPencilPattern(ctx, hex); ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (pts.length === 1) { ctx.globalAlpha = 0.82; ctx.fillStyle = pat || hex; ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, bs * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return; }
    ctx.beginPath();
    if (it.closed && pts.length > 2) {
      ctx.moveTo((pts[pts.length - 1].x + pts[0].x) * 0.5, (pts[pts.length - 1].y + pts[0].y) * 0.5);
      for (let i = 0; i < pts.length; i++) { const nx = pts[(i + 1) % pts.length]; ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + nx.x) * 0.5, (pts[i].y + nx.y) * 0.5); }
      ctx.closePath();
    } else {
      ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) * 0.5, (pts[i].y + pts[i + 1].y) * 0.5); ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    }
    ctx.globalAlpha = 0.84; ctx.strokeStyle = pat || hex; ctx.lineWidth = bs; ctx.stroke(); ctx.globalAlpha = 0.3; ctx.strokeStyle = hex; ctx.lineWidth = Math.max(1, bs * 0.52); ctx.stroke(); ctx.restore(); return;
  }
  const isHL = it.type === 'highlighter', rawSize = it.size ?? 6, bs = isHL ? rawSize * 3.1 : rawSize, dash = it.dash || 'solid', fill = it.fill || 'none', closed = Boolean(it.closed);
  ctx.save(); ctx.globalAlpha = isHL ? 0.34 : 1; ctx.strokeStyle = hex; ctx.fillStyle = hex; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (!isHL && fill !== 'none' && pts.length > 2) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath();
    if (fill === 'cavity') { ctx.globalAlpha = 1; ctx.fillStyle = tObj.bg; ctx.fill(); }
    else if (fill === 'semi') { ctx.globalAlpha = 0.22; ctx.fillStyle = hex; ctx.fill(); }
    else if (fill === 'solid') { ctx.globalAlpha = 0.92; ctx.fillStyle = hex; ctx.fill(); }
    else if (fill === 'pattern') { ctx.globalAlpha = 1; const p = getHatchPattern(ctx, hex); if (p) { ctx.fillStyle = p; ctx.fill(); } }
    ctx.restore();
  }
  if (bs <= 0 && !it.outlineColorId && !isCavity) { ctx.restore(); return; }
  if (pts.length === 1) { ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, Math.max(0.5, bs * 0.5), 0, Math.PI * 2); ctx.fill(); ctx.restore(); return; }
  if (!isHL && dash === 'draw' && !closed && !it.straightVerts && pts.length >= 3) {
    const rib = buildNaturalRibbon(pts, bs);
    if (rib) {
      const { left, right } = rib; ctx.beginPath(); ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < left.length - 1; i++) ctx.quadraticCurveTo(left[i].x, left[i].y, (left[i].x + left[i + 1].x) * 0.5, (left[i].y + left[i + 1].y) * 0.5);
      ctx.lineTo(left[left.length - 1].x, left[left.length - 1].y); ctx.lineTo(right[right.length - 1].x, right[right.length - 1].y);
      for (let i = right.length - 2; i > 0; i--) ctx.quadraticCurveTo(right[i].x, right[i].y, (right[i].x + right[i - 1].x) * 0.5, (right[i].y + right[i - 1].y) * 0.5);
      ctx.lineTo(right[0].x, right[0].y); ctx.closePath(); ctx.fill(); ctx.restore(); return;
    }
  }
  const hasCustomOutline = !isHL && closed && Boolean(it.outlineColorId);
  const effLineW = hasCustomOutline ? (it.outlineWidth || Math.max(2, bs)) : (isCavity ? Math.max(2, bs) : bs);
  ctx.lineWidth = effLineW;
  const effStrokeHex = hasCustomOutline ? getAdaptiveColor(it.outlineColorId, tid) : hex;
  ctx.strokeStyle = effStrokeHex;
  if (!isHL) ctx.setLineDash(dash === 'dashed' ? [effLineW * 2.6, effLineW * 2.1] : dash === 'dotted' ? [0.1, effLineW * 2.0] : []);
  ctx.beginPath();
  if (it.straightVerts) {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (closed && pts.length > 2) ctx.closePath();
  } else if (closed && pts.length > 2) {
    ctx.moveTo((pts[pts.length - 1].x + pts[0].x) * 0.5, (pts[pts.length - 1].y + pts[0].y) * 0.5);
    for (let i = 0; i < pts.length; i++) { const nx = pts[(i + 1) % pts.length]; ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + nx.x) * 0.5, (pts[i].y + nx.y) * 0.5); }
    ctx.closePath();
  } else {
    ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) * 0.5, (pts[i].y + pts[i + 1].y) * 0.5); ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }
  ctx.stroke();

  if ((it.ellipseMarkers || it.shapeMode === 'circle') && pts.length === 72) {
    const cx = (pts[0].x + pts[36].x) * 0.5, cy = (pts[0].y + pts[36].y) * 0.5;
    const ux = pts[0].x - cx, uy = pts[0].y - cy, vx = pts[18].x - cx, vy = pts[18].y - cy;
    const a = Math.hypot(ux, uy), b = Math.hypot(vx, vy);
    const dotR = Math.max(2.2, Math.min(4.6, (effLineW || 4) * 0.62));
    ctx.setLineDash([]);
    ctx.fillStyle = effStrokeHex;
    ctx.globalAlpha = 0.88;
    ctx.beginPath(); ctx.arc(cx, cy, dotR, 0, Math.PI * 2); ctx.fill();
    if (Math.abs(a - b) / Math.max(a, b, 1) >= 0.035) {
      const majLen = Math.max(a, b), minLen = Math.min(a, b);
      const majorX = a >= b ? ux : vx, majorY = a >= b ? uy : vy;
      const cDist = Math.sqrt(Math.max(0, majLen * majLen - minLen * minLen));
      const mx = majorX / (majLen || 1), my = majorY / (majLen || 1);
      ctx.beginPath(); ctx.arc(cx + mx * cDist, cy + my * cDist, dotR, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx - mx * cDist, cy - my * cDist, dotR, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

export function drawGrid(ctx, cam, w, h, gm, tObj) {
  if (gm === 'none') return;
  let step = 32; while (step * cam.zoom < 14) step *= 2; while (step * cam.zoom > 84) step /= 2;
  const wl = -cam.x / cam.zoom, wt = -cam.y / cam.zoom, wr = wl + w / cam.zoom, wb = wt + h / cam.zoom, sx0 = Math.floor(wl / step) * step, sy0 = Math.floor(wt / step) * step;
  ctx.save();
  if (gm === 'dots') {
    ctx.fillStyle = tObj.gridDot;
    const isL = tObj.mode === 'light';
    const r = isL ? Math.max(1.5, Math.min(2.6, cam.zoom * 1.6)) : Math.max(1, Math.min(2, cam.zoom * 1.15));
    for (let wx = sx0; wx <= wr; wx += step) { const sx = wx * cam.zoom + cam.x; for (let wy = sy0; wy <= wb; wy += step) ctx.fillRect(sx - r * 0.5, wy * cam.zoom + cam.y - r * 0.5, r, r); }
  } else if (gm === 'lines') {
    const ms = step * 4; ctx.lineWidth = 1;
    for (let wx = sx0; wx <= wr; wx += step) { const sx = Math.round(wx * cam.zoom + cam.x) + 0.5; ctx.strokeStyle = Math.abs(wx % ms) < 0.001 ? tObj.gridMajorLine : tObj.gridLine; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke(); }
    for (let wy = sy0; wy <= wb; wy += step) { const sy = Math.round(wy * cam.zoom + cam.y) + 0.5; ctx.strokeStyle = Math.abs(wy % ms) < 0.001 ? tObj.gridMajorLine : tObj.gridLine; ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke(); }
  } else if (gm === 'horizontal') {
    const ms = step * 4; ctx.lineWidth = 1;
    for (let wy = sy0; wy <= wb; wy += step) { const sy = Math.round(wy * cam.zoom + cam.y) + 0.5; ctx.strokeStyle = Math.abs(wy % ms) < 0.001 ? tObj.gridMajorLine : tObj.gridLine; ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke(); }
  } else if (gm === 'notebook') {
    const headerWorldY = 230, marginWorldX = 360;
    const headerScreenY = headerWorldY * cam.zoom + cam.y;
    const marginScreenX = marginWorldX * cam.zoom + cam.x;
    ctx.lineWidth = 1;
    ctx.strokeStyle = tObj.gridLine;
    for (let wy = sy0; wy <= wb; wy += step) {
      const sy = Math.round(wy * cam.zoom + cam.y) + 0.5;
      if (sy < headerScreenY - 2) continue;
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
    }
    const redMain = tObj.mode === 'dark' ? 'rgba(248, 113, 113, 0.45)' : 'rgba(220, 38, 38, 0.50)';
    const redSub = tObj.mode === 'dark' ? 'rgba(248, 113, 113, 0.30)' : 'rgba(220, 38, 38, 0.32)';
    ctx.strokeStyle = redMain; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(marginScreenX, 0); ctx.lineTo(marginScreenX, h); ctx.stroke();
    ctx.strokeStyle = redSub; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(marginScreenX + 5, 0); ctx.lineTo(marginScreenX + 5, h); ctx.stroke();

    ctx.strokeStyle = redMain; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, headerScreenY); ctx.lineTo(w, headerScreenY); ctx.stroke();
    ctx.strokeStyle = redSub; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, headerScreenY - 5); ctx.lineTo(w, headerScreenY - 5); ctx.stroke();

    const bw = Math.max(90, 280 * cam.zoom), bh = Math.max(44, 126 * cam.zoom);
    const bx = marginScreenX - bw - Math.max(12, 20 * cam.zoom);
    const by = headerScreenY - bh - Math.max(10, 16 * cam.zoom);
    if (bx + bw > 0 && by + bh > 0) {
      ctx.strokeStyle = redMain; ctx.lineWidth = 1.3;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.beginPath(); ctx.moveTo(bx, by + bh * 0.5); ctx.lineTo(bx + bw, by + bh * 0.5); ctx.stroke();
      ctx.fillStyle = redMain;
      ctx.font = `600 ${Math.max(11, Math.round(18 * cam.zoom))}px ${TEXT_FONT_FAMILY}`;
      ctx.textBaseline = 'middle';
      ctx.fillText('Date:', bx + Math.max(8, 12 * cam.zoom), by + bh * 0.27);
      ctx.fillText('Page:', bx + Math.max(8, 12 * cam.zoom), by + bh * 0.77);
    }
  }
  ctx.restore();
}

export function drawGhostStylus(ctx, x, y, angleRad, kind, accentHex, isDark) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  const barrelLen = 216;
  const r = kind === 'pencil' ? 6.5 : kind === 'laser' ? 7 : 8.5;

  const fillGrad = ctx.createLinearGradient(0, 0, barrelLen, 0);
  fillGrad.addColorStop(0, isDark ? 'rgba(226,232,240,0.88)' : 'rgba(51,65,85,0.85)');
  fillGrad.addColorStop(0.45, isDark ? 'rgba(203,213,225,0.48)' : 'rgba(71,85,105,0.45)');
  fillGrad.addColorStop(1, isDark ? 'rgba(203,213,225,0)' : 'rgba(71,85,105,0)');

  const strokeGrad = ctx.createLinearGradient(0, 0, barrelLen, 0);
  strokeGrad.addColorStop(0, isDark ? 'rgba(255,255,255,0.72)' : 'rgba(15,23,42,0.65)');
  strokeGrad.addColorStop(0.55, isDark ? 'rgba(248,250,252,0.28)' : 'rgba(15,23,42,0.25)');
  strokeGrad.addColorStop(1, 'rgba(255,255,255,0)');

  ctx.shadowColor = isDark ? 'rgba(0,0,0,0.65)' : 'rgba(15,23,42,0.38)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 8;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(24, -r);
  ctx.lineTo(barrelLen, -r);
  ctx.arc(barrelLen, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(24, r);
  ctx.closePath();
  ctx.fillStyle = fillGrad;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = strokeGrad;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(24, -r + 0.6, 10, r * 2 - 1.2);

  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(9, -3.2);
  ctx.lineTo(9, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function PageThumbnail({ page, theme, imageCache }) {
  const cRef = useRef(null);
  useEffect(() => {
    const c = cRef.current; if (!c) return;
    const ctx = c.getContext('2d'), w = 136, h = 84, tObj = CANVAS_THEMES[theme] || CANVAS_THEMES['dark-1'];
    c.width = w; c.height = h; ctx.fillStyle = tObj.bg; ctx.fillRect(0, 0, w, h);
    const items = page.strokes || []; if (!items.length) return;
    const b = getCombinedBounds(items); if (!b) return;
    const sc = Math.min((w - 8) / Math.max(40, b.maxX - b.minX + 32), (h - 8) / Math.max(40, b.maxY - b.minY + 32));
    ctx.save(); ctx.translate(w * 0.5 - (b.minX + b.maxX) * 0.5 * sc, h * 0.5 - (b.minY + b.maxY) * 0.5 * sc); ctx.scale(sc, sc);
    for (const s of items) if (s.type === 'image' || s.type === 'model3d') drawStroke(ctx, s, theme, imageCache);
    for (const s of items) if (s.type === 'highlighter') drawStroke(ctx, s, theme, imageCache);
    for (const s of items) if (s.type !== 'image' && s.type !== 'model3d' && s.type !== 'highlighter') drawStroke(ctx, s, theme, imageCache);
    ctx.restore();
  }, [page, page.strokes, theme, imageCache]);
return React.createElement('canvas', { ref: cRef, className: 'w-full h-full block rounded' });}
