import React, { useEffect } from 'react';

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export default function ToolSettingsPopover({
  openTool,
  anchorRect,
  dockPosition = 'top',
  isDark = true,
  strokeSize,
  onChangeStrokeSize,
  ghostStylusEnabled,
  onToggleGhostStylus,
  penTrailEnabled,
  onTogglePenTrail,
  penTrailThickness,
  onChangePenTrailThickness,
  penTrailLength,
  onChangePenTrailLength,
  laserMode,
  onChangeLaserMode,
  laserThickness,
  onChangeLaserThickness,
  laserDuration,
  onChangeLaserDuration,
  onClose,
}) {
  useEffect(() => {
    if (!openTool) return;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose?.(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [openTool, onClose]);

  if (!openTool) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const panelW = 228;
  const panelH = openTool === 'laser' ? 215 : openTool === 'draw' ? 235 : 155;
  const a = anchorRect || { left: vw * 0.5 - 12, right: vw * 0.5 + 12, top: 12, bottom: 38 };
  const cx = (a.left + a.right) * 0.5;
  const cy = (a.top + a.bottom) * 0.5;

  let panelStyle;
  if (dockPosition === 'bottom') panelStyle = { left: `${clamp(cx - panelW * 0.5, 12, vw - panelW - 12)}px`, bottom: `${clamp(vh - a.top + 12, 12, vh - panelH - 12)}px` };
  else if (dockPosition === 'left') panelStyle = { left: `${clamp(a.right + 12, 12, vw - panelW - 12)}px`, top: `${clamp(cy - panelH * 0.5, 12, vh - panelH - 12)}px` };
  else if (dockPosition === 'right') panelStyle = { right: `${clamp(vw - a.left + 12, 12, vw - panelW - 12)}px`, top: `${clamp(cy - panelH * 0.5, 12, vh - panelH - 12)}px` };
  else panelStyle = { left: `${clamp(cx - panelW * 0.5, 12, vw - panelW - 12)}px`, top: `${clamp(a.bottom + 12, 12, vh - panelH - 12)}px` };

  const title = openTool === 'draw' ? 'Pen Settings' : openTool === 'pencil' ? 'Pencil Settings' : 'Laser Settings';

  return (
    <>
      <div className="fixed inset-0 z-[35]" onPointerDown={(e) => { e.stopPropagation(); onClose?.(); }} />
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          ...panelStyle,
          width: `${panelW}px`,
          boxShadow: isDark ? '0 18px 46px rgba(0,0,0,0.68)' : '0 18px 46px rgba(15,23,42,0.18)',
        }}
        className={`fixed z-40 rounded-2xl border p-3 backdrop-blur-2xl backdrop-saturate-150 flex flex-col gap-2.5 select-none ${
          isDark ? 'bg-[#1c1c1e]/88 border-white/18 text-white' : 'bg-white/90 border-slate-900/14 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wide">{title}</span>
          <button type="button" onClick={onClose} className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${isDark ? 'hover:bg-white/12 text-white/70' : 'hover:bg-slate-200 text-slate-600'}`}>✕</button>
        </div>

        {(openTool === 'draw' || openTool === 'pencil') && (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="opacity-75">Stroke Size</span>
                <span className="font-semibold tabular-nums">{strokeSize}px</span>
              </div>
              <input
                type="range" min={1} max={24} step={0.5} value={strokeSize}
                onChange={(e) => onChangeStrokeSize(parseFloat(e.target.value))}
                className="w-full h-1.5 accent-sky-400 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={onToggleGhostStylus}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                ghostStylusEnabled
                  ? 'border-sky-400/60 bg-sky-500/15 text-sky-400'
                  : isDark ? 'border-white/12 bg-white/5 text-white/75' : 'border-slate-900/12 bg-slate-100 text-slate-700'
              }`}
            >
              <span>Ghost Stylus Shadow</span>
              <span className="font-bold">{ghostStylusEnabled ? 'ON' : 'OFF'}</span>
            </button>

            {openTool === 'draw' && (
              <div className="space-y-2 pt-1 border-t border-current/10">
                <button
                  type="button"
                  onClick={onTogglePenTrail}
                  className={`w-full flex items-center justify-between px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    penTrailEnabled
                      ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-400'
                      : isDark ? 'border-white/12 bg-white/5 text-white/75' : 'border-slate-900/12 bg-slate-100 text-slate-700'
                  }`}
                >
                  <span>Pen Hover Trail</span>
                  <span className="font-bold">{penTrailEnabled ? 'ON' : 'OFF'}</span>
                </button>
                {penTrailEnabled && (
                  <>
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[10px] opacity-75"><span>Trail Thickness</span><span>{penTrailThickness.toFixed(1)}x</span></div>
                      <input type="range" min={0.5} max={2.5} step={0.1} value={penTrailThickness} onChange={(e) => onChangePenTrailThickness(parseFloat(e.target.value))} className="w-full h-1 accent-emerald-400 cursor-pointer" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[10px] opacity-75"><span>Trail Length</span><span>{penTrailLength}ms</span></div>
                      <input type="range" min={200} max={1200} step={50} value={penTrailLength} onChange={(e) => onChangePenTrailLength(parseInt(e.target.value, 10))} className="w-full h-1 accent-emerald-400 cursor-pointer" />
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {openTool === 'laser' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onChangeLaserMode('trail')}
                className={`py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  laserMode === 'trail'
                    ? 'border-rose-400 bg-rose-500/20 text-rose-400'
                    : isDark ? 'border-white/12 bg-white/5 text-white/75' : 'border-slate-900/12 bg-slate-100 text-slate-700'
                }`}
              >
                Fade Trail
              </button>
              <button
                type="button"
                onClick={() => onChangeLaserMode('dot')}
                className={`py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  laserMode === 'dot'
                    ? 'border-rose-400 bg-rose-500/20 text-rose-400'
                    : isDark ? 'border-white/12 bg-white/5 text-white/75' : 'border-slate-900/12 bg-slate-100 text-slate-700'
                }`}
              >
                Spotlight Dot
              </button>
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between text-[10px] opacity-75"><span>Laser Thickness</span><span>{laserThickness}px</span></div>
              <input type="range" min={2} max={16} step={1} value={laserThickness} onChange={(e) => onChangeLaserThickness(parseInt(e.target.value, 10))} className="w-full h-1.5 accent-rose-400 cursor-pointer" />
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between text-[10px] opacity-75"><span>Trail Length / Fade</span><span>{(laserDuration / 1000).toFixed(1)}s</span></div>
              <input type="range" min={600} max={3600} step={100} value={laserDuration} onChange={(e) => onChangeLaserDuration(parseInt(e.target.value, 10))} className="w-full h-1.5 accent-rose-400 cursor-pointer" />
            </div>
          </>
        )}
      </div>
    </>
  );
}
