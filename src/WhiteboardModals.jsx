import React, { useRef } from 'react';
import {
  CANVAS_THEMES,
  GRID_ORDER,
  RADIAL_PIE_ITEMS,
  WATERMARK_DISABLED_KEY,
  WATERMARK_LOWER_CODES,
  getAdaptiveColor,
  getFolderHintFromPath,
} from './whiteboardConstants';
import { getCombinedBounds } from './canvasGeometry';
import { PageThumbnail } from './canvasRenderer';
import { Icons } from './DockAndIcons';

export class AppErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="w-screen h-screen bg-[#161616] text-white flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-sm font-semibold text-red-400">Whiteboard Error: {String(this.state.error?.message || this.state.error)}</div>
          <button type="button" onClick={() => this.setState({ error: null })} className="px-4 py-1.5 rounded bg-sky-500 text-xs font-semibold cursor-pointer">Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function RecentBoardPreview({ entry, isDark }) {
  const hint = entry.filePath ? getFolderHintFromPath(entry.filePath) : 'Local Drive File';
  const dt = entry.updatedAt ? new Date(entry.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
  return (
    <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center gap-1" style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)' }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={`w-6 h-6 sm:w-7 sm:h-7 ${isDark ? 'text-sky-400/80' : 'text-sky-600/80'}`}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13l2.5 2.5L16 10" /></svg>
      {hint && <span className={`text-[8px] sm:text-[9px] truncate max-w-full opacity-50 ${isDark ? 'text-white' : 'text-slate-700'}`}>{hint}</span>}
      {dt && <span className={`text-[8px] opacity-40 ${isDark ? 'text-white' : 'text-slate-700'}`}>{dt}</span>}
    </div>
  );
}

export function SelectionFloatingPill({
  selItems,
  cam,
  isDark,
  theme,
  swatchColors,
  outlineMenuOpen,
  setOutlineMenuOpen,
  onToggleLock,
  onGroup,
  onUngroup,
  onLayerOrder,
  onApplyStyle,
  onDuplicate,
  onDelete,
}) {
  const sb = getCombinedBounds(selItems);
  if (!sb) return null;
  const allLocked = selItems.every((s) => s.locked);
  const closedItems = selItems.filter((s) => s.type === 'draw' && s.closed);
  const hasClosedShape = closedItems.length > 0;
  const isAllCavity = hasClosedShape && closedItems.every((s) => s.fill === 'cavity');
  const hasGrouped = selItems.some((s) => Boolean(s.groupId));
  const uniqueGroups = new Set(selItems.map((s) => s.groupId).filter(Boolean));
  const canGroupNow = selItems.length >= 2 && !(uniqueGroups.size === 1 && selItems.every((s) => s.groupId));
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cx = ((sb.minX + sb.maxX) * 0.5) * cam.zoom + cam.x;
  const aboveRotY = sb.minY * cam.zoom + cam.y - 86;
  const belowBoxY = sb.maxY * cam.zoom + cam.y + 18;
  const pillLeft = Math.max(12, Math.min(vw - 410, cx - 190));
  const pillTop = aboveRotY >= 56 ? aboveRotY : Math.min(vh - 48, belowBoxY);
  const pillBtn = `px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer transition-colors flex items-center justify-center ${isDark ? 'hover:bg-white/15 text-white/90' : 'hover:bg-slate-900/10 text-slate-800'}`;

  return (
    <div onPointerDown={(e) => e.stopPropagation()} style={{ left: `${pillLeft}px`, top: `${pillTop}px` }} className="fixed z-[26] flex flex-col items-center gap-1">
      <div className={`flex items-center gap-0.5 px-1.5 py-1 rounded-xl border backdrop-blur-xl shadow-lg ${isDark ? 'bg-[#1c1c1e]/88 border-white/15 text-white' : 'bg-white/90 border-slate-900/12 text-slate-900'}`}>
        <button type="button" onClick={onToggleLock} className={`${pillBtn} ${allLocked ? 'text-amber-400' : 'text-sky-400'}`} title={allLocked ? 'Unlock Selected (Ctrl+L)' : 'Lock Selected (Ctrl+L)'}>
          {allLocked ? '🔓 Unlock' : '🔒 Lock'}
        </button>
        {!allLocked && (canGroupNow || hasGrouped) && (
          <>
            <span className="w-px h-3.5 bg-current opacity-20 mx-0.5" />
            {canGroupNow && <button type="button" onClick={onGroup} className={pillBtn} title="Group Selected (Ctrl+G)"><span className="w-3.5 h-3.5 block">{Icons.group}</span></button>}
            {hasGrouped && <button type="button" onClick={onUngroup} className={pillBtn} title="Ungroup Selected (Ctrl+Shift+G)"><span className="w-3.5 h-3.5 block">{Icons.ungroup}</span></button>}
          </>
        )}
        {!allLocked && (
          <>
            <span className="w-px h-3.5 bg-current opacity-20 mx-0.5" />
            <button type="button" onClick={() => onLayerOrder('front')} className={pillBtn} title="Bring to Front (Ctrl+])">⤒</button>
            <button type="button" onClick={() => onLayerOrder('forward')} className={pillBtn} title="Bring Forward (↑)">↑</button>
            <button type="button" onClick={() => onLayerOrder('backward')} className={pillBtn} title="Send Backward (↓)">↓</button>
            <button type="button" onClick={() => onLayerOrder('back')} className={pillBtn} title="Send to Back (Ctrl+[)">⤓</button>
          </>
        )}
        {!allLocked && hasClosedShape && (
          <>
            <span className="w-px h-3.5 bg-current opacity-20 mx-0.5" />
            <button
              type="button"
              onClick={() => onApplyStyle({ fill: isAllCavity ? 'none' : 'cavity' })}
              className={`${pillBtn} ${isAllCavity ? 'bg-amber-500/20 text-amber-400' : ''}`}
              title="Toggle Cavity (theme-adaptive background fill + outline)"
            >
              Cavity
            </button>
            <button type="button" onClick={() => setOutlineMenuOpen((p) => !p)} className={`${pillBtn} ${outlineMenuOpen ? 'text-sky-400' : ''}`} title="Outline Color, Width & Stroke Style">
              Outline
            </button>
          </>
        )}
        <span className="w-px h-3.5 bg-current opacity-20 mx-0.5" />
        <button type="button" onClick={onDuplicate} className={pillBtn} title="Duplicate Selected (Ctrl+D)"><span className="w-3.5 h-3.5 block">{Icons.duplicate}</span></button>
        <button type="button" onClick={onDelete} className="px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer text-red-500 hover:bg-red-500/20 transition-colors" title="Delete Selected (Del / Backspace)">🗑</button>
      </div>

      {outlineMenuOpen && hasClosedShape && (
        <div className={`flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border backdrop-blur-xl shadow-lg max-w-[360px] ${isDark ? 'bg-[#1c1c1e]/92 border-white/15 text-white' : 'bg-white/95 border-slate-900/12 text-slate-900'}`}>
          <button type="button" onClick={() => onApplyStyle({ outlineColorId: undefined })} className="px-1.5 py-0.5 rounded text-[10px] font-semibold hover:bg-white/15 cursor-pointer">Off</button>
          {['ink', swatchColors.yellow, swatchColors.green, swatchColors.pink, swatchColors.custom].map((cid, idx) => (
            <button key={idx} type="button" onClick={() => onApplyStyle({ outlineColorId: cid })} className="w-4 h-4 rounded-full border border-white/30 cursor-pointer hover:scale-110 transition-transform" style={{ backgroundColor: getAdaptiveColor(cid, theme) }} title="Set Outline Color" />
          ))}
          <span className="w-px h-3 bg-current opacity-20" />
          {[3, 6, 10].map((ow) => (
            <button key={ow} type="button" onClick={() => onApplyStyle({ outlineWidth: ow })} className="px-1.5 py-0.5 rounded text-[10px] font-semibold hover:bg-white/15 cursor-pointer">
              {ow === 3 ? 'Thin' : ow === 6 ? 'Med' : 'Bold'}
            </button>
          ))}
          <span className="w-px h-3 bg-current opacity-20" />
          {[{ id: 'solid', label: 'Solid' }, { id: 'dashed', label: 'Dashed' }, { id: 'dotted', label: 'Dotted' }].map((st) => (
            <button key={st.id} type="button" onClick={() => onApplyStyle({ dash: st.id })} className="px-1.5 py-0.5 rounded text-[10px] font-semibold hover:bg-white/15 cursor-pointer">
              {st.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PageOverviewPanel({
  isDark,
  dockPosition,
  pagesState,
  activePageIdx,
  sections,
  selectedPageIds,
  selectedPageIdsRef,
  lastClickedPageIdRef,
  visualOrderIds,
  panelDrag,
  setPanelDrag,
  suppressPageClickRef,
  sectionRenameStartRef,
  theme,
  imageCache,
  onClose,
  onSetSelectedPageIds,
  onDeletePagesByIds,
  onCreateSection,
  onAddBlankPage,
  onToggleSection,
  onRenameSectionLive,
  onCommitSectionRename,
  onDeleteSection,
  onMovePageToSection,
  onSwitchToPage,
  onDuplicatePage,
  onDeletePage,
}) {
  const renderPageCard = (p, globalIdx) => {
    const isAct = globalIdx === activePageIdx;
    const isMultiSel = selectedPageIds.has(p.id);
    const isBeingDragged = panelDrag?.active && panelDrag.kind === 'page' && panelDrag.id === p.id;
    const isDropOver = panelDrag?.active && panelDrag.kind === 'page' && panelDrag.target?.type === 'page' && panelDrag.target.id === p.id;
    return (
      <div
        key={p.id} data-drop-page-id={p.id}
        onPointerDown={(e) => {
          if (e.button !== 0 || e.target.closest('button, select, input')) return;
          e.stopPropagation();
          setPanelDrag({ kind: 'page', id: p.id, label: `${globalIdx + 1}. ${p.title || `Page ${globalIdx + 1}`}`, startX: e.clientX, startY: e.clientY, curX: e.clientX, curY: e.clientY, active: false, target: null });
        }}
        onClick={(e) => {
          if (performance.now() - suppressPageClickRef.current < 150) return;
          if (e.shiftKey && lastClickedPageIdRef.current) {
            const a = visualOrderIds.indexOf(lastClickedPageIdRef.current), b = visualOrderIds.indexOf(p.id);
            if (a !== -1 && b !== -1) {
              const lo = Math.min(a, b), hi = Math.max(a, b), nextSel = new Set(selectedPageIdsRef.current);
              for (let k = lo; k <= hi; k++) nextSel.add(visualOrderIds[k]);
              onSetSelectedPageIds(nextSel); return;
            }
          }
          if (e.ctrlKey || e.metaKey) {
            const nextSel = new Set(selectedPageIdsRef.current);
            if (nextSel.has(p.id)) nextSel.delete(p.id); else nextSel.add(p.id);
            onSetSelectedPageIds(nextSel); lastClickedPageIdRef.current = p.id; return;
          }
          onSetSelectedPageIds(new Set([p.id])); lastClickedPageIdRef.current = p.id; onSwitchToPage(globalIdx);
        }}
        className={`group relative rounded-xl border p-1.5 cursor-grab active:cursor-grabbing transition-all touch-none ${isBeingDragged ? 'opacity-40 scale-95' : ''} ${isDropOver ? 'border-amber-400 ring-2 ring-amber-400/70' : isMultiSel ? 'border-sky-400 ring-2 ring-sky-400/75 bg-sky-500/15' : isAct ? 'border-sky-400/80 ring-1 ring-sky-400/50 bg-sky-500/5' : isDark ? 'border-white/15 hover:border-white/35 bg-white/[0.06]' : 'border-slate-900/12 hover:border-slate-900/30 bg-white/55'}`}
      >
        <div className="w-full h-20 rounded-lg overflow-hidden border border-black/15 pointer-events-none"><PageThumbnail page={p} theme={theme} imageCache={imageCache} /></div>
        <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
          <span className="font-semibold truncate">{globalIdx + 1}. {p.title || `Page ${globalIdx + 1}`}</span>
          <div className="flex items-center gap-1 opacity-85">
            {sections.length > 0 && (
              <select value={p.sectionId || ''} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onChange={(e) => onMovePageToSection(p.id, e.target.value || null)} title="Assign to Section" className={`text-[9px] rounded px-1 py-0.5 outline-none cursor-pointer ${isDark ? 'bg-neutral-800/85 text-white/85' : 'bg-white/90 text-slate-700'}`}>
                <option value="">None</option>
                {sections.map((sec) => <option key={sec.id} value={sec.id}>{sec.name}</option>)}
              </select>
            )}
            <button type="button" title="Duplicate Page" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onDuplicatePage(globalIdx); }} className={`px-1 py-0.5 rounded text-[9px] cursor-pointer ${isDark ? 'hover:bg-white/15 text-sky-300' : 'hover:bg-slate-200/80 text-sky-700'}`}>Dup</button>
            <button type="button" title="Delete Page" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onDeletePage(globalIdx); }} className={`px-1 py-0.5 rounded text-[9px] cursor-pointer ${isDark ? 'hover:bg-red-500/30 text-red-300' : 'hover:bg-red-100/80 text-red-700'}`}>Del</button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed z-40 rounded-2xl border p-3 backdrop-blur-2xl backdrop-saturate-150 flex flex-col gap-2.5 ${isDark ? 'bg-[#1c1c1e]/68 border-white/20 text-white' : 'bg-white/68 border-white/75 text-slate-900'}`}
      style={{
        width: '328px', maxHeight: '72vh',
        top: dockPosition === 'bottom' ? 'auto' : '58px', bottom: dockPosition === 'bottom' ? '58px' : 'auto',
        right: dockPosition === 'right' ? '72px' : '16px', left: dockPosition === 'left' ? '72px' : 'auto',
        boxShadow: isDark ? 'inset 0 1px 0 rgba(255,255,255,0.18), 0 24px 60px rgba(0,0,0,0.68)' : 'inset 0 1px 0 rgba(255,255,255,0.85), 0 24px 60px rgba(15,23,42,0.18)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide">
          Pages ({pagesState.length})
          {selectedPageIds.size > 1 ? <span className="ml-1.5 text-[10px] text-sky-400">({selectedPageIds.size} sel)</span> : null}
        </span>
        <div className="flex items-center gap-1.5">
          {selectedPageIds.size > 0 && (
            <button type="button" onClick={() => onDeletePagesByIds(selectedPageIds)} title="Delete Selected Pages (Del / Backspace)" className={`px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer ${isDark ? 'bg-red-500/25 hover:bg-red-500/40 text-red-200' : 'bg-red-500/15 hover:bg-red-500/25 text-red-700'}`}>
              Del ({selectedPageIds.size})
            </button>
          )}
          <button type="button" onClick={onCreateSection} className={`px-2 py-1 rounded-lg text-[10px] font-medium cursor-pointer ${isDark ? 'bg-white/12 hover:bg-white/20 text-amber-300' : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-800'}`}>+ Section</button>
          <button type="button" onClick={onAddBlankPage} className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-sky-500 hover:bg-sky-400 text-white cursor-pointer">+ Page</button>
          <button type="button" onClick={onClose} className={`px-1.5 py-1 rounded-lg text-[10px] cursor-pointer ${isDark ? 'hover:bg-white/12 text-white/75' : 'hover:bg-slate-900/10 text-slate-600'}`}>✕</button>
        </div>
      </div>

      <div className="overflow-y-auto pr-0.5 space-y-2.5 flex-1">
        {sections.map((sec) => {
          const secPages = pagesState.map((p, idx) => ({ p, idx })).filter(({ p }) => p.sectionId === sec.id);
          const isSecDragging = panelDrag?.active && panelDrag.kind === 'section' && panelDrag.id === sec.id;
          const isSecDropTarget = panelDrag?.active && panelDrag.target?.type === 'section' && panelDrag.target.id === sec.id;
          return (
            <div key={sec.id} data-drop-section-id={sec.id} className={`rounded-xl border p-2 transition-all backdrop-blur-md ${isSecDragging ? 'opacity-45' : ''} ${isSecDropTarget ? 'border-amber-400 ring-2 ring-amber-400/60 bg-amber-500/12' : isDark ? 'border-white/14 bg-white/[0.06]' : 'border-slate-900/10 bg-white/45'}`}>
              <div className="flex items-center justify-between gap-1.5 mb-1.5">
                <span title="Drag to reorder section" onPointerDown={(e) => { if (e.button !== 0) return; e.stopPropagation(); setPanelDrag({ kind: 'section', id: sec.id, label: sec.name, startX: e.clientX, startY: e.clientY, curX: e.clientX, curY: e.clientY, active: false, target: null }); }} className="text-[12px] opacity-55 hover:opacity-100 cursor-grab active:cursor-grabbing select-none px-1 touch-none">⋮⋮</span>
                <button type="button" onClick={() => onToggleSection(sec.id)} className="text-[11px] opacity-75 cursor-pointer px-0.5">{sec.collapsed ? '▸' : '▾'}</button>
                <input value={sec.name} onFocus={() => { sectionRenameStartRef.current = { id: sec.id, name: sec.name }; }} onChange={(e) => onRenameSectionLive(sec.id, e.target.value)} onBlur={(e) => onCommitSectionRename(sec.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} className={`flex-1 min-w-0 bg-transparent text-[11px] font-semibold outline-none border-b border-transparent focus:border-sky-400 ${isDark ? 'text-amber-300' : 'text-amber-700'}`} />
                <span className="text-[9px] opacity-50">{secPages.length}</span>
                <button type="button" title="Remove Section (keeps pages)" onClick={() => onDeleteSection(sec.id)} className="text-[10px] opacity-55 hover:opacity-100 px-1 cursor-pointer">✕</button>
              </div>
              {!sec.collapsed && (secPages.length > 0 ? <div className="grid grid-cols-2 gap-1.5">{secPages.map(({ p, idx }) => renderPageCard(p, idx))}</div> : <div className="text-[10px] opacity-45 text-center py-2 border border-dashed rounded-lg border-current/20">Drop pages here</div>)}
            </div>
          );
        })}

        <div data-drop-ungrouped="true" className={`rounded-xl p-1.5 transition-all ${panelDrag?.active && panelDrag.target?.type === 'ungrouped' ? 'ring-2 ring-sky-400/70 bg-sky-500/10' : ''}`}>
          {sections.length > 0 && <div className="text-[10px] font-semibold opacity-60 mb-1.5 px-0.5">Ungrouped Pages</div>}
          {pagesState.some((p) => !p.sectionId || !sections.some((s) => s.id === p.sectionId)) ? (
            <div className="grid grid-cols-2 gap-1.5">{pagesState.map((p, idx) => (!p.sectionId || !sections.some((s) => s.id === p.sectionId) ? renderPageCard(p, idx) : null))}</div>
          ) : sections.length > 0 ? <div className="text-[10px] opacity-45 text-center py-2 border border-dashed rounded-lg border-current/20">Drop here to remove from section</div> : null}
        </div>
      </div>
      <div className="text-[9px] opacity-55 text-center">Shift+Click to multi-select • Del/Backspace to delete • Drag to reorder</div>
    </div>
  );
}

export function HamburgerMenu({
  open,
  anchor,
  dockPosition,
  isDark,
  canUndo,
  canRedo,
  gridMode,
  currentThemeObj,
  dockMagnifyEnabled,
  showDirtyDot,
  showClock,
  watermarkDisabled,
  onPanelEnter,
  onPanelLeave,
  onClose,
  onUndo,
  onRedo,
  onClearCanvas,
  onCycleGrid,
  onCycleTheme,
  onCycleDockPosition,
  onToggleDockMagnify,
  onFocusMode,
  onSpawnCalculator,
  onImportMedia,
  onRequestNewBoard,
  onOpenBoard,
  onSaveBoard,
  onExportPng,
  onExportPdf,
  onToggleDirtyDot,
  onToggleClock,
  onEnableWatermark,
  onOpenWatermarkPrompt,
}) {
  const scrollRef = useRef(null), dragScrollRef = useRef(null);
  const dockPosIcon = dockPosition === 'right' ? Icons.dockRight : dockPosition === 'bottom' ? Icons.dockBottom : dockPosition === 'left' ? Icons.dockLeft : Icons.dockTop;

  const getPanelStyle = () => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280, vh = typeof window !== 'undefined' ? window.innerHeight : 800, panelW = 242, panelH = Math.min(vh - 24, 540);
    const a = anchor || { left: vw - 48, right: vw - 16, top: 12, bottom: 40 };
    const base = { width: `${panelW}px`, maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto', transition: 'opacity 210ms cubic-bezier(0.22,1,0.36,1), transform 220ms cubic-bezier(0.22,1,0.36,1)', opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none' };
    if (dockPosition === 'bottom') return { ...base, left: `${Math.max(12, Math.min(vw - panelW - 12, a.right - panelW))}px`, bottom: `${Math.max(12, vh - a.top + 8)}px`, transformOrigin: 'bottom right', transform: open ? 'translateY(0) scaleY(1)' : 'translateY(12px) scaleY(0.86)' };
    if (dockPosition === 'left') return { ...base, left: `${Math.min(vw - panelW - 12, a.right + 10)}px`, top: `${Math.max(12, Math.min(vh - panelH - 12, a.bottom - panelH))}px`, transformOrigin: 'left bottom', transform: open ? 'translateX(0) scaleX(1)' : 'translateX(-12px) scaleX(0.86)' };
    if (dockPosition === 'right') return { ...base, right: `${Math.max(12, vw - a.left + 10)}px`, top: `${Math.max(12, Math.min(vh - panelH - 12, a.bottom - panelH))}px`, transformOrigin: 'right bottom', transform: open ? 'translateX(0) scaleX(1)' : 'translateX(12px) scaleX(0.86)' };
    return { ...base, left: `${Math.max(12, Math.min(vw - panelW - 12, a.right - panelW))}px`, top: `${Math.min(vh - panelH - 12, a.bottom + 8)}px`, transformOrigin: 'top right', transform: open ? 'translateY(0) scaleY(1)' : 'translateY(-12px) scaleY(0.86)' };
  };

  const rowCls = `w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${isDark ? 'hover:bg-white/10 text-white/90 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed' : 'hover:bg-slate-900/8 text-slate-800 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed'}`;
  const MenuBtn = ({ icon, color, label, shortcut, disabled, onClick }) => (
    <button type="button" disabled={disabled} onClick={onClick} className={rowCls}>
      <span className="flex items-center gap-2.5"><span className="w-4 h-4 shrink-0" style={{ color }}>{icon}</span><span>{label}</span></span>
      {shortcut ? <span className="text-[10px] opacity-55">{shortcut}</span> : null}
    </button>
  );

  return (
    <div
      ref={scrollRef}
      onMouseEnter={onPanelEnter} onMouseLeave={onPanelLeave}
      onPointerDown={(e) => {
        e.stopPropagation();
        const el = scrollRef.current;
        if (el) dragScrollRef.current = { startY: e.clientY, startScroll: el.scrollTop, moved: false };
      }}
      onPointerMove={(e) => {
        const d = dragScrollRef.current, el = scrollRef.current;
        if (!d || !el || (e.buttons & 1) === 0) return;
        const dy = e.clientY - d.startY;
        if (!d.moved && Math.abs(dy) > 6) d.moved = true;
        if (d.moved) el.scrollTop = d.startScroll - dy;
      }}
      onPointerUp={() => { dragScrollRef.current = null; }}
      className={`fixed z-40 rounded-xl border p-2 backdrop-blur-md srk-no-scrollbar ${isDark ? 'bg-[#1c1c1e]/95 border-white/12 text-white' : 'bg-white/95 border-slate-900/12 text-slate-900'}`}
      style={{ ...getPanelStyle(), scrollbarWidth: 'thin', boxShadow: isDark ? '0 16px 42px rgba(0,0,0,0.65)' : '0 16px 42px rgba(15,23,42,0.16)' }}
    >
      <div className="space-y-0.5">
        <MenuBtn icon={Icons.undo} color={isDark ? '#FBBF24' : '#D97706'} label="Undo" shortcut="Ctrl+Z" disabled={!canUndo} onClick={onUndo} />
        <MenuBtn icon={Icons.redo} color={isDark ? '#FBBF24' : '#D97706'} label="Redo" shortcut="Ctrl+Y" disabled={!canRedo} onClick={onRedo} />
        <MenuBtn icon={Icons.clear} color={isDark ? '#F87171' : '#DC2626'} label="Clear Page" onClick={() => { onClearCanvas(); onClose(); }} />
      </div>
      <div className={`my-1.5 h-px ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />
      <div className="space-y-0.5">
        <MenuBtn icon={Icons.grid} color={isDark ? '#818CF8' : '#4F46E5'} label={`Grid: ${gridMode}`} shortcut="G" onClick={onCycleGrid} />
        <MenuBtn icon={isDark ? Icons.sun : Icons.moon} color={isDark ? '#FBBF24' : '#4F46E5'} label={`Theme: ${currentThemeObj.label}`} shortcut="Shift+T" onClick={onCycleTheme} />
        <MenuBtn icon={dockPosIcon} color={isDark ? '#38BDF8' : '#0284C7'} label={`Dock: ${dockPosition.charAt(0).toUpperCase() + dockPosition.slice(1)}`} shortcut="Shift+D" onClick={onCycleDockPosition} />
        <MenuBtn
          icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="w-full h-full"><path d="M4 17h16M8 13l4-6 4 6" /></svg>}
          color={dockMagnifyEnabled ? (isDark ? '#38BDF8' : '#0284C7') : (isDark ? '#94A3B8' : '#64748B')}
          label={`Dock Magnification: ${dockMagnifyEnabled ? 'On' : 'Off'}`}
          onClick={onToggleDockMagnify}
        />
        <MenuBtn icon={Icons.focus} color={isDark ? '#34D399' : '#059669'} label="Focus Mode" shortcut="Ctrl+F" onClick={() => { onClose(); onFocusMode(); }} />
        <MenuBtn icon={Icons.calculator} color={isDark ? '#34D399' : '#059669'} label="Calculator (FX-82ms)" onClick={() => { onClose(); onSpawnCalculator(); }} />
      </div>
      <div className={`my-1.5 h-px ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />
      <div className="space-y-0.5">
        <MenuBtn icon={Icons.importMedia} color={isDark ? '#38BDF8' : '#0284C7'} label="Import Media" onClick={() => { onClose(); onImportMedia(); }} />
        <MenuBtn icon={Icons.newFile} color={isDark ? '#38BDF8' : '#0284C7'} label="New File" shortcut="Ctrl+N" onClick={() => { onClose(); onRequestNewBoard(); }} />
        <MenuBtn icon={Icons.open} color={isDark ? '#FDBA74' : '#EA580C'} label="Open Board" shortcut="Ctrl+O" onClick={() => { onClose(); onOpenBoard(); }} />
        <MenuBtn icon={Icons.save} color={isDark ? '#4ADE80' : '#16A34A'} label="Save Board" shortcut="Ctrl+S" onClick={() => { onClose(); onSaveBoard(); }} />
        <MenuBtn icon={Icons.exportPng} color={isDark ? '#F472B6' : '#DB2777'} label="Export PNG (All Pages)" shortcut="Ctrl+E" onClick={() => { onClose(); onExportPng(); }} />
        <MenuBtn icon={Icons.exportPdf} color={isDark ? '#FB7185' : '#E11D48'} label="Export PDF (All Pages)" shortcut="Ctrl+E" onClick={() => { onClose(); onExportPdf(); }} />
      </div>
      <div className={`my-1.5 h-px ${isDark ? 'bg-white/10' : 'bg-slate-900/10'}`} />
      <div className="space-y-0.5">
        <MenuBtn icon={<span className={`w-2.5 h-2.5 rounded-full block mx-auto mt-0.5 ${showDirtyDot ? 'bg-red-500' : 'bg-neutral-500'}`} />} color={isDark ? '#F87171' : '#DC2626'} label={`Unsaved Dot: ${showDirtyDot ? 'On' : 'Off'}`} onClick={onToggleDirtyDot} />
        <MenuBtn icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="w-full h-full"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>} color={isDark ? '#38BDF8' : '#0284C7'} label={`Clock (IST): ${showClock ? 'On' : 'Off'}`} onClick={onToggleClock} />
        <MenuBtn
          icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="w-full h-full"><path d="M12 2l7 4v6c0 5-3.5 9.5-7 10-3.5-.5-7-5-7-10V6l7-4z" /></svg>}
          color={watermarkDisabled ? (isDark ? '#94A3B8' : '#64748B') : (isDark ? '#34D399' : '#059669')}
          label={`Watermark: ${watermarkDisabled ? 'Off' : 'On'}`}
          onClick={() => { if (watermarkDisabled) onEnableWatermark(); else { onClose(); onOpenWatermarkPrompt(); } }}
        />
      </div>
    </div>
  );
}

export function RadialPieMenu({ pieMenu, pieRadius, pieItemSize, pieStepDeg, isDark, activeTool, getPieItemColor, onSelect }) {
  if (!pieMenu) return null;
  return (
    <div key={pieMenu.key} className="fixed inset-0 z-50 pointer-events-none" onContextMenu={(e) => e.preventDefault()}>
      <svg width={(pieRadius + pieItemSize) * 2} height={(pieRadius + pieItemSize) * 2} className="fixed pointer-events-none" style={{ left: `${pieMenu.x}px`, top: `${pieMenu.y}px`, transform: 'translate(-50%,-50%)', opacity: pieMenu.closing ? 0 : 1, transition: 'opacity 320ms ease' }}>
        <circle cx={pieRadius + pieItemSize} cy={pieRadius + pieItemSize} r={pieRadius} fill="none" stroke={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)'} strokeWidth="1.5" strokeDasharray="4 4" />
        {pieMenu.activeIndex >= 0 && (() => {
          const c = pieRadius + pieItemSize, rOut = pieRadius + pieItemSize * 0.56, rIn = 18, sR = ((pieMenu.activeIndex * pieStepDeg - 90 - pieStepDeg * 0.5) * Math.PI) / 180, eR = ((pieMenu.activeIndex * pieStepDeg - 90 + pieStepDeg * 0.5) * Math.PI) / 180, col = getPieItemColor(RADIAL_PIE_ITEMS[pieMenu.activeIndex].id);
          return <path d={`M ${c + Math.cos(sR) * rIn} ${c + Math.sin(sR) * rIn} L ${c + Math.cos(sR) * rOut} ${c + Math.sin(sR) * rOut} A ${rOut} ${rOut} 0 0 1 ${c + Math.cos(eR) * rOut} ${c + Math.sin(eR) * rOut} L ${c + Math.cos(eR) * rIn} ${c + Math.sin(eR) * rIn} A ${rIn} ${rIn} 0 0 0 ${c + Math.cos(sR) * rIn} ${c + Math.sin(sR) * rIn} Z`} fill={col} fillOpacity={isDark ? 0.16 : 0.14} stroke={col} strokeOpacity="0.45" strokeWidth="1.2" />;
        })()}
      </svg>
      <div className={`fixed flex items-center justify-center rounded-full border text-[10px] font-semibold tracking-wide pointer-events-none ${isDark ? 'bg-[#1c1c1e]/92 border-white/15 text-white/90' : 'bg-white/95 border-slate-900/15 text-slate-800'}`} style={{ left: `${pieMenu.x}px`, top: `${pieMenu.y}px`, width: `${Math.max(48, Math.round(pieRadius * 0.56))}px`, height: `${Math.max(48, Math.round(pieRadius * 0.56))}px`, animation: pieMenu.closing ? 'srkPieHubOut 260ms cubic-bezier(0.4,0,0.2,1) 180ms both' : 'srkPieHubIn 180ms cubic-bezier(0.34,1.56,0.64,1) both', boxShadow: isDark ? '0 6px 20px rgba(0,0,0,0.6)' : '0 6px 20px rgba(15,23,42,0.16)' }}>
        <span className="truncate px-1 text-center">{pieMenu.activeIndex >= 0 ? RADIAL_PIE_ITEMS[pieMenu.activeIndex].label : 'Tools'}</span>
      </div>
      {RADIAL_PIE_ITEMS.map((item, idx) => {
        const rad = ((idx * pieStepDeg - 90) * Math.PI) / 180, isHi = pieMenu.activeIndex === idx, col = getPieItemColor(item.id);
        return (
          <button key={item.id} type="button" onPointerDown={(e) => { if (pieMenu.closing) return; e.stopPropagation(); onSelect(item.id); }} aria-label={item.label} className={`fixed flex items-center justify-center rounded-full border outline-none transition-colors ${pieMenu.closing ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} ${isDark ? 'bg-[#1c1c1e]/95 border-white/15' : 'bg-white/95 border-slate-900/15'}`} style={{ left: `${pieMenu.x}px`, top: `${pieMenu.y}px`, width: `${pieItemSize}px`, height: `${pieItemSize}px`, color: col, '--pie-tx': `${(Math.cos(rad) * pieRadius).toFixed(1)}px`, '--pie-ty': `${(Math.sin(rad) * pieRadius).toFixed(1)}px`, animation: pieMenu.closing ? `srkPieFadeOut 200ms cubic-bezier(0.4,0,0.2,1) ${idx * 35}ms both` : `srkPiePopOut 240ms cubic-bezier(0.34,1.56,0.64,1) ${idx * 45}ms both`, borderColor: isHi || activeTool === item.id ? col : undefined, boxShadow: isHi ? `0 0 0 2px ${col}, 0 6px 22px ${col}66` : isDark ? '0 4px 14px rgba(0,0,0,0.55)' : '0 4px 14px rgba(15,23,42,0.16)' }}>
            <span className="w-[54%] h-[54%] flex items-center justify-center pointer-events-none transition-transform" style={{ transform: isHi ? 'scale(1.18)' : 'scale(1)' }}>{Icons[item.iconKey]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function WatermarkCodeModal({ open, isDark, codeInput, setCodeInput, onClose, onDisableSuccess, onShowToast }) {
  if (!open) return null;
  const submit = () => {
    if (WATERMARK_LOWER_CODES.includes(codeInput.trim().toLowerCase())) {
      try { localStorage.setItem(WATERMARK_DISABLED_KEY, 'true'); } catch {}
      onDisableSuccess();
    } else onShowToast('Invalid code');
  };
  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: isDark ? 'rgba(0,0,0,0.56)' : 'rgba(15,23,42,0.3)', backdropFilter: 'blur(3px)' }}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-xs rounded-xl p-5 border ${isDark ? 'bg-[#1c1c1e] border-white/12 text-white' : 'bg-white border-slate-900/12 text-slate-900'}`} style={{ boxShadow: isDark ? '0 20px 60px rgba(0,0,0,0.72)' : '0 20px 60px rgba(15,23,42,0.18)' }}>
        <h2 className="text-sm font-semibold tracking-wide mb-1.5">Disable Export Watermark</h2>
        <p className={`text-xs mb-3 ${isDark ? 'text-white/65' : 'text-slate-600'}`}>Enter authorization code to disable the export watermark:</p>
        <input type="text" autoFocus value={codeInput} onChange={(e) => setCodeInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} placeholder="Enter code..." className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none mb-3 ${isDark ? 'bg-black/40 border-white/15 text-white' : 'bg-slate-100 border-slate-900/15 text-slate-900'}`} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-white/85' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>Cancel</button>
          <button type="button" onClick={submit} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white cursor-pointer">Disable</button>
        </div>
      </div>
    </div>
  );
}

export function PendingImportModal({ pendingImport, isDark, onChoose, onCancel }) {
  if (!pendingImport) return null;
  return (
    <div onClick={onCancel} className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: isDark ? 'rgba(0,0,0,0.56)' : 'rgba(15,23,42,0.3)', backdropFilter: 'blur(3px)' }}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-xs rounded-xl p-5 border ${isDark ? 'bg-[#1c1c1e] border-white/12 text-white' : 'bg-white border-slate-900/12 text-slate-900'}`} style={{ boxShadow: isDark ? '0 20px 60px rgba(0,0,0,0.72)' : '0 20px 60px rgba(15,23,42,0.18)' }}>
        <h2 className="text-sm font-semibold tracking-wide mb-1.5">Import Placement</h2>
        <p className={`text-xs mb-4 ${isDark ? 'text-white/65' : 'text-slate-600'}`}>
          Choose how to import {pendingImport.pdfs.length > 0 ? `${pendingImport.pdfs.length} PDF(s)` : ''}{pendingImport.pdfs.length > 0 && pendingImport.images.length > 0 ? ' and ' : ''}{pendingImport.images.length > 0 ? `${pendingImport.images.length} image(s)` : ''}:
        </p>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => onChoose('current')} className="w-full px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white cursor-pointer">Import All on Current Page</button>
          <button type="button" onClick={() => onChoose('separate')} className="w-full px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-white cursor-pointer">Import Each on Separate Pages</button>
          <button type="button" onClick={onCancel} className={`w-full px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-white/80' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export function CloseUnsavedModal({ open, isDark, onCancel, onDiscard, onSaveAndExit }) {
  if (!open) return null;
  return (
    <div onClick={onCancel} className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: isDark ? 'rgba(0,0,0,0.56)' : 'rgba(15,23,42,0.3)', backdropFilter: 'blur(3px)' }}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-sm rounded-xl p-5 border ${isDark ? 'bg-[#1c1c1e] border-white/12 text-white' : 'bg-white border-slate-900/12 text-slate-900'}`} style={{ boxShadow: isDark ? '0 20px 60px rgba(0,0,0,0.72)' : '0 20px 60px rgba(15,23,42,0.18)' }}>
        <h2 className="text-sm font-semibold tracking-wide mb-1.5">Unsaved Changes</h2>
        <p className={`text-xs mb-5 ${isDark ? 'text-white/65' : 'text-slate-600'}`}>Your board has unsaved work. Do you want to save before closing?</p>
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onCancel} className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-white/85' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>Cancel</button>
          <button type="button" onClick={onDiscard} className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${isDark ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300' : 'bg-red-50 hover:bg-red-100 text-red-700'}`}>Close Without Saving</button>
          <button type="button" onClick={onSaveAndExit} className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white cursor-pointer">Save &amp; Exit</button>
        </div>
      </div>
    </div>
  );
}

export function ExportModal({ open, isDark, pageCount, onClose, onExportPng, onExportPdf }) {
  if (!open) return null;
  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: isDark ? 'rgba(0,0,0,0.56)' : 'rgba(15,23,42,0.3)', backdropFilter: 'blur(3px)' }}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-xs rounded-xl p-5 border ${isDark ? 'bg-[#1c1c1e] border-white/12 text-white' : 'bg-white border-slate-900/12 text-slate-900'}`} style={{ boxShadow: isDark ? '0 20px 60px rgba(0,0,0,0.72)' : '0 20px 60px rgba(15,23,42,0.18)' }}>
        <h2 className="text-sm font-semibold tracking-wide mb-1.5">Export Notebook</h2>
        <p className={`text-xs mb-4 ${isDark ? 'text-white/65' : 'text-slate-600'}`}>Export all {pageCount} page(s) in section order with headers and page numbers.</p>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => { onClose(); onExportPng(); }} className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-pink-500 hover:bg-pink-400 text-white cursor-pointer"><span className="w-4 h-4">{Icons.exportPng}</span><span>Export as PNG (All Pages Stacked)</span></button>
          <button type="button" onClick={() => { onClose(); onExportPdf(); }} className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-500 hover:bg-rose-400 text-white cursor-pointer"><span className="w-4 h-4">{Icons.exportPdf}</span><span>Export as PDF (All Pages)</span></button>
          <button type="button" onClick={onClose} className={`w-full px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-white/80' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export function NewBoardModal({ open, isDark, onCancel, onDontSave, onSave }) {
  if (!open) return null;
  return (
    <div onClick={onCancel} className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: isDark ? 'rgba(0,0,0,0.56)' : 'rgba(15,23,42,0.3)', backdropFilter: 'blur(3px)' }}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-sm rounded-xl p-5 border ${isDark ? 'bg-[#1c1c1e] border-white/12 text-white' : 'bg-white border-slate-900/12 text-slate-900'}`} style={{ boxShadow: isDark ? '0 20px 60px rgba(0,0,0,0.72)' : '0 20px 60px rgba(15,23,42,0.18)' }}>
        <h2 className="text-sm font-semibold tracking-wide mb-1.5">Save changes before creating a new board?</h2>
        <p className={`text-xs mb-5 ${isDark ? 'text-white/65' : 'text-slate-600'}`}>Your current notebook has content. Choose whether to save it to a file before returning to the start screen.</p>
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onCancel} className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-white/85' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>Cancel</button>
          <button type="button" onClick={onDontSave} className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${isDark ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300' : 'bg-red-50 hover:bg-red-100 text-red-700'}`}>Don&apos;t Save</button>
          <button type="button" onClick={onSave} className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white cursor-pointer">Save</button>
        </div>
      </div>
    </div>
  );
}

export function StartModal({ open, isDark, search, setSearch, recentFiles, onNewBoard, onOpenBoard, onOpenRecent, onRemoveRecent }) {
  if (!open) return null;
  const q = search.trim().toLowerCase();
  const filtered = q
    ? recentFiles.filter((f) => (f.name || '').toLowerCase().includes(q) || (f.filePath || '').toLowerCase().includes(q))
    : recentFiles;

  return (
    <div onClick={onNewBoard} className="fixed inset-0 z-50 flex items-center justify-center p-2" style={{ backgroundColor: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.22)', backdropFilter: 'blur(3px)' }}>
      <div onClick={(e) => e.stopPropagation()} className={`rounded-2xl p-3 flex flex-col gap-2.5 border backdrop-blur-xl ${isDark ? 'bg-[#1c1c1e]/92 border-white/15 text-white' : 'bg-white/92 border-slate-900/12 text-slate-900'}`} style={{ width: 'min(92vw, 540px)', height: 'min(72vh, 460px)', boxShadow: isDark ? '0 20px 60px rgba(0,0,0,0.72)' : '0 20px 60px rgba(15,23,42,0.18)' }}>
        <div className="flex items-center gap-2">
          <div className={`flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${isDark ? 'bg-black/30 border-white/12 text-white' : 'bg-slate-100/80 border-slate-900/10 text-slate-900'}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5 opacity-55 shrink-0"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.35-4.35" /></svg>
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search files..." className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-50" />
            {search && <button type="button" onClick={() => setSearch('')} className="text-[10px] opacity-60 hover:opacity-100 cursor-pointer px-1">✕</button>}
          </div>
          <button type="button" onClick={onNewBoard} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed text-xs font-semibold cursor-pointer transition-colors ${isDark ? 'border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300' : 'border-sky-600/45 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700'}`}><span>+ New</span></button>
          <button type="button" onClick={onOpenBoard} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed text-xs font-semibold cursor-pointer transition-colors ${isDark ? 'border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300' : 'border-amber-600/45 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700'}`}><span>Open</span></button>
        </div>

        <div className="flex-1 overflow-y-auto pr-0.5">
          {filtered.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filtered.map((entry) => (
                <div key={entry.id} className={`group relative flex flex-col overflow-hidden rounded-lg border transition-all text-left h-24 ${isDark ? 'border-white/12 hover:border-sky-400/70 bg-black/30' : 'border-slate-900/12 hover:border-sky-600/70 bg-slate-100/70'}`}>
                  <button type="button" onClick={() => onOpenRecent(entry)} title={entry.filePath || entry.name} className="flex-1 flex flex-col w-full h-full cursor-pointer text-left">
                    <div className="flex-1 w-full overflow-hidden"><RecentBoardPreview entry={entry} isDark={isDark} /></div>
                    <div className={`w-full px-2 py-1 text-[10px] font-medium truncate ${isDark ? 'bg-neutral-900/85 text-white/90' : 'bg-white/90 text-slate-800'}`}>{entry.name || 'Untitled'}</div>
                  </button>
                  <button type="button" title="Remove from list" onClick={(e) => { e.stopPropagation(); onRemoveRecent(entry.id); }} className={`opacity-0 group-hover:opacity-100 absolute top-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-[9px] transition-opacity cursor-pointer ${isDark ? 'bg-black/65 text-white/80 hover:bg-red-500/80' : 'bg-white/85 text-slate-700 hover:bg-red-500 hover:text-white'}`}>✕</button>
                </div>
              ))}
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-xs opacity-55 gap-1">
              <span>{recentFiles.length === 0 ? 'No saved boards yet' : 'No matching files'}</span>
              <span className="text-[10px] opacity-75">Click + New or Open to get started</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
