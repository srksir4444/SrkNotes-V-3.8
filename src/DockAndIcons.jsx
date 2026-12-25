import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const DockSpringContext = createContext(null);

export function MacDock({ children, uiDropShadow, position = 'top', reserveTopRightClock = false, magnifyEnabled = true }) {
  const containerRef = useRef(null), scrollRef = useRef(null), itemsMapRef = useRef(new Map()), pointerRef = useRef({ x: -9999, y: -9999, active: false }), rafRef = useRef(null);
  const dragScrollRef = useRef(null), suppressClickUntilRef = useRef(0);
  const [isTouchDevice, setIsTouchDevice] = useState(false), [fitScale, setFitScale] = useState(1), [needsHScroll, setNeedsHScroll] = useState(false);
  const isVertical = position === 'left' || position === 'right';

  useEffect(() => {
    const check = () => {
      setIsTouchDevice(typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches);
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900, vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      setFitScale(isVertical ? Math.max(0.48, Math.min(1, (vh - 36) / 560)) : Math.max(0.48, Math.min(1, (vw - (reserveTopRightClock ? 190 : 36)) / 1040)));
      if (!isVertical && scrollRef.current) {
        setNeedsHScroll(scrollRef.current.scrollWidth > scrollRef.current.clientWidth + 2);
      } else {
        setNeedsHScroll(false);
      }
    };
    check();
    const raf = requestAnimationFrame(check);
    window.addEventListener('resize', check);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', check); };
  }, [isVertical, reserveTopRightClock]);

  const registerItem = useCallback((id, el, baseWidth, baseHeight) => {
    if (!el) { itemsMapRef.current.delete(id); return; }
    const ex = itemsMapRef.current.get(id);
    itemsMapRef.current.set(id, { el, baseW: baseWidth, baseH: baseHeight, scale: ex ? ex.scale : 1, vel: ex ? ex.vel : 0 });
  }, []);

  useEffect(() => {
    const bm = isVertical ? 0 : Math.max(0.5, 2 * fitScale);
    if (isTouchDevice || !magnifyEnabled) {
      itemsMapRef.current.forEach((it) => {
        it.scale = 1; it.vel = 0; it.el.style.width = `${it.baseW}px`; it.el.style.height = `${it.baseH}px`;
        it.el.style.transform = ''; it.el.style.zIndex = '';
        it.el.style.marginLeft = `${bm}px`; it.el.style.marginRight = `${bm}px`;
        it.el.style.marginTop = '0px'; it.el.style.marginBottom = '0px';
      });
      return;
    }
    const STIFF = 350, DAMP = 28, MASS = 0.5, RAD = 85 * Math.max(0.75, fitScale), CROSS = isVertical ? 72 : 58, MAX_S = isVertical ? 1.8 : fitScale < 0.85 ? 1.75 : 2.15;
    let lastTime = performance.now();
    const step = (now) => {
      rafRef.current = requestAnimationFrame(step);
      const dt = Math.min(0.032, (now - lastTime) / 1000); lastTime = now;
      const { x: px, y: py, active } = pointerRef.current;
      const cd = active ? (position === 'top' ? py : position === 'bottom' ? window.innerHeight - py : position === 'left' ? px : window.innerWidth - px) : 9999;
      const cc = active && cd >= 0 && cd <= CROSS ? Math.max(0, Math.min(1, Math.cos(((Math.max(0, cd - 12) / Math.max(1, CROSS - 12)) * Math.PI) / 2))) : 0;
      itemsMapRef.current.forEach((it) => {
        let tgt = 1;
        if (cc > 0.005) {
          const r = it.el.getBoundingClientRect();
          const d = isVertical ? Math.hypot(px - (r.left + r.width * 0.5), py - (r.top + r.height * 0.5)) : Math.abs(px - (r.left + r.width * 0.5));
          if (d < RAD) tgt = 1 + (MAX_S - 1) * 0.5 * (1 + Math.cos((d / RAD) * Math.PI)) * cc;
        }
        it.vel += ((-STIFF * (it.scale - tgt) - DAMP * it.vel) / MASS) * dt; it.scale += it.vel * dt;
        if (Math.abs(it.scale - tgt) < 0.001 && Math.abs(it.vel) < 0.001) { it.scale = tgt; it.vel = 0; }
        const s = Math.max(1, it.scale);
        if (isVertical) {
          it.el.style.width = `${it.baseW}px`; it.el.style.height = `${it.baseH}px`; it.el.style.margin = '0px';
          it.el.style.transform = s > 1.002 ? `scale(${s.toFixed(3)})` : '';
          it.el.style.zIndex = s > 1.05 ? String(Math.round(s * 20)) : '';
        } else {
          it.el.style.transform = ''; it.el.style.zIndex = '';
          it.el.style.width = `${(it.baseW * s).toFixed(2)}px`; it.el.style.height = `${(it.baseH * s).toFixed(2)}px`;
          const ex = Number(((s - 1) * 4 * fitScale).toFixed(2));
          it.el.style.marginLeft = `${(bm + ex).toFixed(2)}px`; it.el.style.marginRight = `${(bm + ex).toFixed(2)}px`;
          it.el.style.marginTop = '0px'; it.el.style.marginBottom = '0px';
        }
      });
    };
    const onMove = (e) => { if (e.pointerType !== 'touch') pointerRef.current = { x: e.clientX, y: e.clientY, active: true }; };
    const onLeave = () => { pointerRef.current.active = false; };
    window.addEventListener('pointermove', onMove, { passive: true }); document.addEventListener('mouseleave', onLeave); rafRef.current = requestAnimationFrame(step);
    return () => { window.removeEventListener('pointermove', onMove); document.removeEventListener('mouseleave', onLeave); if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [isTouchDevice, magnifyEnabled, position, isVertical, fitScale]);

  useEffect(() => {
    const onDocMove = (e) => {
      const d = dragScrollRef.current, el = scrollRef.current;
      if (!d || !el) return;
      const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
      if (!d.moved && Math.hypot(dx, dy) > 6) d.moved = true;
      if (d.moved) { if (isVertical) el.scrollTop = d.startScroll - dy; else el.scrollLeft = d.startScroll - dx; }
    };
    const onDocUp = () => {
      if (dragScrollRef.current?.moved) suppressClickUntilRef.current = performance.now() + 180;
      dragScrollRef.current = null;
    };
    window.addEventListener('pointermove', onDocMove, { passive: true });
    window.addEventListener('pointerup', onDocUp);
    window.addEventListener('pointercancel', onDocUp);
    return () => { window.removeEventListener('pointermove', onDocMove); window.removeEventListener('pointerup', onDocUp); window.removeEventListener('pointercancel', onDocUp); };
  }, [isVertical]);

  const outer = position === 'top'
    ? `fixed top-2 left-0 right-0 z-30 flex justify-center pointer-events-none ${reserveTopRightClock ? 'pl-16 pr-24' : 'px-4'}`
    : position === 'bottom' ? 'fixed bottom-2 left-0 right-0 z-30 flex justify-center pointer-events-none px-4'
    : position === 'right' ? 'fixed right-2 top-0 bottom-0 z-30 flex items-center pointer-events-none py-4'
    : 'fixed left-2 top-0 bottom-0 z-30 flex items-center pointer-events-none py-4';
  const inner = isVertical
    ? 'pointer-events-auto grid grid-cols-2 gap-x-1.5 gap-y-1 py-1.5 px-2 -mx-1 justify-items-center items-center max-h-[92dvh] overflow-y-auto'
    : position === 'bottom'
    ? `pointer-events-auto flex flex-row flex-nowrap pt-2 pb-1 -mt-1 px-1.5 max-w-full ${needsHScroll ? 'overflow-x-auto' : 'overflow-visible'} items-end`
    : `pointer-events-auto flex flex-row flex-nowrap pt-1 pb-2 -mb-1 px-1.5 max-w-full ${needsHScroll ? 'overflow-x-auto' : 'overflow-visible'} items-start`;

  return (
    <DockSpringContext.Provider value={{ registerItem, isTouchDevice, position, isVertical, fitScale }}>
      <div ref={containerRef} className={outer} style={{ filter: uiDropShadow }}>
        <div
          ref={scrollRef}
          className={`${inner} srk-no-scrollbar`}
          style={{ scrollbarWidth: 'none' }}
          onWheel={(e) => {
            if (!isVertical && scrollRef.current && scrollRef.current.scrollWidth > scrollRef.current.clientWidth + 2) {
              scrollRef.current.scrollLeft += e.deltaY || e.deltaX;
              e.preventDefault();
            }
          }}
          onPointerDown={(e) => {
            const el = scrollRef.current;
            if (!el) return;
            dragScrollRef.current = { startX: e.clientX, startY: e.clientY, startScroll: isVertical ? el.scrollTop : el.scrollLeft, moved: false };
          }}
          onClickCapture={(e) => {
            if (performance.now() < suppressClickUntilRef.current) { e.stopPropagation(); e.preventDefault(); }
          }}
        >
          {children}
        </div>
      </div>
    </DockSpringContext.Provider>
  );
}

export function MacDockItem({ id, onClick, onDoubleClick, onHoverEnter, onHoverLeave, buttonRef, suppressTooltip = false, active = false, disabled = false, label, shortcut, isDark, iconColor, accentDotColor, baseWidth = 26, baseHeight = 26, children }) {
  const dock = useContext(DockSpringContext), btnRef = useRef(null), [hovered, setHovered] = useState(false);
  const pos = dock?.position || 'top', isV = dock?.isVertical || false, sc = dock?.fitScale ?? 1;
  const w = isV ? Math.max(12, Math.round(Math.min(baseWidth, baseWidth > 28 ? 30 : 22) * sc)) : Math.max(12, Math.round(baseWidth * sc));
  const h = isV ? Math.max(12, Math.round(Math.min(baseHeight, 22) * sc)) : Math.max(12, Math.round(baseHeight * sc));
  const mx = isV ? 0 : Math.max(0.5, 2 * sc);
  useEffect(() => { if (dock && btnRef.current) dock.registerItem(id, btnRef.current, w, h); return () => { if (dock) dock.registerItem(id, null, w, h); }; }, [dock, id, w, h]);
  const setRefs = useCallback((el) => { btnRef.current = el; if (buttonRef) buttonRef.current = el; }, [buttonRef]);
  const col = iconColor || (isDark ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.85)'), dot = accentDotColor || col;
  const orig = pos === 'top' ? 'top center' : pos === 'bottom' ? 'bottom center' : pos === 'right' ? 'right center' : 'left center';
  const dotCls = pos === 'top' ? '-bottom-1.5 left-1/2 -translate-x-1/2' : pos === 'bottom' ? '-top-1.5 left-1/2 -translate-x-1/2' : pos === 'right' ? '-left-1.5 top-1/2 -translate-y-1/2' : '-right-1.5 top-1/2 -translate-y-1/2';
  const tipCls = pos === 'top' ? 'top-full mt-2.5 left-1/2 -translate-x-1/2' : pos === 'bottom' ? 'bottom-full mb-2.5 left-1/2 -translate-x-1/2' : pos === 'right' ? 'right-full mr-2.5 top-1/2 -translate-y-1/2' : 'left-full ml-2.5 top-1/2 -translate-y-1/2';
  return (
    <button ref={setRefs} type="button" disabled={disabled} onClick={onClick} onDoubleClick={onDoubleClick} onMouseEnter={(e) => { setHovered(true); onHoverEnter?.(e); }} onMouseLeave={(e) => { setHovered(false); onHoverLeave?.(e); }} aria-label={label} className={`relative shrink-0 flex items-center justify-center bg-transparent border-0 outline-none select-none ${disabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}`} style={{ width: `${w}px`, height: `${h}px`, marginLeft: `${mx}px`, marginRight: `${mx}px`, color: col, transformOrigin: orig, filter: active || hovered ? `drop-shadow(0 0 6px ${col}66)` : 'none' }}>
      <span className="w-[78%] h-[78%] flex items-center justify-center pointer-events-none">{children}</span>
      {active && <span className={`absolute ${dotCls} w-1 h-1 rounded-full pointer-events-none`} style={{ backgroundColor: dot, boxShadow: `0 0 6px ${dot}` }} />}
      {hovered && label && !suppressTooltip && !dock?.isTouchDevice && <span className={`pointer-events-none absolute ${tipCls} whitespace-nowrap px-2 py-0.5 rounded text-[11px] font-medium tracking-wide z-50 ${isDark ? 'bg-neutral-900/90 text-white' : 'bg-white/95 text-slate-900'}`} style={{ boxShadow: isDark ? '0 4px 12px rgba(0,0,0,0.45)' : '0 4px 12px rgba(15,23,42,0.14)' }}>{label}{shortcut ? <span className="ml-1.5 opacity-60 text-[10px]">{shortcut}</span> : null}</span>}
    </button>
  );
}

const SvgIcon = ({ sw = 1.7, sd, children }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={sd} className="w-full h-full">{children}</svg>;

export const Icons = {
  select: <SvgIcon><path d="M5 3l14 9-6.5 1.5L9.5 20 5 3z" /></SvgIcon>,
  hand: <SvgIcon sw={1.6}><path d="M18 11V6a2 2 0 0 0-4 0v4M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" /></SvgIcon>,
  draw: <SvgIcon><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5ZM15 5l4 4" /></SvgIcon>,
  pencil: <SvgIcon sw={1.6}><path d="M16.5 3.5l4 4L8 20l-5 1 1-5L16.5 3.5ZM13.5 6.5l4 4M4.5 15.5l4 4" /><path d="M11 9l-5 5" strokeDasharray="1.6 1.8" opacity="0.7" /></SvgIcon>,
  highlighter: <SvgIcon><path d="M9 11l-6 6v3h9l3-3M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" /></SvgIcon>,
  eraser: <SvgIcon><path d="M7 21h13M19.5 10.5 13 4a2.12 2.12 0 0 0-3 0L3.5 10.5a2.12 2.12 0 0 0 0 3L9 19h5l5.5-5.5a2.12 2.12 0 0 0 0-3ZM7 11l6 6" /></SvgIcon>,
  laser: <SvgIcon><circle cx="17" cy="7" r="2.2" fill="currentColor" /><path d="M4 20 15 9M17 2v1.5M22 7h-1.5M20.5 3.5l-1 1M20.5 10.5l-1-1" /></SvgIcon>,
  text: <SvgIcon sw={1.8}><path d="M5 6V4h14v2M12 4v16M9 20h6" /></SvgIcon>,
  arrow: <SvgIcon sw={1.8}><path d="M5 19L19 5M11 5h8v8" /></SvgIcon>,
  rect: <SvgIcon sw={1.8}><rect x="4" y="5" width="16" height="14" rx="2" /></SvgIcon>,
  circle: <SvgIcon sw={1.8}><ellipse cx="12" cy="12" rx="8.5" ry="7" /></SvgIcon>,
  insertSpace: <SvgIcon><path d="M4 12h16" strokeDasharray="2.5 2.5" /><path d="M12 3v5M9.5 5.5L12 3l2.5 2.5M12 21v-5M9.5 18.5L12 21l2.5-2.5" /></SvgIcon>,
  pagePrev: <SvgIcon sw={2}><path d="M15 18l-6-6 6-6" /></SvgIcon>,
  pageNext: <SvgIcon sw={2}><path d="M9 18l6-6-6-6" /></SvgIcon>,
  pageAdd: <SvgIcon sw={1.8}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 11v6M9 14h6" /></SvgIcon>,
  pages: <SvgIcon sw={1.6}><rect x="7" y="3" width="13" height="15" rx="2" /><path d="M4 7v12a2 2 0 0 0 2 2h10" /></SvgIcon>,
  hamburger: <SvgIcon sw={1.9}><path d="M4 6h16M4 12h16M4 18h16" /></SvgIcon>,
  dashDraw: <SvgIcon sw={2.4}><path d="M12 4.5c4.6-.4 7.8 3.2 7.5 7.5-.3 4.4-3.7 7.8-7.8 7.4-4.2-.4-7.4-3.6-7.2-7.6.2-4 3.4-7 7.5-7.3Z" /></SvgIcon>,
  dashDashed: <SvgIcon sw={2.2} sd="3.8 3.5"><circle cx="12" cy="12" r="7.5" /></SvgIcon>,
  dashDotted: <SvgIcon sw={2.4} sd="0.2 3.8"><circle cx="12" cy="12" r="7.5" /></SvgIcon>,
  dashSolid: <SvgIcon sw={2.1}><circle cx="12" cy="12" r="7.5" /></SvgIcon>,
  fillNone: <SvgIcon sw={1.6}><rect x="7" y="4.5" width="12" height="12" rx="1.8" opacity="0.55" /><rect x="4.5" y="7.5" width="12" height="12" rx="1.8" /></SvgIcon>,
  fillSemi: <SvgIcon sw={1.6}><rect x="7" y="4.5" width="12" height="12" rx="1.8" opacity="0.55" /><rect x="4.5" y="7.5" width="12" height="12" rx="1.8" fill="currentColor" fillOpacity="0.32" /></SvgIcon>,
  fillSolid: <SvgIcon sw={1.6}><rect x="7" y="4.5" width="12" height="12" rx="1.8" opacity="0.55" /><rect x="4.5" y="7.5" width="12" height="12" rx="1.8" fill="currentColor" fillOpacity="0.88" /></SvgIcon>,
  fillPattern: <SvgIcon sw={1.5}><rect x="7" y="4.5" width="12" height="12" rx="1.8" opacity="0.55" /><rect x="4.5" y="7.5" width="12" height="12" rx="1.8" /><path d="M5.5 14l6-6M7 18.5l8.5-8.5M11.5 18.5l4-4" strokeWidth="1.3" /></SvgIcon>,
  undo: <SvgIcon><path d="M9 14L4 9l5-5M20 20v-7a4 4 0 0 0-4-4H4" /></SvgIcon>,
  redo: <SvgIcon><path d="M15 14l5-5-5-5M4 20v-7a4 4 0 0 1 4-4h12" /></SvgIcon>,
  clear: <SvgIcon sw={1.6}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /></SvgIcon>,
  zoomOut: <SvgIcon><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5M8 11h6" /></SvgIcon>,
  zoomIn: <SvgIcon><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5M11 8v6M8 11h6" /></SvgIcon>,
  zoomFit: <SvgIcon><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></SvgIcon>,
  zoomFitSelected: <SvgIcon><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /><rect x="8.5" y="8.5" width="7" height="7" rx="1" strokeDasharray="2 1.5" /></SvgIcon>,
  grid: <SvgIcon sw={1.6}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></SvgIcon>,
  sun: <SvgIcon><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></SvgIcon>,
  moon: <SvgIcon><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></SvgIcon>,
  focus: <SvgIcon sw={1.6}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></SvgIcon>,
  dockTop: <SvgIcon sw={1.6}><rect x="3" y="3" width="18" height="18" rx="2.5" /><path d="M7 7h10" strokeWidth="2.6" /></SvgIcon>,
  dockRight: <SvgIcon sw={1.6}><rect x="3" y="3" width="18" height="18" rx="2.5" /><path d="M17 7v10" strokeWidth="2.6" /></SvgIcon>,
  dockBottom: <SvgIcon sw={1.6}><rect x="3" y="3" width="18" height="18" rx="2.5" /><path d="M7 17h10" strokeWidth="2.6" /></SvgIcon>,
  dockLeft: <SvgIcon sw={1.6}><rect x="3" y="3" width="18" height="18" rx="2.5" /><path d="M7 7v10" strokeWidth="2.6" /></SvgIcon>,
  importMedia: <SvgIcon><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></SvgIcon>,
  newFile: <SvgIcon><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 11v6M9 14h6" /></SvgIcon>,
  open: <SvgIcon><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" /></SvgIcon>,
  save: <SvgIcon><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8" /></SvgIcon>,
  exportPng: <SvgIcon sw={1.6}><rect x="3" y="3" width="18" height="18" rx="2.5" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></SvgIcon>,
  exportPdf: <SvgIcon sw={1.6}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 15h8M8 18h5" /></SvgIcon>,
  polygon: <SvgIcon sw={1.8}><polygon points="12 3 20 8.5 17 19 7 19 4 8.5" /></SvgIcon>,
  resistor: <SvgIcon sw={1.8}><path d="M2 12h4l1.5-4 2.5 8 2.5-8 2.5 8 1.5-4h5.5" /><circle cx="2.5" cy="12" r="1.4" fill="currentColor" /><circle cx="21.5" cy="12" r="1.4" fill="currentColor" /></SvgIcon>,
  cubeSimple: <SvgIcon sw={1.7}><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" opacity="0.7" /></SvgIcon>,
  cylinder: <SvgIcon sw={1.7}><ellipse cx="12" cy="6.5" rx="7" ry="3" /><path d="M5 6.5v11c0 1.66 3.13 3 7 3s7-1.34 7-3v-11" /><path d="M5 17.5c0-1.66 3.13-3 7-3s7 1.34 7 3" strokeDasharray="2 2" opacity="0.45" /></SvgIcon>,
  cubeXyz: <SvgIcon sw={1.7}><path d="M12 3v9m0 0l7 4m-7-4l-7 4" strokeWidth="2" /><path d="M12 3l7 4v9l-7 4-7-4V7l7-4z" opacity="0.4" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /></SvgIcon>,
  xyPlane: <SvgIcon sw={1.7}><path d="M5 17h12l4-10H9L5 17z" opacity="0.45" /><path d="M5 17h13M5 17l4-10" strokeWidth="2.1" /></SvgIcon>,
  assets: <SvgIcon sw={1.7}><path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z" /><circle cx="9.5" cy="12" r="1.5" /><path d="M18 17l-4-4-5 5" /></SvgIcon>,
  calculator: <SvgIcon sw={1.7}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" /></SvgIcon>,
  duplicate: <SvgIcon sw={1.7}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></SvgIcon>,
  group: <SvgIcon sw={1.7}><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /><path d="M14 5h5v5M10 19H5v-5" /></SvgIcon>,
  ungroup: <SvgIcon sw={1.7}><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /><path d="M14 5h2M19 8v2M5 14v2M8 19h2" strokeDasharray="1.5 1.5" /></SvgIcon>,
};
