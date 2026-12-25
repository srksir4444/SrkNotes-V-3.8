import React, { useCallback, useEffect, useRef, useState } from 'react';
import Model3DViewer, {
  arrayBufferToBase64,
  captureBackgroundModelState,
  disposeBackgroundModel,
  getBackgroundModelLiveState,
  pruneBackgroundModels,
  renderModelToSnapshot,
  renderObjToSnapshot,
  renderProceduralToSnapshot,
  syncBackgroundModelState,
} from './Model3DViewer';
import ColorWheelPopover from './ColorWheelPopover';
import AssetBrowserModal from './AssetBrowserModal';
import MiniCalculatorModal from './MiniCalculatorModal';
import ToolSettingsPopover from './ToolSettingsPopover';
import {
  ADAPTIVE_PALETTE,
  BASE_VIEW_SCALE,
  CANVAS_THEMES,
  CLIPBOARD_STORAGE_KEY,
  DASH_STYLES,
  DEFAULT_LASER_CONFIGS,
  DEFAULT_SECTION_ID,
  DEFAULT_ZOOM,
  DOCK_POSITIONS,
  FILL_MODES,
  GRID_ORDER,
  PEN_SIZES,
  PREFS_STORAGE_KEY,
  PROCEDURAL_3D_TOOLS,
  RADIAL_PIE_ITEMS,
  SHAPE_TOOL_IDS,
  TEXT_FONT_FAMILY,
  THEME_ORDER,
  WATERMARK_DISABLED_KEY,
  WHEEL_SWATCHES,
  buildMultiPagePdfBytes,
  cloneStrokeItem,
  createBlankPage,
  createDefaultSection,
  dataUrlToUint8Array,
  getAdaptiveColor,
  getContrastingShapeColor,
  getDefaultBoardFileName,
  getDefaultExportBaseName,
  getFileNameFromPath,
  getNextSnapContrastColor,
  getRandomContrastingColor,
  getTauriApi,
  getThemeSwatchDefaults,
  idbDeleteHandle,
  idbGetHandle,
  idbPutHandle,
  isAndroidDevice,
  isDarkTheme,
  isModelLivePlaying,
  loadRecentFilesList,
  makeId,
  normalizeLaunchPath,
  saveRecentFilesList,
  triggerBrowserDownloadOrShare,
} from './whiteboardConstants';
import {
  boxesIntersect,
  buildShapePoints,
  computeBounds,
  eraseStrokesAtPoint,
  expandSelectionWithGroups,
  getCombinedBounds,
  isItemHitByLasso,
  isPointInFullModelBox,
  isPointNearStroke,
  measureTextBox,
  recognizeHeldShape,
  rotateItem,
  scaleItem,
  strokeSizeToFontSize,
  translateItem,
} from './canvasGeometry';
import { drawGhostStylus, drawGrid, drawStroke } from './canvasRenderer';
import { Icons, MacDock, MacDockItem } from './DockAndIcons';
import {
  AppErrorBoundary,
  CloseUnsavedModal,
  ExportModal,
  HamburgerMenu,
  NewBoardModal,
  PageOverviewPanel,
  PendingImportModal,
  RadialPieMenu,
  SelectionFloatingPill,
  StartModal,
  WatermarkCodeModal,
} from './WhiteboardModals';

function WhiteboardCanvas() {
  const canvasRef = useRef(null), fileInputRef = useRef(null), mediaInputRef = useRef(null);
  const fileHandleRef = useRef(null), tauriFilePathRef = useRef(null);

  const pagesRef = useRef([createBlankPage('Page 1', DEFAULT_SECTION_ID)]);
  const activePageIdxRef = useRef(0);
  const [pagesState, setPagesState] = useState(() => pagesRef.current);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [sections, setSections] = useState(() => [createDefaultSection()]);
  const sectionsRef = useRef([createDefaultSection()]);
  const [pageOverviewOpen, setPageOverviewOpen] = useState(false);
  const pageOverviewOpenRef = useRef(false);
  const [selectedPageIds, setSelectedPageIds] = useState(() => new Set());
  const selectedPageIdsRef = useRef(new Set());
  const lastClickedPageIdRef = useRef(null);
  const sectionRenameStartRef = useRef(null);

  const [panelDrag, setPanelDrag] = useState(null);
  const panelDragRef = useRef(null);
  const suppressPageClickRef = useRef(0);

  const [theme, setTheme] = useState('dark-1');
  const [tool, setTool] = useState('draw');
  const [toolColors, setToolColors] = useState({ draw: 'ink', pencil: 'ink', highlighter: 'yellow', laser: 'red', shape: 'yellow' });
  const [customSwatchOverrides, setCustomSwatchOverrides] = useState({ dark: {}, light: {} });
  const [strokeSize, setStrokeSize] = useState(4);
  const [dashStyle, setDashStyle] = useState('solid');
  const [fillMode, setFillMode] = useState('none');
  const [gridMode, setGridMode] = useState('dots');
  const [dockPosition, setDockPosition] = useState('top');
  const [dockMagnifyEnabled, setDockMagnifyEnabled] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [isHidingTransformUI, setIsHidingTransformUI] = useState(false);
  const [isMovingSelection, setIsMovingSelection] = useState(false);
  const [, setModelOverlayTick] = useState(0);
  const [, setSelectionTick] = useState(0);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [toast, setToast] = useState(null);
  const [showStartModal, setShowStartModal] = useState(true);
  const [startSearch, setStartSearch] = useState('');
  const [showNewBoardPrompt, setShowNewBoardPrompt] = useState(false);
  const [showExportPrompt, setShowExportPrompt] = useState(false);
  const [showClosePrompt, setShowClosePrompt] = useState(false);
  const [pendingImport, setPendingImport] = useState(null);
  const [assetBrowserOpen, setAssetBrowserOpen] = useState(false);
  const [calculators, setCalculators] = useState([]);
  const [activeCalcId, setActiveCalcId] = useState(null);
  const [showDirtyDot, setShowDirtyDot] = useState(true);
  const [showClock, setShowClock] = useState(true);
  const [clockText, setClockText] = useState('');
  const [isDirtyUI, setIsDirtyUI] = useState(false);
  const [recentFiles, setRecentFiles] = useState([]);
  const [editingText, setEditingText] = useState(null);

  const [ghostStylusEnabled, setGhostStylusEnabled] = useState(false);
  const [penTrailEnabled, setPenTrailEnabled] = useState(true);
  const [penTrailThickness, setPenTrailThickness] = useState(1.0);
  const [penTrailLength, setPenTrailLength] = useState(480);
  const [laserType, setLaserType] = useState('neon');
  const [laserConfigs, setLaserConfigs] = useState(() => ({
    neon: { ...DEFAULT_LASER_CONFIGS.neon },
    pen: { ...DEFAULT_LASER_CONFIGS.pen },
  }));
  const [watermarkDisabled, setWatermarkDisabled] = useState(() => {
    try { return localStorage.getItem(WATERMARK_DISABLED_KEY) === 'true'; } catch { return false; }
  });
  const [showWatermarkCodePrompt, setShowWatermarkCodePrompt] = useState(false);
  const [watermarkCodeInput, setWatermarkCodeInput] = useState('');

  const [toolSettingsOpen, setToolSettingsOpen] = useState(null);
  const [toolSettingsAnchor, setToolSettingsAnchor] = useState(null);
  const toolBtnRefs = useRef({});
  const toolHoverTimerRef = useRef(null);

  const [outlineMenuOpen, setOutlineMenuOpen] = useState(false);

  const [editingModel, setEditingModel] = useState(null);
  const [selectedModelId, setSelectedModelId] = useState(null);
  const [modelAutoSpin, setModelAutoSpin] = useState(false);
  const [modelAutoPlayAnim, setModelAutoPlayAnim] = useState(false);
  const editingModelRef = useRef(null);
  const modelViewerCommitRef = useRef(null);
  const lastModelClickRef = useRef({ id: null, time: 0 });

  const [colorWheelOpen, setColorWheelOpen] = useState(false);
  const [colorWheelAnchor, setColorWheelAnchor] = useState(null);
  const [wheelSlotId, setWheelSlotId] = useState('custom');
  const swatchBtnRefs = useRef({});
  const wheelHoverTimerRef = useRef(null);
  const wheelHistoryPushedRef = useRef(false);
  const glbRecolorTimerRef = useRef(null);

  const [hamburgerOpen, setHamburgerOpen] = useState(false);
  const [hamburgerAnchor, setHamburgerAnchor] = useState(null);
  const hamburgerBtnRef = useRef(null), hamburgerOpenTimerRef = useRef(null), hamburgerCloseTimerRef = useRef(null);

  const [pieMenu, setPieMenu] = useState(null);
  const pieMenuRef = useRef(null), pieSelectTimerRef = useRef(null), piePendingIdxRef = useRef(-1), pieCloseTimerRef = useRef(null);
  const lastPointerPosRef = useRef({ x: 400, y: 300 }), penBarrelDownRef = useRef(false), spacePanLastPosRef = useRef(null);

  const editingTextRef = useRef(null), textAreaRef = useRef(null);
  const currentBoardIdRef = useRef(makeId()), currentBoardNameRef = useRef('Untitled');
  const showStartModalRef = useRef(true), showNewBoardPromptRef = useRef(false), showExportPromptRef = useRef(false);
  const showClosePromptRef = useRef(false), pendingImportRef = useRef(null), assetBrowserOpenRef = useRef(false);
  const showWatermarkCodePromptRef = useRef(false), bypassCloseConfirmRef = useRef(false);
  const isDirtyRef = useRef(false), isAutoSavingRef = useRef(false);
  const markDirty = useCallback((val) => { isDirtyRef.current = val; setIsDirtyUI(val); }, []);
  const shapeOriginRef = useRef(null), prevToolBeforeOneShotRef = useRef('draw'), ctrlTapCandidateRef = useRef(false);
  const snapCycleIdxRef = useRef(0), lastRandomAccentHexRef = useRef(null);
  const polygonDraftRef = useRef(null);
  const isolatedGroupIdRef = useRef(null);
  const lastSelectClickRef = useRef({ x: -9999, y: -9999, time: 0 });
  const marqueeRectRef = useRef(null);
  const ghostStylusPosRef = useRef({ x: 400, y: 300, angle: (75 * Math.PI) / 180, speed: 0, lastX: 400, lastY: 300, lastTime: 0, visible: false, active: false });

  const activeModeKey = isDarkTheme(theme) ? 'dark' : 'light';
  const swatchColors = { ...getThemeSwatchDefaults(theme), ...(customSwatchOverrides[activeModeKey] || {}) };
  const activeColorKey = tool === 'highlighter' ? 'highlighter' : tool === 'laser' ? 'laser' : tool === 'pencil' ? 'pencil' : SHAPE_TOOL_IDS.includes(tool) ? 'shape' : 'draw';
  const colorId = toolColors[activeColorKey] || 'ink';

  const cameraRef = useRef({ x: 0, y: 0, zoom: DEFAULT_ZOOM });
  const strokesRef = useRef([]), activeStrokeRef = useRef(null), selectedIdsRef = useRef(new Set());
  const lassoRef = useRef(null), clipboardRef = useRef([]), pivotRef = useRef(null);
  const transformStateRef = useRef(null), dragOriginalStrokesRef = useRef(null);
  const insertSpaceRef = useRef(null), insertSpaceHoverYRef = useRef(null);
  const docHistoryRef = useRef({ past: [], future: [] });
  const eraserTrailRef = useRef([]), erasedThisDragRef = useRef(false), preEraseSnapshotRef = useRef(null);
  const ctrlTempEraserRef = useRef(false), ctrlShiftTempLaserRef = useRef(false), ctrlPrevToolRef = useRef('draw'), rightMouseEraserRef = useRef(false);
  const laserStrokesRef = useRef([]), activeLaserRef = useRef(null), laserLastActivityRef = useRef(0), laserHoverTrailRef = useRef([]);
  const holdTimerRef = useRef(null), holdAnchorRef = useRef(null);
  const isPanningRef = useRef(false), panStartRef = useRef({ x: 0, y: 0, camX: 0, camY: 0 });
  const activePointersRef = useRef(new Map()), pinchStateRef = useRef(null);
  const imageCacheRef = useRef(new Map()), needsRenderRef = useRef(true), toastTimerRef = useRef(null);

  const stateRef = useRef({ theme, tool, colorId, swatchColors, wheelSlotId, toolColors, strokeSize, dashStyle, fillMode, gridMode, dockPosition, dockMagnifyEnabled, isSpacePressed, focusMode, ghostStylusEnabled, penTrailEnabled, penTrailThickness, penTrailLength, laserType, laserConfigs, watermarkDisabled, editingTextId: null, editingModelId: null });

  useEffect(() => {
    editingTextRef.current = editingText; editingModelRef.current = editingModel;
    showStartModalRef.current = showStartModal; showNewBoardPromptRef.current = showNewBoardPrompt;
    showExportPromptRef.current = showExportPrompt; showClosePromptRef.current = showClosePrompt;
    pendingImportRef.current = pendingImport; assetBrowserOpenRef.current = assetBrowserOpen;
    showWatermarkCodePromptRef.current = showWatermarkCodePrompt;
    pieMenuRef.current = pieMenu; sectionsRef.current = sections; panelDragRef.current = panelDrag;
    pageOverviewOpenRef.current = pageOverviewOpen; selectedPageIdsRef.current = selectedPageIds;
    stateRef.current = { theme, tool, colorId, swatchColors, wheelSlotId, toolColors, strokeSize, dashStyle, fillMode, gridMode, dockPosition, dockMagnifyEnabled, isSpacePressed, focusMode, ghostStylusEnabled, penTrailEnabled, penTrailThickness, penTrailLength, laserType, laserConfigs, watermarkDisabled, editingTextId: editingText && !editingText.isNew ? editingText.id : null, editingModelId: editingModel ? editingModel.id : null };
    if (tool !== 'insert-space') insertSpaceHoverYRef.current = null;
    if (tool !== 'polygon' && polygonDraftRef.current) polygonDraftRef.current = null;
    needsRenderRef.current = true;
  }, [theme, tool, colorId, swatchColors, wheelSlotId, toolColors, strokeSize, dashStyle, fillMode, gridMode, dockPosition, dockMagnifyEnabled, isSpacePressed, focusMode, ghostStylusEnabled, penTrailEnabled, penTrailThickness, penTrailLength, laserType, laserConfigs, watermarkDisabled, editingText, editingModel, showStartModal, showNewBoardPrompt, showExportPrompt, showClosePrompt, pendingImport, assetBrowserOpen, showWatermarkCodePrompt, pieMenu, sections, panelDrag, pageOverviewOpen, selectedPageIds]);

  const bumpModelOverlay = useCallback(() => {
    setSelectionTick((t) => (t + 1) % 100000);
    if (selectedIdsRef.current.size === 1) setModelOverlayTick((t) => (t + 1) % 100000);
  }, []);

  useEffect(() => {
    const onMove = (e) => {
      const now = performance.now(), gs = ghostStylusPosRef.current;
      const dt = Math.max(8, now - (gs.lastTime || now)), dist = Math.hypot(e.clientX - gs.lastX, e.clientY - gs.lastY);
      gs.speed = gs.speed * 0.6 + (dist / dt) * 0.4;
      gs.lastX = e.clientX; gs.lastY = e.clientY; gs.lastTime = now;
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
      const t = stateRef.current.tool;
      if (stateRef.current.ghostStylusEnabled && (t === 'draw' || t === 'pencil' || t === 'laser')) { gs.visible = true; needsRenderRef.current = true; }
      if (stateRef.current.isSpacePressed && !showStartModalRef.current && !showNewBoardPromptRef.current && !showExportPromptRef.current && !showClosePromptRef.current && !pendingImportRef.current && !assetBrowserOpenRef.current && !showWatermarkCodePromptRef.current && !editingTextRef.current && !editingModelRef.current && !(pieMenuRef.current && !pieMenuRef.current.closing)) {
        if (spacePanLastPosRef.current) { cameraRef.current.x += e.clientX - spacePanLastPosRef.current.x; cameraRef.current.y += e.clientY - spacePanLastPosRef.current.y; needsRenderRef.current = true; }
        spacePanLastPosRef.current = { x: e.clientX, y: e.clientY };
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = 'SrkNotes V3';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 44"><rect x="2" y="2" width="60" height="40" rx="4" fill="#161616" stroke="#38BDF8" stroke-width="4"/><path d="M14 28 L26 16 L36 25 L50 13" fill="none" stroke="#ffc034" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    let link = document.querySelector("link[rel~='icon']"); if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
    link.type = 'image/svg+xml'; link.href = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }, []);

  const showToast = useCallback((msg) => { setToast(msg); if (toastTimerRef.current) clearTimeout(toastTimerRef.current); toastTimerRef.current = setTimeout(() => setToast(null), 1700); }, []);
  const syncSelectedModelUI = useCallback(() => {
    setSelectionTick((t) => (t + 1) % 100000);
    if (selectedIdsRef.current.size === 0) setOutlineMenuOpen(false);
    if (selectedIdsRef.current.size === 1) {
      const onlyId = Array.from(selectedIdsRef.current)[0];
      const found = strokesRef.current.find((s) => s.id === onlyId && s.type === 'model3d');
      setSelectedModelId(found ? found.id : null);
      if (found) setModelOverlayTick((t) => (t + 1) % 100000);
    } else setSelectedModelId(null);
  }, []);
  const syncFlags = useCallback(() => {
    setCanUndo(docHistoryRef.current.past.length > 0);
    setCanRedo(docHistoryRef.current.future.length > 0);
    setZoomPercent(Math.round((cameraRef.current.zoom / BASE_VIEW_SCALE) * 100));
    syncSelectedModelUI();
  }, [syncSelectedModelUI]);

  const ensureImageLoaded = useCallback((it) => { if ((it.type !== 'image' && it.type !== 'model3d') || !it.src) return; const cached = imageCacheRef.current.get(it.id); if (cached && cached.src === it.src) return; const img = new Image(); img.onload = () => { needsRenderRef.current = true; }; img.src = it.src; imageCacheRef.current.set(it.id, img); }, []);
  const saveToStorage = useCallback(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({
        theme: stateRef.current.theme, gridMode: stateRef.current.gridMode, dockPosition: stateRef.current.dockPosition,
        dockMagnifyEnabled: stateRef.current.dockMagnifyEnabled, customSwatchOverrides, showDirtyDot, showClock,
        ghostStylusEnabled, penTrailEnabled, penTrailThickness, penTrailLength, laserType, laserConfigs,
      }));
    } catch {}
  }, [customSwatchOverrides, showDirtyDot, showClock, ghostStylusEnabled, penTrailEnabled, penTrailThickness, penTrailLength, laserType, laserConfigs]);

  const captureLiveModelsOnCurrentPage = useCallback(() => {
    let changed = false; const curTheme = stateRef.current.theme;
    const next = strokesRef.current.map((s) => {
      if (!isModelLivePlaying(s)) return s;
      const cap = captureBackgroundModelState(s, getAdaptiveColor(s.colorId, curTheme)); if (!cap) return s;
      changed = true; const updated = { ...s, src: cap.src, orbitState: cap.orbitState, animState: cap.animState ?? s.animState };
      ensureImageLoaded(updated); return updated;
    });
    if (changed) strokesRef.current = next;
  }, [ensureImageLoaded]);

  const pruneBgModelsToCurrentPage = useCallback(() => {
    const keep = new Set(); for (const s of strokesRef.current) if (isModelLivePlaying(s)) keep.add(s.id);
    pruneBackgroundModels(keep);
  }, []);

  const openModelEditor = useCallback((m, { spinOverride = null, playOverride = null } = {}) => {
    if (!m || m.locked) return;
    const live = getBackgroundModelLiveState(m), merged = { ...m, orbitState: live?.orbitState || m.orbitState, animState: live?.animState || m.animState };
    selectedIdsRef.current.clear(); pivotRef.current = null; setSelectedModelId(null);
    setModelAutoSpin(spinOverride !== null ? spinOverride : Boolean(merged.orbitState?.spinning));
    setModelAutoPlayAnim(playOverride !== null ? playOverride : Boolean(merged.animState?.hasAnimations && merged.animState?.playing));
    setEditingModel(merged);
  }, []);

  const selectToolCleanly = useCallback((nextTool) => {
    if (editingModelRef.current) { modelViewerCommitRef.current?.(); selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; }
    polygonDraftRef.current = null; isolatedGroupIdRef.current = null; setOutlineMenuOpen(false);
    setTool(nextTool); needsRenderRef.current = true;
  }, []);

  useEffect(() => {
    const inkModels = strokesRef.current.filter((s) => s.type === 'model3d' && s.colorId === 'ink'); if (!inkModels.length) return;
    const hex = getAdaptiveColor('ink', theme); let cancelled = false, changedSync = false;
    strokesRef.current = strokesRef.current.map((s) => {
      if (s.type !== 'model3d' || s.colorId !== 'ink' || s.format === 'glb') return s;
      try {
        changedSync = true;
        const rw = s.proceduralKind === 'xy-plane' ? Math.max(256, Math.min(768, Math.round(512 * ((s.w || 1) / Math.max(1, s.h || 1))))) : 512;
        const nextSrc = s.format === 'procedural' ? renderProceduralToSnapshot(s.proceduralKind, hex, s.orbitState, rw, 512) : renderObjToSnapshot(s.objText, hex, s.orbitState, 512, 512);
        const next = { ...s, src: nextSrc }; ensureImageLoaded(next); return next;
      } catch { return s; }
    });
    if (changedSync) needsRenderRef.current = true;
    const inkGlbs = inkModels.filter((s) => s.format === 'glb' && s.glbBase64);
    if (inkGlbs.length) {
      (async () => {
        for (const m of inkGlbs) {
          if (cancelled) return;
          try {
            const live = getBackgroundModelLiveState(m);
            const { dataUrl } = await renderModelToSnapshot(m, hex, live?.orbitState || m.orbitState, live?.animState?.time ?? m.animState?.time ?? 0, 512, 512);
            if (cancelled) return;
            strokesRef.current = strokesRef.current.map((s) => { if (s.id !== m.id) return s; const next = { ...s, src: dataUrl }; ensureImageLoaded(next); return next; });
            needsRenderRef.current = true;
          } catch {}
        }
      })();
    }
    return () => { cancelled = true; };
  }, [theme, ensureImageLoaded]);

  const syncActivePageFromRefs = useCallback(() => {
    const idx = activePageIdxRef.current, pages = pagesRef.current;
    if (pages[idx]) pages[idx] = { ...pages[idx], strokes: strokesRef.current, camera: { ...cameraRef.current } };
  }, []);
  const syncPagesUI = useCallback(() => { setPagesState([...pagesRef.current]); setActivePageIdx(activePageIdxRef.current); }, []);
  const getOrderedVisualPageIndices = useCallback(() => {
    const pages = pagesRef.current, secs = sectionsRef.current, order = [], seen = new Set();
    for (const sec of secs) pages.forEach((p, i) => { if (p.sectionId === sec.id) { order.push(i); seen.add(i); } });
    pages.forEach((_, i) => { if (!seen.has(i)) order.push(i); });
    return order;
  }, []);

  const clonePagesMeta = (pages) => pages.map((p) => ({ ...p, camera: p.camera ? { ...p.camera } : { x: 0, y: 0, zoom: DEFAULT_ZOOM } }));
  const cloneSectionsMeta = (secs) => secs.map((s) => ({ ...s }));
  const pushDocHistory = useCallback((entry) => { docHistoryRef.current.past.push(entry); if (docHistoryRef.current.past.length > 120) docHistoryRef.current.past.shift(); docHistoryRef.current.future = []; }, []);

  const applyStructureSnapshot = useCallback((pagesSnap, activeIdxSnap, secsSnap) => {
    const nextPages = clonePagesMeta(pagesSnap), safeIdx = Math.max(0, Math.min(nextPages.length - 1, activeIdxSnap));
    pagesRef.current = nextPages; activePageIdxRef.current = safeIdx;
    const p = nextPages[safeIdx]; strokesRef.current = p?.strokes || []; strokesRef.current.forEach(ensureImageLoaded);
    pruneBgModelsToCurrentPage(); cameraRef.current = p?.camera ? { ...p.camera } : { x: 0, y: 0, zoom: DEFAULT_ZOOM };
    const nextSecs = cloneSectionsMeta(secsSnap); sectionsRef.current = nextSecs; setSections(nextSecs);
    selectedIdsRef.current.clear(); pivotRef.current = null; isolatedGroupIdRef.current = null;
    setSelectedPageIds(new Set()); setEditingText(null); setEditingModel(null); setModelAutoSpin(false); setModelAutoPlayAnim(false);
    markDirty(true); syncPagesUI(); syncFlags(); needsRenderRef.current = true;
  }, [ensureImageLoaded, markDirty, pruneBgModelsToCurrentPage, syncFlags, syncPagesUI]);

  const switchToPage = useCallback((targetIdx) => {
    const pages = pagesRef.current; if (targetIdx < 0 || targetIdx >= pages.length) return;
    if (editingModelRef.current) modelViewerCommitRef.current?.();
    captureLiveModelsOnCurrentPage(); syncActivePageFromRefs(); activePageIdxRef.current = targetIdx;
    const p = pages[targetIdx]; strokesRef.current = p.strokes || []; strokesRef.current.forEach(ensureImageLoaded);
    pruneBgModelsToCurrentPage(); cameraRef.current = p.camera ? { ...p.camera } : { x: 0, y: 0, zoom: DEFAULT_ZOOM };
    selectedIdsRef.current.clear(); pivotRef.current = null; isolatedGroupIdRef.current = null;
    activeStrokeRef.current = null; lassoRef.current = null; marqueeRectRef.current = null; polygonDraftRef.current = null;
    setEditingText(null); setEditingModel(null); setModelAutoSpin(false); setModelAutoPlayAnim(false); syncPagesUI(); syncFlags(); needsRenderRef.current = true;
  }, [captureLiveModelsOnCurrentPage, ensureImageLoaded, pruneBgModelsToCurrentPage, syncActivePageFromRefs, syncFlags, syncPagesUI]);

  const handleAddBlankPage = useCallback(() => {
    syncActivePageFromRefs();
    const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current);
    const curPage = pagesRef.current[prevIdx], insertIdx = prevIdx + 1, newPage = createBlankPage(`Page ${pagesRef.current.length + 1}`, curPage?.sectionId || DEFAULT_SECTION_ID);
    const nextPages = [...pagesRef.current.slice(0, insertIdx), newPage, ...pagesRef.current.slice(insertIdx)];
    pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: clonePagesMeta(nextPages), nextActiveIdx: insertIdx, nextSections: prevSecs });
    pagesRef.current = nextPages; markDirty(true); switchToPage(insertIdx); showToast(`Page ${insertIdx + 1} added`);
  }, [markDirty, pushDocHistory, showToast, switchToPage, syncActivePageFromRefs]);

  const handlePrevPage = useCallback(() => { const o = getOrderedVisualPageIndices(), pos = o.indexOf(activePageIdxRef.current); if (pos > 0) switchToPage(o[pos - 1]); }, [getOrderedVisualPageIndices, switchToPage]);
  const handleNextPage = useCallback(() => { const o = getOrderedVisualPageIndices(), pos = o.indexOf(activePageIdxRef.current); if (pos !== -1 && pos < o.length - 1) switchToPage(o[pos + 1]); else if (strokesRef.current.length > 0) handleAddBlankPage(); }, [getOrderedVisualPageIndices, handleAddBlankPage, switchToPage]);

  const handleDuplicatePage = useCallback((pageIdx) => {
    captureLiveModelsOnCurrentPage(); syncActivePageFromRefs(); const src = pagesRef.current[pageIdx]; if (!src) return;
    const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current), gMap = new Map();
    const cloned = (src.strokes || []).map((s) => { let gid; if (s.groupId) { if (!gMap.has(s.groupId)) gMap.set(s.groupId, `grp_${makeId()}`); gid = gMap.get(s.groupId); } const c = { ...cloneStrokeItem(s), id: makeId(), groupId: gid }; c.bounds = computeBounds(c); ensureImageLoaded(c); return c; });
    const dup = { id: makeId(), title: `${src.title || `Page ${pageIdx + 1}`} Copy`, strokes: cloned, camera: src.camera ? { ...src.camera } : { x: 0, y: 0, zoom: DEFAULT_ZOOM }, sectionId: src.sectionId || null };
    const ins = pageIdx + 1, nextPages = [...pagesRef.current.slice(0, ins), dup, ...pagesRef.current.slice(ins)];
    pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: clonePagesMeta(nextPages), nextActiveIdx: ins, nextSections: prevSecs });
    pagesRef.current = nextPages; markDirty(true); switchToPage(ins); showToast('Page Duplicated');
  }, [captureLiveModelsOnCurrentPage, ensureImageLoaded, markDirty, pushDocHistory, showToast, switchToPage, syncActivePageFromRefs]);

  const handleDeletePagesByIds = useCallback((idsToDeleteSet) => {
    if (!idsToDeleteSet || !idsToDeleteSet.size) return;
    captureLiveModelsOnCurrentPage(); syncActivePageFromRefs();
    const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current), activeId = pagesRef.current[prevIdx]?.id;
    let remaining = pagesRef.current.filter((p) => !idsToDeleteSet.has(p.id)), nextIdx = 0;
    if (remaining.length === 0) remaining = [createBlankPage('Page 1', prevSecs[0]?.id || DEFAULT_SECTION_ID)];
    else if (idsToDeleteSet.has(activeId)) nextIdx = Math.max(0, Math.min(remaining.length - 1, pagesRef.current.findIndex((p) => idsToDeleteSet.has(p.id))));
    else nextIdx = Math.max(0, remaining.findIndex((p) => p.id === activeId));
    pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: clonePagesMeta(remaining), nextActiveIdx: nextIdx, nextSections: prevSecs });
    pagesRef.current = remaining; setSelectedPageIds(new Set()); lastClickedPageIdRef.current = null;
    markDirty(true); switchToPage(nextIdx); showToast(idsToDeleteSet.size > 1 ? `Deleted ${idsToDeleteSet.size} pages` : 'Page Deleted');
  }, [captureLiveModelsOnCurrentPage, markDirty, pushDocHistory, showToast, switchToPage, syncActivePageFromRefs]);

  const handleDeletePage = useCallback((pageIdx) => { const target = pagesRef.current[pageIdx]; if (target) handleDeletePagesByIds(new Set([target.id])); }, [handleDeletePagesByIds]);

  const handleReorderPage = useCallback((sourceId, targetId, targetSectionId = undefined) => {
    if (!sourceId || sourceId === targetId) return;
    syncActivePageFromRefs();
    const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current);
    const activeId = pagesRef.current[prevIdx]?.id, list = [...pagesRef.current], fromIdx = list.findIndex((p) => p.id === sourceId); if (fromIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1), updatedMoved = { ...moved };
    if (targetSectionId !== undefined) updatedMoved.sectionId = targetSectionId;
    if (targetId) { const toIdx = list.findIndex((p) => p.id === targetId); if (toIdx !== -1) { if (targetSectionId === undefined) updatedMoved.sectionId = list[toIdx].sectionId || null; list.splice(toIdx, 0, updatedMoved); } else list.push(updatedMoved); } else list.push(updatedMoved);
    const nextIdx = Math.max(0, list.findIndex((p) => p.id === activeId));
    pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: clonePagesMeta(list), nextActiveIdx: nextIdx, nextSections: prevSecs });
    pagesRef.current = list; activePageIdxRef.current = nextIdx; markDirty(true); syncPagesUI(); syncFlags();
  }, [markDirty, pushDocHistory, syncActivePageFromRefs, syncFlags, syncPagesUI]);

  const handleReorderSection = useCallback((sourceSecId, targetSecId) => {
    if (!sourceSecId || !targetSecId || sourceSecId === targetSecId) return;
    syncActivePageFromRefs();
    const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current);
    const list = [...prevSecs], fromIdx = list.findIndex((s) => s.id === sourceSecId), toIdx = list.findIndex((s) => s.id === targetSecId); if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1); list.splice(toIdx, 0, moved);
    pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: prevPages, nextActiveIdx: prevIdx, nextSections: cloneSectionsMeta(list) });
    sectionsRef.current = list; setSections(list); markDirty(true); syncFlags();
  }, [markDirty, pushDocHistory, syncActivePageFromRefs, syncFlags]);

  const handleCreateSection = useCallback(() => {
    syncActivePageFromRefs();
    const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current);
    const nextSecs = [...prevSecs, { id: `sec_${makeId()}`, name: `Section ${prevSecs.length + 1}`, collapsed: false }];
    pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: prevPages, nextActiveIdx: prevIdx, nextSections: cloneSectionsMeta(nextSecs) });
    sectionsRef.current = nextSecs; setSections(nextSecs); markDirty(true); syncFlags();
  }, [markDirty, pushDocHistory, syncActivePageFromRefs, syncFlags]);

  const handleToggleSection = useCallback((secId) => setSections((prev) => prev.map((s) => (s.id === secId ? { ...s, collapsed: !s.collapsed } : s))), []);
  const handleRenameSectionLive = useCallback((secId, name) => { setSections((prev) => prev.map((s) => (s.id === secId ? { ...s, name } : s))); markDirty(true); }, [markDirty]);
  const handleCommitSectionRename = useCallback((secId, finalName) => {
    const startSnap = sectionRenameStartRef.current; sectionRenameStartRef.current = null;
    if (!startSnap || startSnap.id !== secId || startSnap.name === finalName) return;
    syncActivePageFromRefs();
    const pagesSnap = clonePagesMeta(pagesRef.current), curIdx = activePageIdxRef.current;
    const prevSecs = cloneSectionsMeta(sectionsRef.current.map((s) => (s.id === secId ? { ...s, name: startSnap.name } : s)));
    const nextSecs = cloneSectionsMeta(sectionsRef.current.map((s) => (s.id === secId ? { ...s, name: finalName } : s)));
    pushDocHistory({ kind: 'structure', prevPages: pagesSnap, prevActiveIdx: curIdx, prevSections: prevSecs, nextPages: pagesSnap, nextActiveIdx: curIdx, nextSections: nextSecs });
    sectionsRef.current = nextSecs; setSections(nextSecs); syncFlags();
  }, [pushDocHistory, syncActivePageFromRefs, syncFlags]);

  const handleDeleteSection = useCallback((secId) => {
    syncActivePageFromRefs();
    const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current);
    const nextPages = pagesRef.current.map((p) => (p.sectionId === secId ? { ...p, sectionId: null } : p)), nextSecs = prevSecs.filter((s) => s.id !== secId);
    pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: clonePagesMeta(nextPages), nextActiveIdx: prevIdx, nextSections: cloneSectionsMeta(nextSecs) });
    pagesRef.current = nextPages; sectionsRef.current = nextSecs; setSections(nextSecs); markDirty(true); syncPagesUI(); syncFlags();
  }, [markDirty, pushDocHistory, syncActivePageFromRefs, syncFlags, syncPagesUI]);

  const handleMovePageToSection = useCallback((pageId, secId) => {
    syncActivePageFromRefs();
    const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current);
    const nextPages = pagesRef.current.map((p) => (p.id === pageId ? { ...p, sectionId: secId || null } : p));
    pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: clonePagesMeta(nextPages), nextActiveIdx: prevIdx, nextSections: prevSecs });
    pagesRef.current = nextPages; markDirty(true); syncPagesUI(); syncFlags();
  }, [markDirty, pushDocHistory, syncActivePageFromRefs, syncFlags, syncPagesUI]);

  useEffect(() => {
    if (!panelDrag) return;
    const findDropTarget = (x, y, kind, sourceId) => {
      const els = document.elementsFromPoint(x, y);
      if (kind === 'page') {
        for (const el of els) { const pid = el.getAttribute?.('data-drop-page-id'); if (pid && pid !== sourceId) return { type: 'page', id: pid }; }
        for (const el of els) { const sid = el.getAttribute?.('data-drop-section-id'); if (sid) return { type: 'section', id: sid }; if (el.getAttribute?.('data-drop-ungrouped') === 'true') return { type: 'ungrouped', id: null }; }
      } else if (kind === 'section') {
        for (const el of els) { const sid = el.getAttribute?.('data-drop-section-id'); if (sid && sid !== sourceId) return { type: 'section', id: sid }; }
      }
      return null;
    };
    const onMove = (e) => {
      const cur = panelDragRef.current; if (!cur) return;
      const isActive = cur.active || Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY) > 6;
      const target = isActive ? findDropTarget(e.clientX, e.clientY, cur.kind, cur.id) : null;
      setPanelDrag((prev) => (prev ? { ...prev, curX: e.clientX, curY: e.clientY, active: isActive, target } : null));
    };
    const onUp = () => {
      const cur = panelDragRef.current; setPanelDrag(null); if (!cur || !cur.active) return;
      suppressPageClickRef.current = performance.now(); if (!cur.target) return;
      if (cur.kind === 'page') {
        if (cur.target.type === 'page') handleReorderPage(cur.id, cur.target.id);
        else if (cur.target.type === 'section') handleReorderPage(cur.id, null, cur.target.id);
        else if (cur.target.type === 'ungrouped') handleReorderPage(cur.id, null, null);
      } else if (cur.kind === 'section' && cur.target.type === 'section') handleReorderSection(cur.id, cur.target.id);
    };
    window.addEventListener('pointermove', onMove, { passive: true }); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); };
  }, [Boolean(panelDrag), handleReorderPage, handleReorderSection]);

  const registerRecentFile = useCallback(async ({ name, filePath = null, handle = null }) => {
    if (!filePath && !handle) return;
    const refId = filePath ? `path:${filePath}` : `handle:${name}_${Date.now().toString(36)}`;
    currentBoardNameRef.current = name || getFileNameFromPath(filePath);
    if (handle) await idbPutHandle(refId, handle);
    const entry = { id: refId, name: currentBoardNameRef.current, filePath: filePath || null, hasHandle: Boolean(handle), updatedAt: Date.now() };
    const existing = loadRecentFilesList().filter((it) => !(filePath && it.filePath === filePath) && !(handle && !filePath && it.name === entry.name && it.hasHandle) && it.id !== entry.id);
    setRecentFiles(saveRecentFilesList([entry, ...existing]));
  }, []);
  const removeRecentFile = useCallback(async (id) => { setRecentFiles(saveRecentFilesList(loadRecentFilesList().filter((i) => i.id !== id))); await idbDeleteHandle(id); }, []);
  const refreshRecentFiles = useCallback(async () => {
    const list = loadRecentFilesList(), tauri = getTauriApi(); if (!tauri?.fs?.exists) { setRecentFiles(list); return; }
    const valid = []; for (const it of list) { if (!it.filePath) { valid.push(it); continue; } try { if (await tauri.fs.exists(it.filePath)) valid.push(it); } catch { valid.push(it); } }
    setRecentFiles(saveRecentFilesList(valid));
  }, []);

  const commitStrokes = useCallback((nextStrokes) => {
    const pageId = pagesRef.current[activePageIdxRef.current]?.id;
    pushDocHistory({ kind: 'strokes', pageId, prevStrokes: strokesRef.current, nextStrokes });
    strokesRef.current = nextStrokes;
    if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = nextStrokes;
    markDirty(true); needsRenderRef.current = true; syncFlags();
  }, [markDirty, pushDocHistory, syncFlags]);

  const handleZoomFit = useCallback(() => {
    const b = getCombinedBounds(strokesRef.current);
    if (!b) { cameraRef.current = { x: 0, y: 0, zoom: DEFAULT_ZOOM }; needsRenderRef.current = true; syncFlags(); return; }
    const pad = 80, bw = Math.max(10, b.maxX - b.minX), bh = Math.max(10, b.maxY - b.minY);
    const zoom = Math.max(0.1, Math.min(3, Math.min(Math.max(100, window.innerWidth - pad * 2) / bw, Math.max(100, window.innerHeight - pad * 2) / bh)));
    cameraRef.current = { zoom, x: window.innerWidth * 0.5 - (b.minX + b.maxX) * 0.5 * zoom, y: window.innerHeight * 0.5 - (b.minY + b.maxY) * 0.5 * zoom };
    needsRenderRef.current = true; syncFlags();
  }, [syncFlags]);

  const loadParsedBoard = useCallback((parsed, displayName, { autoFit = false } = {}) => {
    pruneBackgroundModels(new Set());
    if (parsed.theme && CANVAS_THEMES[parsed.theme]) setTheme(parsed.theme);
    if (parsed.gridMode) setGridMode(parsed.gridMode);
    if (DOCK_POSITIONS.includes(parsed.dockPosition)) setDockPosition(parsed.dockPosition);
    const loadedSections = Array.isArray(parsed.sections) ? parsed.sections : [];
    setSections(loadedSections); sectionsRef.current = loadedSections;

    let loadedPages;
    if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
      loadedPages = parsed.pages.map((p, idx) => ({
        id: p.id || makeId(), title: p.title || `Page ${idx + 1}`, sectionId: p.sectionId || null,
        camera: p.camera && typeof p.camera.zoom === 'number' ? { ...p.camera } : { x: 0, y: 0, zoom: DEFAULT_ZOOM },
        strokes: Array.isArray(p.strokes) ? p.strokes.map((s) => { const it = { ...s, bounds: computeBounds(s) }; ensureImageLoaded(it); return it; }) : [],
      }));
    } else {
      const legacy = Array.isArray(parsed.strokes) ? parsed.strokes.map((s) => { const it = { ...s, bounds: computeBounds(s) }; ensureImageLoaded(it); return it; }) : [];
      loadedPages = [{ id: makeId(), title: 'Page 1', sectionId: null, camera: parsed.camera && typeof parsed.camera.zoom === 'number' ? { ...parsed.camera } : { x: 0, y: 0, zoom: DEFAULT_ZOOM }, strokes: legacy }];
    }
    const startIdx = Math.max(0, Math.min(loadedPages.length - 1, Number(parsed.activePageIndex) || 0));
    pagesRef.current = loadedPages; activePageIdxRef.current = startIdx;
    docHistoryRef.current = { past: [], future: [] };
    strokesRef.current = loadedPages[startIdx].strokes; cameraRef.current = { ...loadedPages[startIdx].camera };
    selectedIdsRef.current.clear(); pivotRef.current = null; isolatedGroupIdRef.current = null;
    setSelectedPageIds(new Set()); lastClickedPageIdRef.current = null;
    setEditingModel(null); setModelAutoSpin(false); setModelAutoPlayAnim(false);
    currentBoardIdRef.current = makeId(); currentBoardNameRef.current = displayName || 'Untitled';
    markDirty(false); setShowStartModal(false); syncPagesUI();
    if (autoFit) handleZoomFit(); else { syncFlags(); needsRenderRef.current = true; }
    showToast(`Opened: ${currentBoardNameRef.current}`);
  }, [ensureImageLoaded, handleZoomFit, markDirty, showToast, syncFlags, syncPagesUI]);

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}');
      if (p.theme && CANVAS_THEMES[p.theme]) setTheme(p.theme);
      if (GRID_ORDER.includes(p.gridMode)) setGridMode(p.gridMode);
      if (DOCK_POSITIONS.includes(p.dockPosition)) setDockPosition(p.dockPosition);
      if (typeof p.dockMagnifyEnabled === 'boolean') setDockMagnifyEnabled(p.dockMagnifyEnabled);
      if (typeof p.showDirtyDot === 'boolean') setShowDirtyDot(p.showDirtyDot);
      if (typeof p.showClock === 'boolean') setShowClock(p.showClock);
      if (typeof p.ghostStylusEnabled === 'boolean') setGhostStylusEnabled(p.ghostStylusEnabled);
      if (typeof p.penTrailEnabled === 'boolean') setPenTrailEnabled(p.penTrailEnabled);
      if (typeof p.penTrailThickness === 'number') setPenTrailThickness(p.penTrailThickness);
      if (typeof p.penTrailLength === 'number') setPenTrailLength(p.penTrailLength);
      if (p.laserType === 'neon' || p.laserType === 'pen') setLaserType(p.laserType);
      if (p.laserConfigs && typeof p.laserConfigs === 'object') {
        setLaserConfigs({ neon: { ...DEFAULT_LASER_CONFIGS.neon, ...(p.laserConfigs.neon || {}) }, pen: { ...DEFAULT_LASER_CONFIGS.pen, ...(p.laserConfigs.pen || {}) } });
      }
      if (p.customSwatchOverrides && typeof p.customSwatchOverrides === 'object') {
        setCustomSwatchOverrides({ dark: p.customSwatchOverrides.dark || {}, light: p.customSwatchOverrides.light || {} });
      }
    } catch {}
    refreshRecentFiles(); syncFlags(); needsRenderRef.current = true;

    const openDirect = async (rawPayload) => {
      if (!rawPayload) return;
      const tauri = getTauriApi(), inv = tauri?.core?.invoke || tauri?.tauri?.invoke;
      let fp = typeof rawPayload === 'string' ? normalizeLaunchPath(rawPayload) : normalizeLaunchPath(rawPayload?.path || '');
      let textContent = typeof rawPayload === 'object' && typeof rawPayload?.content === 'string' ? rawPayload.content : null;
      if (!textContent && fp && tauri?.fs?.readTextFile) { try { textContent = await tauri.fs.readTextFile(fp); } catch {} }
      if (!textContent && fp && inv) {
        for (const cmd of ['read_opened_file', 'read_file_text', 'get_opened_file_content']) {
          try { const res = await inv(cmd, { path: fp }).catch(() => null); if (typeof res === 'string' && res.trim().startsWith('{')) { textContent = res; break; } } catch {}
        }
      }
      if (!textContent) { if (fp) showToast('Could not read opened file'); return; }
      try {
        const parsed = JSON.parse(textContent);
        if (fp) { tauriFilePathRef.current = fp; fileHandleRef.current = null; }
        const name = fp ? getFileNameFromPath(fp) : (rawPayload?.name || 'Opened Board');
        loadParsedBoard(parsed, name, { autoFit: true });
        if (fp) await registerRecentFile({ name, filePath: fp });
      } catch { showToast('Invalid .srknotes file'); }
    };

    if (typeof window !== 'undefined' && window.launchQueue?.setConsumer) {
      window.launchQueue.setConsumer(async (lp) => {
        const h = lp?.files?.[0]; if (!h) return;
        try {
          const parsed = JSON.parse(await (await h.getFile()).text());
          fileHandleRef.current = h; tauriFilePathRef.current = null;
          loadParsedBoard(parsed, h.name, { autoFit: true }); await registerRecentFile({ name: h.name, handle: h });
        } catch {}
      });
    }

    let unlistenOpen = null, unlistenSingle = null, unlistenClose = null;
    (async () => {
      if (window.__LAUNCH_FILE_CONTENT__) { await openDirect({ path: window.__LAUNCH_FILE__ || '', content: window.__LAUNCH_FILE_CONTENT__ }); return; }
      const params = new URLSearchParams(window.location.search);
      const dp = window.__LAUNCH_FILE__ || params.get('file') || params.get('open');
      if (dp) { await openDirect(dp); return; }
      const tauri = getTauriApi(); if (!tauri) return;
      try { const inv = tauri.core?.invoke || tauri?.tauri?.invoke; const p = inv ? await inv('get_opened_file').catch(() => null) : null; if (p) { await openDirect(p); return; } } catch {}
      try { if (tauri.cli?.getMatches) { const m = await tauri.cli.getMatches(); const p = m?.args?.file?.value || m?.args?.path?.value || m?.args?.[0]?.value; if (typeof p === 'string' && p.trim()) { await openDirect(p); return; } } } catch {}
      try {
        if (tauri.event?.listen) {
          unlistenOpen = await tauri.event.listen('open-file', (ev) => { const payload = ev.payload; if (payload) openDirect(typeof payload === 'string' ? payload : payload?.path ? payload : payload?.file); });
          unlistenSingle = await tauri.event.listen('single-instance', (ev) => { const args = ev.payload?.args || ev.payload; if (Array.isArray(args)) { const found = args.find((a) => typeof a === 'string' && /\.(srknotes|json)["']?$/i.test(a.trim())); if (found) openDirect(found); } });
        }
      } catch {}
      try {
        const win = tauri.window?.getCurrentWindow?.() || tauri.webviewWindow?.getCurrentWebviewWindow?.() || tauri.window?.appWindow;
        if (win?.onCloseRequested) { unlistenClose = await win.onCloseRequested((event) => { if (bypassCloseConfirmRef.current) return; if (isDirtyRef.current) { event.preventDefault(); setShowClosePrompt(true); } }); }
      } catch {}
    })();

    const onBeforeUnload = (e) => { if (bypassCloseConfirmRef.current) return; if (isDirtyRef.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (typeof unlistenOpen === 'function') unlistenOpen();
      if (typeof unlistenSingle === 'function') unlistenSingle();
      if (typeof unlistenClose === 'function') unlistenClose();
      if (glbRecolorTimerRef.current) clearTimeout(glbRecolorTimerRef.current);
      if (wheelHoverTimerRef.current) clearTimeout(wheelHoverTimerRef.current);
      if (toolHoverTimerRef.current) clearTimeout(toolHoverTimerRef.current);
      pruneBackgroundModels(new Set());
    };
  }, [loadParsedBoard, refreshRecentFiles, registerRecentFile, showToast, syncFlags]);

  useEffect(() => {
    const updateClock = () => {
      try { setClockText(new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()); }
      catch { setClockText(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()); }
    };
    updateClock();
    const id = setInterval(updateClock, 5000);
    return () => clearInterval(id);
  }, []);

  const performTauriWindowClose = useCallback(async () => {
    bypassCloseConfirmRef.current = true; setShowClosePrompt(false);
    const tauri = getTauriApi(), win = tauri?.window?.getCurrentWindow?.() || tauri?.webviewWindow?.getCurrentWebviewWindow?.() || tauri?.window?.appWindow;
    if (win?.destroy) { try { await win.destroy(); return; } catch {} }
    if (win?.close) { try { await win.close(); return; } catch {} }
    window.close();
  }, []);

  const resetCanvasState = useCallback(() => {
    pruneBackgroundModels(new Set());
    currentBoardIdRef.current = makeId(); currentBoardNameRef.current = 'Untitled'; fileHandleRef.current = null; tauriFilePathRef.current = null;
    const defSec = createDefaultSection(), first = createBlankPage('Page 1', defSec.id);
    pagesRef.current = [first]; activePageIdxRef.current = 0; setSections([defSec]); sectionsRef.current = [defSec];
    docHistoryRef.current = { past: [], future: [] }; strokesRef.current = first.strokes; cameraRef.current = { ...first.camera };
    selectedIdsRef.current.clear(); pivotRef.current = null; isolatedGroupIdRef.current = null; markDirty(false);
    setSelectedPageIds(new Set()); lastClickedPageIdRef.current = null; setPageOverviewOpen(false); setColorWheelOpen(false); setToolSettingsOpen(null);
    setEditingModel(null); setModelAutoSpin(false); setModelAutoPlayAnim(false);
    syncPagesUI(); syncFlags(); needsRenderRef.current = true;
  }, [markDirty, syncFlags, syncPagesUI]);

  const handleCreateNewBoard = useCallback(() => { const wasOn = !showStartModalRef.current; resetCanvasState(); setShowStartModal(false); setShowNewBoardPrompt(false); if (wasOn) showToast('New Board'); }, [resetCanvasState, showToast]);
  const handleResetToStartScreen = useCallback(() => { resetCanvasState(); setShowNewBoardPrompt(false); refreshRecentFiles(); setStartSearch(''); setShowStartModal(true); }, [refreshRecentFiles, resetCanvasState]);
  const handleRequestNewBoard = useCallback(() => { syncActivePageFromRefs(); if (pagesRef.current.some((p) => p.strokes.length > 0) || isDirtyRef.current) setShowNewBoardPrompt(true); else handleResetToStartScreen(); }, [handleResetToStartScreen, syncActivePageFromRefs]);

  const handleOpenRecentBoard = useCallback(async (entry) => {
    if (!entry) return; const tauri = getTauriApi();
    if (entry.filePath && tauri?.fs?.readTextFile) {
      try {
        if (tauri.fs.exists && !(await tauri.fs.exists(entry.filePath))) { await removeRecentFile(entry.id); showToast('File deleted from drive'); return; }
        const parsed = JSON.parse(await tauri.fs.readTextFile(entry.filePath)); tauriFilePathRef.current = entry.filePath; fileHandleRef.current = null;
        const name = getFileNameFromPath(entry.filePath); loadParsedBoard(parsed, name); await registerRecentFile({ name, filePath: entry.filePath }); return;
      } catch { await removeRecentFile(entry.id); showToast('File no longer exists'); return; }
    }
    if (entry.hasHandle) {
      try {
        const handle = await idbGetHandle(entry.id); if (!handle) { await removeRecentFile(entry.id); showToast('File reference expired'); return; }
        if (handle.queryPermission && handle.requestPermission && (await handle.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') { showToast('Permission denied'); return; }
        const parsed = JSON.parse(await (await handle.getFile()).text()); fileHandleRef.current = handle; tauriFilePathRef.current = null;
        loadParsedBoard(parsed, handle.name); await registerRecentFile({ name: handle.name, handle }); return;
      } catch { await removeRecentFile(entry.id); showToast('File deleted or moved'); return; }
    }
    await removeRecentFile(entry.id); showToast('File not found');
  }, [loadParsedBoard, registerRecentFile, removeRecentFile, showToast]);

  useEffect(() => { saveToStorage(); }, [theme, gridMode, dockPosition, dockMagnifyEnabled, customSwatchOverrides, showDirtyDot, showClock, ghostStylusEnabled, penTrailEnabled, penTrailThickness, penTrailLength, laserType, laserConfigs, saveToStorage]);
  const screenToWorld = useCallback((sx, sy) => ({ x: (sx - cameraRef.current.x) / cameraRef.current.zoom, y: (sy - cameraRef.current.y) / cameraRef.current.zoom }), []);

  const handleSpawnCalculator = useCallback(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280, vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    setCalculators((prev) => {
      const idx = prev.length, w = 312, h = 460;
      const baseX = Math.max(12, Math.min(vw - w - 12, vw - w - 24 - idx * 28));
      const baseY = Math.max(56, Math.min(vh - h - 12, vh - h - 24 - idx * 28));
      const id = `calc_${makeId()}`; setActiveCalcId(id);
      return [...prev, { id, x: baseX, y: baseY, w, h }];
    });
  }, []);

const handleSendCalcResultToCanvas = useCallback((valueText) => {
    const fs = strokeSizeToFontSize(stateRef.current.strokeSize) * 4;
    const mode = isDarkTheme(stateRef.current.theme) ? 'dark' : 'light';
    const col = customSwatchOverrides[mode]?.green || getThemeSwatchDefaults(stateRef.current.theme).green;
    const textStr = String(valueText);
    const tb = measureTextBox(textStr, fs);
    const padX = Math.round(fs * 0.28);
    const padY = Math.round(fs * 0.18);
    const boxW = tb.w + padX * 2;
    const boxH = tb.h + padY * 2;
    const strokes = strokesRef.current;
    let boxX, boxY;
    if (strokes.length > 0) {
      const last = strokes[strokes.length - 1];
      const lastItems = last.groupId ? strokes.filter((s) => s.groupId === last.groupId) : [last];
      const b = getCombinedBounds(lastItems) || last.bounds || computeBounds(last);
      boxX = b.maxX + 10 / cameraRef.current.zoom;
      boxY = (b.minY + b.maxY) * 0.5 - boxH * 0.5;
    } else {
      const c = screenToWorld(window.innerWidth * 0.5, window.innerHeight * 0.5);
      boxX = c.x;
      boxY = c.y - boxH * 0.5;
    }
    const grpId = `grp_${makeId()}`;
    const rectItem = {
      id: makeId(),
      type: 'draw',
      shapeMode: 'rect',
      groupId: grpId,
      colorId: col,
      size: 4,
      dash: 'solid',
      fill: 'semi',
      closed: true,
      snapped: true,
      points: buildShapePoints('rect', { x: boxX, y: boxY }, { x: boxX + boxW, y: boxY + boxH }, false),
    };
    rectItem.bounds = computeBounds(rectItem);
    const textItem = {
      id: makeId(),
      type: 'text',
      groupId: grpId,
      text: textStr,
      x: boxX + padX,
      y: boxY + padY,
      fontSize: fs,
      colorId: col,
      rotation: 0,
    };
    textItem.bounds = computeBounds(textItem);
    commitStrokes([...strokes, rectItem, textItem]);
    showToast(`Added "${textStr}" to canvas`);
  }, [commitStrokes, customSwatchOverrides, screenToWorld, showToast]);
  
  const handleResetToolDefaults = useCallback((targetKey) => {
    if (targetKey === 'draw') { setStrokeSize(4); setGhostStylusEnabled(false); setPenTrailEnabled(true); setPenTrailThickness(1.0); setPenTrailLength(480); showToast('Pen reset to default'); }
    else if (targetKey === 'pencil') { setStrokeSize(4); setGhostStylusEnabled(false); showToast('Pencil reset to default'); }
    else if (targetKey === 'laser:neon') { setLaserConfigs((p) => ({ ...p, neon: { ...DEFAULT_LASER_CONFIGS.neon } })); setGhostStylusEnabled(false); showToast('Neon Laser reset to default'); }
    else if (targetKey === 'laser:pen') { setLaserConfigs((p) => ({ ...p, pen: { ...DEFAULT_LASER_CONFIGS.pen } })); setGhostStylusEnabled(false); showToast('Pen Laser reset to default'); }
  }, [showToast]);

  const consumeNextShapeColor = useCallback(() => { const c = getNextSnapContrastColor(stateRef.current.toolColors.draw, stateRef.current.theme, snapCycleIdxRef.current); snapCycleIdxRef.current = (snapCycleIdxRef.current + 1) % 3; return c; }, []);
  const consumeRandomHighContrastColor = useCallback(() => { const h = getRandomContrastingColor(stateRef.current.theme, lastRandomAccentHexRef.current); lastRandomAccentHexRef.current = h; return h; }, []);

  const activateShapeTool = useCallback((shapeTool, { oneShot = false, toastLabel = null } = {}) => {
    if (editingModelRef.current) { modelViewerCommitRef.current?.(); selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; }
    polygonDraftRef.current = null; isolatedGroupIdRef.current = null; setOutlineMenuOpen(false);
    if (oneShot && !['rect', 'circle', ...PROCEDURAL_3D_TOOLS].includes(stateRef.current.tool)) prevToolBeforeOneShotRef.current = stateRef.current.tool;
    const c = getContrastingShapeColor(stateRef.current.toolColors.draw, stateRef.current.toolColors.shape);
    setToolColors((prev) => (prev.shape === c ? prev : { ...prev, shape: c })); setTool(shapeTool); if (toastLabel) showToast(toastLabel);
  }, [showToast]);

  const clearPieTimers = useCallback(() => { if (pieSelectTimerRef.current) { clearTimeout(pieSelectTimerRef.current); pieSelectTimerRef.current = null; } if (pieCloseTimerRef.current) { clearTimeout(pieCloseTimerRef.current); pieCloseTimerRef.current = null; } piePendingIdxRef.current = -1; }, []);
  const closePieMenuClockwise = useCallback(() => {
    if (pieSelectTimerRef.current) { clearTimeout(pieSelectTimerRef.current); pieSelectTimerRef.current = null; }
    piePendingIdxRef.current = -1; if (!pieMenuRef.current || pieMenuRef.current.closing) return;
    setPieMenu((prev) => (prev ? { ...prev, closing: true } : null));
    if (pieCloseTimerRef.current) clearTimeout(pieCloseTimerRef.current);
    pieCloseTimerRef.current = setTimeout(() => { pieCloseTimerRef.current = null; setPieMenu(null); }, 540);
  }, []);
  const openPieMenuAt = useCallback((x, y, triggeredBy) => {
    if (editingModelRef.current) { modelViewerCommitRef.current?.(); selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; }
    clearPieTimers(); setPieMenu({ x, y, activeIndex: -1, triggeredBy, closing: false, key: Date.now() });
  }, [clearPieTimers]);
  const selectToolFromPie = useCallback((id) => {
    laserHoverTrailRef.current = []; if (activeLaserRef.current) { laserStrokesRef.current.push(activeLaserRef.current); activeLaserRef.current = null; laserLastActivityRef.current = performance.now(); }
    if (id === 'calculator') { handleSpawnCalculator(); closePieMenuClockwise(); return; }
    if (id === 'arrow') activateShapeTool('arrow', { oneShot: false, toastLabel: 'Arrow Tool' });
    else if (id === 'resistor') activateShapeTool('resistor', { oneShot: false, toastLabel: 'Resistor Tool' });
    else if (id === 'polygon') activateShapeTool('polygon', { oneShot: false, toastLabel: 'Polygon Tool (Click vertices)' });
    else if (id === 'rect') activateShapeTool('rect', { oneShot: true, toastLabel: 'Rectangle (1x)' });
    else if (id === 'circle') activateShapeTool('circle', { oneShot: true, toastLabel: 'Ellipse (1x)' });
    else if (id === 'xy-plane') activateShapeTool('xy-plane', { oneShot: true, toastLabel: 'XY Grid Plane (3D)' });
    else if (id === 'cube-xyz') activateShapeTool('cube-xyz', { oneShot: true, toastLabel: '3D XYZ Cube' });
    else if (id === 'cube-simple') activateShapeTool('cube-simple', { oneShot: true, toastLabel: '3D Cube' });
    else if (id === 'cylinder') activateShapeTool('cylinder', { oneShot: true, toastLabel: '3D Cylinder' });
    else selectToolCleanly(id);
    needsRenderRef.current = true; closePieMenuClockwise();
  }, [activateShapeTool, closePieMenuClockwise, handleSpawnCalculator, selectToolCleanly]);
  useEffect(() => () => clearPieTimers(), [clearPieTimers]);

  const clearHamburgerTimers = useCallback(() => { if (hamburgerOpenTimerRef.current) { clearTimeout(hamburgerOpenTimerRef.current); hamburgerOpenTimerRef.current = null; } if (hamburgerCloseTimerRef.current) { clearTimeout(hamburgerCloseTimerRef.current); hamburgerCloseTimerRef.current = null; } }, []);
  const isUserActivelyDrawing = useCallback(() => Boolean(activeStrokeRef.current || activeLaserRef.current || isPanningRef.current || transformStateRef.current || insertSpaceRef.current || lassoRef.current || marqueeRectRef.current || preEraseSnapshotRef.current !== null || editingTextRef.current || polygonDraftRef.current), []);
  const openHamburgerAtButton = useCallback(() => { if (hamburgerBtnRef.current) { const r = hamburgerBtnRef.current.getBoundingClientRect(); setHamburgerAnchor({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }); } setHamburgerOpen(true); }, []);
  const handleHamburgerButtonEnter = useCallback((e) => {
    if (hamburgerCloseTimerRef.current) { clearTimeout(hamburgerCloseTimerRef.current); hamburgerCloseTimerRef.current = null; }
    if (hamburgerOpen || e.buttons !== 0 || isUserActivelyDrawing()) return;
    if (hamburgerOpenTimerRef.current) clearTimeout(hamburgerOpenTimerRef.current);
    hamburgerOpenTimerRef.current = setTimeout(() => { hamburgerOpenTimerRef.current = null; if (!isUserActivelyDrawing()) openHamburgerAtButton(); }, 500);
  }, [hamburgerOpen, isUserActivelyDrawing, openHamburgerAtButton]);
  const scheduleHamburgerClose = useCallback(() => {
    if (hamburgerOpenTimerRef.current) { clearTimeout(hamburgerOpenTimerRef.current); hamburgerOpenTimerRef.current = null; }
    if (hamburgerCloseTimerRef.current) clearTimeout(hamburgerCloseTimerRef.current);
    hamburgerCloseTimerRef.current = setTimeout(() => { hamburgerCloseTimerRef.current = null; setHamburgerOpen(false); }, 150);
  }, []);
  const handleHamburgerPanelEnter = useCallback(() => { if (hamburgerCloseTimerRef.current) { clearTimeout(hamburgerCloseTimerRef.current); hamburgerCloseTimerRef.current = null; } }, []);
  const handleHamburgerToggleClick = useCallback(() => { clearHamburgerTimers(); if (hamburgerOpen) setHamburgerOpen(false); else openHamburgerAtButton(); }, [clearHamburgerTimers, hamburgerOpen, openHamburgerAtButton]);
  const handleHamburgerDoubleClick = useCallback(() => { clearHamburgerTimers(); openHamburgerAtButton(); }, [clearHamburgerTimers, openHamburgerAtButton]);
  useEffect(() => { if (focusMode) { clearHamburgerTimers(); setHamburgerOpen(false); setPageOverviewOpen(false); setColorWheelOpen(false); setToolSettingsOpen(null); } }, [focusMode, clearHamburgerTimers]);
  useEffect(() => () => clearHamburgerTimers(), [clearHamburgerTimers]);

  const clearToolHoverTimer = useCallback(() => { if (toolHoverTimerRef.current) { clearTimeout(toolHoverTimerRef.current); toolHoverTimerRef.current = null; } }, []);
  const openToolSettingsAtPoint = useCallback((tid, cx, cy) => { setToolSettingsAnchor({ left: cx - 10, right: cx + 10, top: cy - 10, bottom: cy + 10 }); selectToolCleanly(tid); setToolSettingsOpen(tid); }, [selectToolCleanly]);
  const handleToolHoverEnter = useCallback((tid, e) => {
    clearToolHoverTimer(); if (e.buttons !== 0 || isUserActivelyDrawing()) return;
    const cx = e.clientX, cy = e.clientY;
    toolHoverTimerRef.current = setTimeout(() => { toolHoverTimerRef.current = null; if (!isUserActivelyDrawing()) openToolSettingsAtPoint(tid, lastPointerPosRef.current.x || cx, lastPointerPosRef.current.y || cy); }, 1000);
  }, [clearToolHoverTimer, isUserActivelyDrawing, openToolSettingsAtPoint]);

  const stopModelBackgroundField = useCallback((modelId, field) => {
    const curTheme = stateRef.current.theme;
    const updated = strokesRef.current.map((s) => {
      if (s.id !== modelId || s.type !== 'model3d') return s;
      const cap = captureBackgroundModelState(s, getAdaptiveColor(s.colorId, curTheme));
      const nextOrbit = { ...(cap?.orbitState || s.orbitState || {}) }, nextAnim = s.animState ? { ...(cap?.animState || s.animState) } : undefined;
      if (field === 'spin') nextOrbit.spinning = false;
      if (field === 'anim' && nextAnim) nextAnim.playing = false;
      if (Boolean(nextOrbit.spinning) || Boolean(nextAnim?.hasAnimations && nextAnim?.playing)) syncBackgroundModelState(s.id, nextOrbit, nextAnim);
      else disposeBackgroundModel(s.id);
      const next = { ...s, src: cap?.src || s.src, orbitState: nextOrbit, animState: nextAnim }; ensureImageLoaded(next); return next;
    });
    commitStrokes(updated); bumpModelOverlay(); needsRenderRef.current = true;
  }, [bumpModelOverlay, commitStrokes, ensureImageLoaded]);

  const refreshGlbSnapshotsForIds = useCallback((idsToRefresh, colorIdToUse) => {
    if (!idsToRefresh.length) return;
    const hex = getAdaptiveColor(colorIdToUse, stateRef.current.theme);
    (async () => {
      for (const id of idsToRefresh) {
        const target = strokesRef.current.find((s) => s.id === id && s.type === 'model3d' && s.format === 'glb'); if (!target) continue;
        try {
          const live = getBackgroundModelLiveState(target);
          const { dataUrl } = await renderModelToSnapshot(target, hex, live?.orbitState || target.orbitState, live?.animState?.time ?? target.animState?.time ?? 0, 512, 512);
          strokesRef.current = strokesRef.current.map((s) => { if (s.id !== id) return s; const next = { ...s, src: dataUrl }; ensureImageLoaded(next); return next; });
          needsRenderRef.current = true;
        } catch {}
      }
    })();
  }, [ensureImageLoaded]);

  const applyStyleToSelected = useCallback((patch) => {
    if (!selectedIdsRef.current.size) return;
    let changed = false; const glbIdsToRefresh = [];
    const updated = strokesRef.current.map((s) => {
      if (!selectedIdsRef.current.has(s.id) || s.type === 'image' || s.locked) return s;
      if (s.type === 'model3d') {
        if (patch.colorId === undefined) return s;
        changed = true;
        if (s.format === 'glb') { if (!isModelLivePlaying(s)) glbIdsToRefresh.push(s.id); return { ...s, colorId: patch.colorId }; }
        if (isModelLivePlaying(s)) return { ...s, colorId: patch.colorId };
        const hex = getAdaptiveColor(patch.colorId, stateRef.current.theme);
        const rw = s.proceduralKind === 'xy-plane' ? Math.max(256, Math.min(768, Math.round(512 * ((s.w || 1) / Math.max(1, s.h || 1))))) : 512;
        const newSrc = s.format === 'procedural' ? renderProceduralToSnapshot(s.proceduralKind, hex, s.orbitState, rw, 512) : renderObjToSnapshot(s.objText, hex, s.orbitState, 512, 512);
        const n = { ...s, colorId: patch.colorId, src: newSrc }; ensureImageLoaded(n); return n;
      }
      if (s.type === 'text') {
        const tp = {}; if (patch.colorId !== undefined) tp.colorId = patch.colorId; if (patch.size !== undefined) tp.fontSize = strokeSizeToFontSize(patch.size);
        if (!Object.keys(tp).length) return s; changed = true; const n = { ...s, ...tp }; n.bounds = computeBounds(n); return n;
      }
      if (s.type === 'coord-grid' || s.type === 'xy-plane' || s.type === 'resistor') {
        const gp = {}; if (patch.colorId !== undefined) gp.colorId = patch.colorId; if (patch.size !== undefined) gp.size = patch.size;
        if (!Object.keys(gp).length) return s; changed = true; const n = { ...s, ...gp }; n.bounds = computeBounds(n); return n;
      }
      changed = true; const n = { ...s, ...patch }; n.bounds = computeBounds(n); return n;
    });
    if (changed) { commitStrokes(updated); if (glbIdsToRefresh.length && patch.colorId !== undefined) refreshGlbSnapshotsForIds(glbIdsToRefresh, patch.colorId); }
  }, [commitStrokes, ensureImageLoaded, refreshGlbSnapshotsForIds]);

  const handleGroupSelected = useCallback(() => {
    const sel = selectedIdsRef.current; if (!sel.size) return;
    const items = strokesRef.current.filter((s) => sel.has(s.id)); if (items.length < 2) return;
    const ng = `grp_${makeId()}`;
    commitStrokes(strokesRef.current.map((s) => (sel.has(s.id) ? { ...s, groupId: ng } : s)));
    isolatedGroupIdRef.current = null; showToast(`Grouped ${items.length} items`);
  }, [commitStrokes, showToast]);
  const handleUngroupSelected = useCallback(() => {
    const sel = selectedIdsRef.current; if (!sel.size || !strokesRef.current.some((s) => sel.has(s.id) && s.groupId)) return;
    commitStrokes(strokesRef.current.map((s) => (sel.has(s.id) && s.groupId ? { ...s, groupId: undefined } : s)));
    isolatedGroupIdRef.current = null; showToast('Ungrouped');
  }, [commitStrokes, showToast]);

  const commitEditingText = useCallback((draft) => {
    if (!draft) return; const trimmed = draft.text.replace(/\s+$/g, '');
    if (!trimmed) { if (!draft.isNew) commitStrokes(strokesRef.current.filter((s) => s.id !== draft.id)); setEditingText(null); return; }
    if (draft.isNew) { const ni = { id: draft.id, type: 'text', text: trimmed, x: draft.x, y: draft.y, fontSize: draft.fontSize, colorId: draft.colorId, rotation: 0 }; ni.bounds = computeBounds(ni); commitStrokes([...strokesRef.current, ni]); }
    else commitStrokes(strokesRef.current.map((s) => { if (s.id !== draft.id) return s; const n = { ...s, text: trimmed }; n.bounds = computeBounds(n); return n; }));
    setEditingText(null); needsRenderRef.current = true;
  }, [commitStrokes]);
  useEffect(() => { if (editingText && textAreaRef.current) { const el = textAreaRef.current; el.focus(); el.setSelectionRange(el.value.length, el.value.length); const raf = requestAnimationFrame(() => textAreaRef.current?.focus()); return () => cancelAnimationFrame(raf); } }, [editingText?.id]);

  const handleSelectColor = useCallback((cid) => {
    const t = stateRef.current.tool, k = t === 'highlighter' ? 'highlighter' : t === 'laser' ? 'laser' : t === 'pencil' ? 'pencil' : SHAPE_TOOL_IDS.includes(t) ? 'shape' : 'draw';
    setToolColors((p) => ({ ...p, [k]: cid }));
    setEditingModel((prev) => (prev ? { ...prev, colorId: cid } : prev));
    if (selectedIdsRef.current.size > 0) applyStyleToSelected({ colorId: cid });
  }, [applyStyleToSelected]);

  const clearWheelHoverTimer = useCallback(() => { if (wheelHoverTimerRef.current) { clearTimeout(wheelHoverTimerRef.current); wheelHoverTimerRef.current = null; } }, []);
  const getSlotActiveColor = useCallback((slotId) => {
    const mode = isDarkTheme(stateRef.current.theme) ? 'dark' : 'light';
    return customSwatchOverrides[mode]?.[slotId] || getThemeSwatchDefaults(stateRef.current.theme)[slotId];
  }, [customSwatchOverrides]);
  const openColorWheelAtPoint = useCallback((slotId, cx, cy) => {
    setColorWheelAnchor({ left: cx - 10, right: cx + 10, top: cy - 10, bottom: cy + 10 });
    setWheelSlotId(slotId); handleSelectColor(getSlotActiveColor(slotId)); wheelHistoryPushedRef.current = false; setColorWheelOpen(true);
  }, [getSlotActiveColor, handleSelectColor]);
  const handleWheelSwatchClick = useCallback((slotId) => { clearWheelHoverTimer(); handleSelectColor(getSlotActiveColor(slotId)); setColorWheelOpen(false); }, [clearWheelHoverTimer, getSlotActiveColor, handleSelectColor]);
  const handleWheelSwatchDoubleClick = useCallback((slotId, e) => { clearWheelHoverTimer(); openColorWheelAtPoint(slotId, e.clientX, e.clientY); }, [clearWheelHoverTimer, openColorWheelAtPoint]);
  const handleWheelSwatchEnter = useCallback((slotId, e) => {
    clearWheelHoverTimer(); if (e.buttons !== 0 || isUserActivelyDrawing()) return;
    const cx = e.clientX, cy = e.clientY;
    wheelHoverTimerRef.current = setTimeout(() => { wheelHoverTimerRef.current = null; if (!isUserActivelyDrawing()) openColorWheelAtPoint(slotId, lastPointerPosRef.current.x || cx, lastPointerPosRef.current.y || cy); }, 1000);
  }, [clearWheelHoverTimer, isUserActivelyDrawing, openColorWheelAtPoint]);

  const handleCustomColorWheelChange = useCallback((hex) => {
    const targetSlot = stateRef.current.wheelSlotId || 'custom', mode = isDarkTheme(stateRef.current.theme) ? 'dark' : 'light';
    setCustomSwatchOverrides((prev) => ({ ...prev, [mode]: { ...(prev[mode] || {}), [targetSlot]: hex } }));
    const t = stateRef.current.tool, k = t === 'highlighter' ? 'highlighter' : t === 'laser' ? 'laser' : t === 'pencil' ? 'pencil' : SHAPE_TOOL_IDS.includes(t) ? 'shape' : 'draw';
    setToolColors((p) => ({ ...p, [k]: hex }));
    setEditingModel((prev) => (prev ? { ...prev, colorId: hex } : prev));
    if (selectedIdsRef.current.size > 0) {
      if (!wheelHistoryPushedRef.current) {
        wheelHistoryPushedRef.current = true;
        pushDocHistory({ kind: 'strokes', pageId: pagesRef.current[activePageIdxRef.current]?.id, prevStrokes: strokesRef.current, nextStrokes: strokesRef.current }); syncFlags();
      }
      const staticModelIdsToRefresh = []; let changed = false;
      const nextStrokes = strokesRef.current.map((s) => {
        if (!selectedIdsRef.current.has(s.id) || s.type === 'image' || s.locked) return s;
        changed = true;
        if (s.type === 'model3d') { if (!isModelLivePlaying(s)) staticModelIdsToRefresh.push(s.id); return { ...s, colorId: hex }; }
        return { ...s, colorId: hex };
      });
      if (changed) {
        strokesRef.current = nextStrokes;
        if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = nextStrokes;
        const lastHist = docHistoryRef.current.past[docHistoryRef.current.past.length - 1];
        if (lastHist && lastHist.kind === 'strokes') lastHist.nextStrokes = nextStrokes;
        markDirty(true); needsRenderRef.current = true;
      }
      if (staticModelIdsToRefresh.length) {
        if (glbRecolorTimerRef.current) clearTimeout(glbRecolorTimerRef.current);
        glbRecolorTimerRef.current = setTimeout(() => {
          glbRecolorTimerRef.current = null; const glbIds = [];
          const refreshed = strokesRef.current.map((s) => {
            if (!staticModelIdsToRefresh.includes(s.id) || s.type !== 'model3d') return s;
            if (s.format === 'glb') { glbIds.push(s.id); return s; }
            try {
              const rw = s.proceduralKind === 'xy-plane' ? Math.max(256, Math.min(768, Math.round(512 * ((s.w || 1) / Math.max(1, s.h || 1))))) : 512;
              const newSrc = s.format === 'procedural' ? renderProceduralToSnapshot(s.proceduralKind, hex, s.orbitState, rw, 512) : renderObjToSnapshot(s.objText, hex, s.orbitState, 512, 512);
              const next = { ...s, src: newSrc }; ensureImageLoaded(next); return next;
            } catch { return s; }
          });
          strokesRef.current = refreshed;
          if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = refreshed;
          needsRenderRef.current = true; if (glbIds.length) refreshGlbSnapshotsForIds(glbIds, hex);
        }, 80);
      }
    }
  }, [ensureImageLoaded, markDirty, pushDocHistory, refreshGlbSnapshotsForIds, syncFlags]);

  const handleResetColorSlot = useCallback((slotId) => {
    const mode = isDarkTheme(stateRef.current.theme) ? 'dark' : 'light', defHex = getThemeSwatchDefaults(stateRef.current.theme)[slotId];
    if (!defHex) return;
    setCustomSwatchOverrides((prev) => { const n = { ...(prev[mode] || {}) }; delete n[slotId]; return { ...prev, [mode]: n }; });
    handleSelectColor(defHex); showToast('Color reset to theme default');
  }, [handleSelectColor, showToast]);

  const handleSelectSize = useCallback((s) => { setStrokeSize(s); if (selectedIdsRef.current.size > 0) applyStyleToSelected({ size: s }); }, [applyStyleToSelected]);
  const handleCycleDash = useCallback(() => { const n = DASH_STYLES[(DASH_STYLES.findIndex((d) => d.id === stateRef.current.dashStyle) + 1) % DASH_STYLES.length].id; setDashStyle(n); if (selectedIdsRef.current.size > 0) applyStyleToSelected({ dash: n }); }, [applyStyleToSelected]);
  const handleCycleFill = useCallback(() => { const n = FILL_MODES[(FILL_MODES.findIndex((f) => f.id === stateRef.current.fillMode) + 1) % FILL_MODES.length].id; setFillMode(n); if (selectedIdsRef.current.size > 0) applyStyleToSelected({ fill: n }); showToast(`Fill: ${FILL_MODES.find((f) => f.id === n)?.label}`); }, [applyStyleToSelected, showToast]);
  const handleCycleDockPosition = useCallback(() => { const n = DOCK_POSITIONS[(DOCK_POSITIONS.indexOf(stateRef.current.dockPosition) + 1) % DOCK_POSITIONS.length]; setHamburgerOpen(false); setColorWheelOpen(false); setToolSettingsOpen(null); setDockPosition(n); showToast(`Dock: ${n.charAt(0).toUpperCase() + n.slice(1)}`); }, [showToast]);
  const handleCycleTheme = useCallback(() => { const n = THEME_ORDER[(THEME_ORDER.indexOf(stateRef.current.theme) + 1) % THEME_ORDER.length]; setTheme(n); showToast(`Theme: ${CANVAS_THEMES[n].label}`); }, [showToast]);

  const handleUndo = useCallback(() => {
    const entry = docHistoryRef.current.past.pop(); if (!entry) return;
    docHistoryRef.current.future.push(entry);
    if (entry.kind === 'structure') { applyStructureSnapshot(entry.prevPages, entry.prevActiveIdx, entry.prevSections); return; }
    const targetIdx = pagesRef.current.findIndex((p) => p.id === entry.pageId);
    if (targetIdx !== -1 && targetIdx !== activePageIdxRef.current) switchToPage(targetIdx);
    strokesRef.current = entry.prevStrokes;
    if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = entry.prevStrokes;
    strokesRef.current.forEach(ensureImageLoaded); pruneBgModelsToCurrentPage();
    selectedIdsRef.current.clear(); pivotRef.current = null; isolatedGroupIdRef.current = null; markDirty(true); needsRenderRef.current = true; syncFlags();
  }, [applyStructureSnapshot, ensureImageLoaded, markDirty, pruneBgModelsToCurrentPage, switchToPage, syncFlags]);

  const handleRedo = useCallback(() => {
    const entry = docHistoryRef.current.future.pop(); if (!entry) return;
    docHistoryRef.current.past.push(entry);
    if (entry.kind === 'structure') { applyStructureSnapshot(entry.nextPages, entry.nextActiveIdx, entry.nextSections); return; }
    const targetIdx = pagesRef.current.findIndex((p) => p.id === entry.pageId);
    if (targetIdx !== -1 && targetIdx !== activePageIdxRef.current) switchToPage(targetIdx);
    strokesRef.current = entry.nextStrokes;
    if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = entry.nextStrokes;
    strokesRef.current.forEach(ensureImageLoaded); pruneBgModelsToCurrentPage();
    selectedIdsRef.current.clear(); pivotRef.current = null; isolatedGroupIdRef.current = null; markDirty(true); needsRenderRef.current = true; syncFlags();
  }, [applyStructureSnapshot, ensureImageLoaded, markDirty, pruneBgModelsToCurrentPage, switchToPage, syncFlags]);

  const handleClearCanvas = useCallback(() => { if (!strokesRef.current.length) return; selectedIdsRef.current.clear(); pivotRef.current = null; isolatedGroupIdRef.current = null; pruneBackgroundModels(new Set()); commitStrokes([]); showToast('Page Cleared'); }, [commitStrokes, showToast]);
  const zoomAtPoint = useCallback((f, sx, sy) => { const cam = cameraRef.current, nz = Math.max(0.1, Math.min(8, cam.zoom * f)); cam.x = sx - ((sx - cam.x) / cam.zoom) * nz; cam.y = sy - ((sy - cam.y) / cam.zoom) * nz; cam.zoom = nz; needsRenderRef.current = true; syncFlags(); }, [syncFlags]);
  const handleZoomIn = useCallback(() => zoomAtPoint(1.2, window.innerWidth * 0.5, window.innerHeight * 0.5), [zoomAtPoint]);
  const handleZoomOut = useCallback(() => zoomAtPoint(1 / 1.2, window.innerWidth * 0.5, window.innerHeight * 0.5), [zoomAtPoint]);
  const handleZoomReset = useCallback(() => { const cam = cameraRef.current, cx = window.innerWidth * 0.5, cy = window.innerHeight * 0.5; cam.x = cx - ((cx - cam.x) / cam.zoom) * BASE_VIEW_SCALE; cam.y = cy - ((cy - cam.y) / cam.zoom) * BASE_VIEW_SCALE; cam.zoom = BASE_VIEW_SCALE; needsRenderRef.current = true; syncFlags(); }, [syncFlags]);
  const handleZoomFitSelected = useCallback(() => {
    const b = getCombinedBounds(strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id))); if (!b) { showToast('Select object(s) first'); return; }
    const pad = Math.max(96, Math.min(window.innerWidth, window.innerHeight) * 0.14), bw = Math.max(10, b.maxX - b.minX), bh = Math.max(10, b.maxY - b.minY);
    const zoom = Math.max(0.1, Math.min(4, Math.min(Math.max(100, window.innerWidth - pad * 2) / bw, Math.max(100, window.innerHeight - pad * 2) / bh)));
    cameraRef.current = { zoom, x: window.innerWidth * 0.5 - (b.minX + b.maxX) * 0.5 * zoom, y: window.innerHeight * 0.5 - (b.minY + b.maxY) * 0.5 * zoom }; needsRenderRef.current = true; syncFlags();
  }, [showToast, syncFlags]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedIdsRef.current.size) return;
    for (const id of selectedIdsRef.current) disposeBackgroundModel(id);
    const next = strokesRef.current.filter((s) => !selectedIdsRef.current.has(s.id));
    selectedIdsRef.current.clear(); pivotRef.current = null; commitStrokes(next);
  }, [commitStrokes]);

  const handleDuplicateSelected = useCallback(() => {
    const src = strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id)); if (!src.length) return;
    const offset = 24 / cameraRef.current.zoom, gMap = new Map();
    const cloned = src.map((s) => { let gid; if (s.groupId) { if (!gMap.has(s.groupId)) gMap.set(s.groupId, `grp_${makeId()}`); gid = gMap.get(s.groupId); } const c = translateItem({ ...cloneStrokeItem(s), id: makeId(), groupId: gid, locked: false }, offset, offset); ensureImageLoaded(c); return c; });
    selectedIdsRef.current = new Set(cloned.map((s) => s.id)); pivotRef.current = cloned[0]?.pivot ? { ...cloned[0].pivot } : null;
    commitStrokes([...strokesRef.current, ...cloned]); showToast(`Duplicated ${cloned.length} item(s)`);
  }, [commitStrokes, ensureImageLoaded, showToast]);

  const handleToggleLockSelected = useCallback((forceLock = null) => {
    const sel = selectedIdsRef.current; if (!sel.size) return;
    const selectedItems = strokesRef.current.filter((s) => sel.has(s.id)); if (!selectedItems.length) return;
    const shouldLock = forceLock !== null ? forceLock : !selectedItems.every((s) => s.locked);
    commitStrokes(strokesRef.current.map((s) => (sel.has(s.id) ? { ...s, locked: shouldLock } : s)));
    showToast(shouldLock ? `Locked ${selectedItems.length} item(s)` : `Unlocked ${selectedItems.length} item(s)`);
  }, [commitStrokes, showToast]);

  const handleLayerOrder = useCallback((action) => {
    const sel = selectedIdsRef.current; if (!sel.size) return;
    const list = [...strokesRef.current];
    if (action === 'front') commitStrokes([...list.filter((s) => !sel.has(s.id)), ...list.filter((s) => sel.has(s.id))]);
    else if (action === 'back') commitStrokes([...list.filter((s) => sel.has(s.id)), ...list.filter((s) => !sel.has(s.id))]);
    else if (action === 'forward') { for (let i = list.length - 2; i >= 0; i--) if (sel.has(list[i].id) && !sel.has(list[i + 1].id)) [list[i], list[i + 1]] = [list[i + 1], list[i]]; commitStrokes(list); }
    else if (action === 'backward') { for (let i = 1; i < list.length; i++) if (sel.has(list[i].id) && !sel.has(list[i - 1].id)) [list[i], list[i - 1]] = [list[i - 1], list[i]]; commitStrokes(list); }
    syncSelectedModelUI();
  }, [commitStrokes, syncSelectedModelUI]);

  const commitPolygonDraft = useCallback((closeLoop = false) => {
    const d = polygonDraftRef.current; polygonDraftRef.current = null;
    if (!d || d.points.length < 2) { needsRenderRef.current = true; return; }
    const isClosed = Boolean(closeLoop) && d.points.length >= 3;
    const poly = { id: makeId(), type: 'draw', colorId: d.colorId, size: d.size, dash: d.dash, fill: isClosed ? d.fill : 'none', closed: isClosed, straightVerts: true, snapped: true, points: d.points.map((p) => ({ x: p.x, y: p.y, p: 0.56 })) };
    poly.bounds = computeBounds(poly); commitStrokes([...strokesRef.current, poly]);
  }, [commitStrokes]);

  const readImageFileMeta = useCallback((file) => new Promise((resolve) => {
    const r = new FileReader();
    r.onload = (ev) => { if (typeof ev.target?.result !== 'string') return resolve(null); const img = new Image(); img.onload = () => resolve({ dataUrl: ev.target.result, w: img.naturalWidth, h: img.naturalHeight }); img.onerror = () => resolve(null); img.src = ev.target.result; };
    r.onerror = () => resolve(null); r.readAsDataURL(file);
  }), []);

  const ensurePdfJsLoaded = useCallback(async () => {
    if (!window.pdfjsLib) {
      await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
  }, []);

  const addImageToCanvas = useCallback((dataUrl, nw, nh, offIdx = 0) => {
    const cam = cameraRef.current, sc = Math.min(1, (Math.min(window.innerWidth, window.innerHeight) * 0.65) / Math.max(nw, nh, 1)), w = (nw * sc) / cam.zoom, h = (nh * sc) / cam.zoom, c = screenToWorld(window.innerWidth * 0.5, window.innerHeight * 0.5);
    const item = { id: makeId(), type: 'image', src: dataUrl, x: c.x - w * 0.5 + offIdx * (w * 0.08), y: c.y - h * 0.5 + offIdx * (h + 24 / cam.zoom), w, h, rotation: 0 };
    item.bounds = computeBounds(item); ensureImageLoaded(item); commitStrokes([...strokesRef.current, item]); selectedIdsRef.current = new Set([item.id]); pivotRef.current = null; setTool('select'); needsRenderRef.current = true;
  }, [commitStrokes, ensureImageLoaded, screenToWorld]);

  const importImageFile = useCallback((file) => { readImageFileMeta(file).then((meta) => { if (!meta) { showToast('Could not read image'); return; } addImageToCanvas(meta.dataUrl, meta.w, meta.h, 0); showToast('Image Added'); }); }, [addImageToCanvas, readImageFileMeta, showToast]);

  const importObjFile = useCallback(async (file) => {
    try {
      showToast('Loading 3D Model...');
      const objText = await file.text(), rawColId = stateRef.current.toolColors.draw || 'ink', colId = rawColId === 'ink' ? 'yellow' : rawColId;
      const orbitState = { theta: 0.65, phi: 1.15, distance: 6.0, panX: 0, panY: 0, wireframe: false, spinning: false };
      const snapshotUrl = renderObjToSnapshot(objText, getAdaptiveColor(colId, stateRef.current.theme), orbitState, 512, 512);
      const size = (Math.min(window.innerWidth, window.innerHeight) * 0.45) / cameraRef.current.zoom, center = screenToWorld(window.innerWidth * 0.5, window.innerHeight * 0.5);
      const item = { id: makeId(), type: 'model3d', format: 'obj', name: file.name || 'model.obj', objText, colorId: colId, orbitState, src: snapshotUrl, x: center.x - size * 0.5, y: center.y - size * 0.5, w: size, h: size, rotation: 0 };
      item.bounds = computeBounds(item); ensureImageLoaded(item); commitStrokes([...strokesRef.current, item]);
      selectedIdsRef.current = new Set([item.id]); setSelectedModelId(item.id); pivotRef.current = null; setTool('select'); needsRenderRef.current = true;
      showToast('3D Model Added (Double-click to orbit)');
    } catch { showToast('Could not load .obj file'); }
  }, [commitStrokes, ensureImageLoaded, screenToWorld, showToast]);

  const importGlbFile = useCallback(async (file) => {
    try {
      const sizeMb = file.size / (1024 * 1024); showToast(sizeMb > 8 ? `Loading large GLB (${sizeMb.toFixed(1)} MB)...` : 'Loading 3D GLB...');
      const buffer = await file.arrayBuffer(), glbBase64 = arrayBufferToBase64(buffer), rawColId = stateRef.current.toolColors.draw || 'ink', colId = rawColId === 'ink' ? 'yellow' : rawColId;
      const orbitState = { theta: 0.65, phi: 1.15, distance: 6.0, panX: 0, panY: 0, wireframe: false, spinning: false };
      const { dataUrl, hasAnimations, duration } = await renderModelToSnapshot({ format: 'glb', glbBuffer: buffer }, getAdaptiveColor(colId, stateRef.current.theme), orbitState, 0, 512, 512);
      const size = (Math.min(window.innerWidth, window.innerHeight) * 0.45) / cameraRef.current.zoom, center = screenToWorld(window.innerWidth * 0.5, window.innerHeight * 0.5);
      const item = { id: makeId(), type: 'model3d', format: 'glb', name: file.name || 'model.glb', glbBase64, colorId: colId, orbitState, animState: { hasAnimations, duration, time: 0, playing: false }, src: dataUrl, x: center.x - size * 0.5, y: center.y - size * 0.5, w: size, h: size, rotation: 0 };
      item.bounds = computeBounds(item); ensureImageLoaded(item); commitStrokes([...strokesRef.current, item]);
      selectedIdsRef.current = new Set([item.id]); setSelectedModelId(item.id); pivotRef.current = null; setTool('select'); needsRenderRef.current = true;
      showToast(hasAnimations ? 'Animated 3D GLB Added (Double-click to play/orbit)' : '3D GLB Added (Double-click to orbit)');
    } catch { showToast('Could not load .glb file'); }
  }, [commitStrokes, ensureImageLoaded, screenToWorld, showToast]);

  const executePendingImport = useCallback(async (mode) => {
    const batch = pendingImportRef.current; setPendingImport(null); if (!batch) return;
    const { images, pdfs } = batch, vw = typeof window !== 'undefined' ? window.innerWidth : 1280, baseZoom = DEFAULT_ZOOM;
    const makeTopRightAlignedSlide = (dataUrl, natW, natH, zoomVal, yOffsetWorld = 0) => {
      const targetScreenW = vw * 0.70, w = targetScreenW / zoomVal, h = w * (Math.max(1, natH) / Math.max(1, natW));
      const it = { id: makeId(), type: 'image', src: dataUrl, x: (vw - 24 - targetScreenW) / zoomVal, y: 64 / zoomVal + yOffsetWorld, w, h, rotation: 0, locked: true };
      it.bounds = computeBounds(it); ensureImageLoaded(it); return it;
    };
    if (mode === 'current') {
      const addedItems = []; let curYOffset = 0; const cam = cameraRef.current, center = screenToWorld(vw * 0.5, window.innerHeight * 0.5), isMulti = pdfs.length > 0 || images.length > 1;
      for (let i = 0; i < images.length; i++) {
        const meta = await readImageFileMeta(images[i]); if (!meta) continue;
        const targetScreenW = vw * 0.70, w = targetScreenW / cam.zoom, h = w * (Math.max(1, meta.h) / Math.max(1, meta.w));
        const it = { id: makeId(), type: 'image', src: meta.dataUrl, x: center.x - w * 0.5 + (vw * 0.12) / cam.zoom, y: center.y - h * 0.5 + curYOffset, w, h, rotation: 0, locked: isMulti };
        it.bounds = computeBounds(it); ensureImageLoaded(it); addedItems.push(it); curYOffset += h + 24 / cam.zoom;
      }
      if (pdfs.length) {
        showToast('Importing PDF...'); await ensurePdfJsLoaded();
        for (const pdfFile of pdfs) {
          try {
            const pdf = await window.pdfjsLib.getDocument({ data: await pdfFile.arrayBuffer() }).promise, total = Math.min(pdf.numPages, 24);
            for (let p = 1; p <= total; p++) {
              const page = await pdf.getPage(p), vp = page.getViewport({ scale: 1.5 }), off = document.createElement('canvas'); off.width = vp.width; off.height = vp.height;
              await page.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
              const targetScreenW = vw * 0.70, w = targetScreenW / cam.zoom, h = w * (vp.height / Math.max(1, vp.width));
              const it = { id: makeId(), type: 'image', src: off.toDataURL('image/jpeg', 0.88), x: center.x - w * 0.5 + (vw * 0.12) / cam.zoom, y: center.y - 240 / cam.zoom + curYOffset, w, h, rotation: 0, locked: true };
              it.bounds = computeBounds(it); ensureImageLoaded(it); addedItems.push(it); curYOffset += h + 28 / cam.zoom;
            }
          } catch {}
        }
      }
      if (addedItems.length) { commitStrokes([...strokesRef.current, ...addedItems]); selectedIdsRef.current.clear(); pivotRef.current = null; syncSelectedModelUI(); needsRenderRef.current = true; showToast(`Imported ${addedItems.length} locked item(s)`); }
      return;
    }
    const newPages = [], curSecId = pagesRef.current[activePageIdxRef.current]?.sectionId || DEFAULT_SECTION_ID, fixedCam = () => ({ zoom: baseZoom, x: 0, y: 0 });
    for (let i = 0; i < images.length; i++) {
      const meta = await readImageFileMeta(images[i]); if (!meta) continue;
      newPages.push({ id: makeId(), title: images[i].name.replace(/\.[^.]+$/, '') || `Image ${i + 1}`, strokes: [makeTopRightAlignedSlide(meta.dataUrl, meta.w, meta.h, baseZoom)], camera: fixedCam(), sectionId: curSecId });
    }
    if (pdfs.length) {
      showToast('Importing PDF pages...'); await ensurePdfJsLoaded();
      for (const pdfFile of pdfs) {
        try {
          const pdf = await window.pdfjsLib.getDocument({ data: await pdfFile.arrayBuffer() }).promise, total = Math.min(pdf.numPages, 32), baseName = pdfFile.name.replace(/\.pdf$/i, '') || 'PDF';
          for (let p = 1; p <= total; p++) {
            const page = await pdf.getPage(p), vp = page.getViewport({ scale: 1.5 }), off = document.createElement('canvas'); off.width = vp.width; off.height = vp.height;
            await page.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
            newPages.push({ id: makeId(), title: `${baseName} p.${p}`, strokes: [makeTopRightAlignedSlide(off.toDataURL('image/jpeg', 0.88), vp.width, vp.height, baseZoom)], camera: fixedCam(), sectionId: curSecId });
          }
        } catch {}
      }
    }
    if (newPages.length) {
      captureLiveModelsOnCurrentPage(); syncActivePageFromRefs();
      const prevPages = clonePagesMeta(pagesRef.current), prevIdx = activePageIdxRef.current, prevSecs = cloneSectionsMeta(sectionsRef.current), insIdx = prevIdx + 1;
      const nextPages = [...pagesRef.current.slice(0, insIdx), ...newPages, ...pagesRef.current.slice(insIdx)];
      pushDocHistory({ kind: 'structure', prevPages, prevActiveIdx: prevIdx, prevSections: prevSecs, nextPages: clonePagesMeta(nextPages), nextActiveIdx: insIdx, nextSections: prevSecs });
      pagesRef.current = nextPages; markDirty(true); switchToPage(insIdx); showToast(`Imported ${newPages.length} separate locked page(s)`);
    }
  }, [captureLiveModelsOnCurrentPage, commitStrokes, ensureImageLoaded, ensurePdfJsLoaded, markDirty, pushDocHistory, readImageFileMeta, screenToWorld, showToast, switchToPage, syncActivePageFromRefs, syncSelectedModelUI]);

  const processIncomingFiles = useCallback((filesList) => {
    const files = Array.from(filesList || []); if (!files.length) return;
    const objs = [], glbs = [], pdfs = [], imgs = [];
    for (const f of files) {
      const lower = (f.name || '').toLowerCase();
      if (lower.endsWith('.glb')) glbs.push(f); else if (lower.endsWith('.obj')) objs.push(f);
      else if (f.type === 'application/pdf' || lower.endsWith('.pdf')) pdfs.push(f);
      else if (f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(lower)) imgs.push(f);
    }
    objs.forEach((f) => importObjFile(f)); glbs.forEach((f) => importGlbFile(f));
    if (pdfs.length === 0 && imgs.length === 1) { importImageFile(imgs[0]); return; }
    if (pdfs.length > 0 || imgs.length > 1) setPendingImport({ images: imgs, pdfs });
  }, [importGlbFile, importImageFile, importObjFile]);

  const handleUnifiedMediaChange = useCallback((e) => { const files = Array.from(e.target.files || []); e.target.value = ''; processIncomingFiles(files); }, [processIncomingFiles]);
  const handleTriggerImportMedia = useCallback(() => { mediaInputRef.current?.click(); }, []);

  const buildBoardJson = useCallback(() => {
    captureLiveModelsOnCurrentPage(); syncActivePageFromRefs();
    const serializedPages = pagesRef.current.map(({ id, title, strokes, camera, sectionId }) => ({ id, title, strokes, camera, sectionId: sectionId || null }));
    return JSON.stringify({ version: 4, app: 'SrkNotes V3', savedAt: new Date().toISOString(), theme: stateRef.current.theme, gridMode: stateRef.current.gridMode, dockPosition: stateRef.current.dockPosition, activePageIndex: activePageIdxRef.current, sections: sectionsRef.current, pages: serializedPages, camera: cameraRef.current, strokes: strokesRef.current }, null, 2);
  }, [captureLiveModelsOnCurrentPage, syncActivePageFromRefs]);

  const handleSaveBoard = useCallback(async () => {
    const json = buildBoardJson(), tauri = getTauriApi(), defaultName = getDefaultBoardFileName();
    if (tauri?.dialog?.save && tauri?.fs?.writeTextFile) {
      try {
        let tp = tauriFilePathRef.current;
        if (!tp) { tp = await tauri.dialog.save({ defaultPath: defaultName, filters: [{ name: 'SrkNotes V3 File', extensions: ['srknotes', 'json'] }] }); if (!tp) return false; tauriFilePathRef.current = tp; }
        await tauri.fs.writeTextFile(tp, json); markDirty(false);
        const name = getFileNameFromPath(tp); await registerRecentFile({ name, filePath: tp }); showToast(`Saved: ${name}`); return true;
      } catch { tauriFilePathRef.current = null; showToast('Save failed'); return false; }
    }
    try {
      if (window.showSaveFilePicker) {
        if (!fileHandleRef.current) fileHandleRef.current = await window.showSaveFilePicker({ suggestedName: defaultName, types: [{ description: 'SrkNotes V3 File', accept: { 'application/json': ['.srknotes', '.json'] } }] });
        const w = await fileHandleRef.current.createWritable(); await w.write(json); await w.close();
        markDirty(false); await registerRecentFile({ name: fileHandleRef.current.name, handle: fileHandleRef.current }); showToast(`Saved: ${fileHandleRef.current.name}`); return true;
      }
    } catch (err) { if (err?.name === 'AbortError') return false; fileHandleRef.current = null; }
    const ok = await triggerBrowserDownloadOrShare(new Blob([json], { type: 'application/json' }), defaultName, 'application/json');
    if (ok) { markDirty(false); showToast(`Saved: ${defaultName}`); }
    return ok;
  }, [buildBoardJson, markDirty, registerRecentFile, showToast]);

  useEffect(() => {
    const id = setInterval(async () => {
      const tauri = getTauriApi(), hasT = Boolean(tauri?.fs?.writeTextFile && tauriFilePathRef.current), hasB = !hasT && Boolean(fileHandleRef.current);
      if ((!hasT && !hasB) || !isDirtyRef.current || isAutoSavingRef.current || activeStrokeRef.current || activeLaserRef.current || transformStateRef.current || insertSpaceRef.current) return;
      isAutoSavingRef.current = true;
      try { const json = buildBoardJson(); if (hasT) { await tauri.fs.writeTextFile(tauriFilePathRef.current, json); markDirty(false); } else if (hasB) { const w = await fileHandleRef.current.createWritable(); await w.write(json); await w.close(); markDirty(false); } } catch {} finally { isAutoSavingRef.current = false; }
    }, 5000);
    return () => clearInterval(id);
  }, [buildBoardJson, markDirty]);

  const handleOpenBoardClick = useCallback(async () => {
    const tauri = getTauriApi();
    if (tauri?.dialog?.open && tauri?.fs?.readTextFile) {
      try {
        const sel = await tauri.dialog.open({ multiple: false, directory: false, filters: [{ name: 'SrkNotes V3 File', extensions: ['srknotes', 'json'] }] });
        if (!sel || Array.isArray(sel)) return;
        const parsed = JSON.parse(await tauri.fs.readTextFile(sel)); tauriFilePathRef.current = sel; fileHandleRef.current = null;
        const name = getFileNameFromPath(sel); loadParsedBoard(parsed, name); await registerRecentFile({ name, filePath: sel });
      } catch { showToast('Could not open board file'); }
      return;
    }
    try {
      if (window.showOpenFilePicker) {
        const [handle] = await window.showOpenFilePicker({ types: [{ description: 'SrkNotes V3 File', accept: { 'application/json': ['.srknotes', '.json'] } }] });
        fileHandleRef.current = handle; tauriFilePathRef.current = null;
        loadParsedBoard(JSON.parse(await (await handle.getFile()).text()), handle.name); await registerRecentFile({ name: handle.name, handle }); return;
      }
    } catch (err) { if (err?.name === 'AbortError') return; }
    fileInputRef.current?.click();
  }, [loadParsedBoard, registerRecentFile, showToast]);

  const handleFallbackOpenFile = useCallback((e) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    const r = new FileReader();
    r.onload = (ev) => { try { fileHandleRef.current = null; tauriFilePathRef.current = null; loadParsedBoard(JSON.parse(String(ev.target?.result || '{}')), file.name); } catch { showToast('Invalid board file'); } };
    r.readAsText(file);
  }, [loadParsedBoard, showToast]);

  const getExportFileName = useCallback((ext) => {
    const hasSaved = Boolean(tauriFilePathRef.current || fileHandleRef.current || (currentBoardNameRef.current && currentBoardNameRef.current !== 'Untitled'));
    if (hasSaved) {
      const base = String(currentBoardNameRef.current || 'Untitled').replace(/\.(srknotes|json)$/i, '').trim() || getDefaultExportBaseName();
      return `${base}.${ext}`;
    }
    return `${getDefaultExportBaseName()}.${ext}`;
  }, []);

  const getOrderedExportPages = useCallback(() => {
    captureLiveModelsOnCurrentPage(); syncActivePageFromRefs();
    const allPages = pagesRef.current, secs = sectionsRef.current, ordered = [];
    const nonEmptySecs = secs.filter((sec) => allPages.some((p) => p.sectionId === sec.id));
    nonEmptySecs.forEach((sec, sIdx) => {
      const secPages = allPages.filter((p) => p.sectionId === sec.id);
      secPages.forEach((page, pIdx) => { ordered.push({ page, isSectionStart: pIdx === 0, sectionName: sec.name || `Section ${sIdx + 1}`, sectionPageNum: pIdx + 1, sectionTotalPages: secPages.length, sectionNum: sIdx + 1, totalSections: nonEmptySecs.length }); });
    });
    allPages.filter((p) => !p.sectionId || !secs.some((s) => s.id === p.sectionId)).forEach((page) => {
      ordered.push({ page, isSectionStart: false, sectionName: null, sectionPageNum: 0, sectionTotalPages: 0, sectionNum: 0, totalSections: nonEmptySecs.length });
    });
    const total = ordered.length;
    return ordered.map((entry, idx) => ({ ...entry, globalPageNum: idx + 1, totalPages: total }));
  }, [captureLiveModelsOnCurrentPage, syncActivePageFromRefs]);

  const renderExportPageCanvas = useCallback((entry, scaleOverride = null) => {
    const items = entry.page.strokes || [], bounds = getCombinedBounds(items), pad = 52;
    const topHeaderH = entry.isSectionStart && entry.sectionName ? 84 : 0, bottomFooterH = 44;
    const contentW = bounds ? Math.max(800, Math.ceil(bounds.maxX - bounds.minX + pad * 2)) : window.innerWidth;
    const contentH = bounds ? Math.max(540, Math.ceil(bounds.maxY - bounds.minY + pad * 2)) : window.innerHeight;
    const exportW = contentW, exportH = topHeaderH + contentH + bottomFooterH, scale = scaleOverride ?? Math.min(2, 3200 / Math.max(exportW, exportH));
    const off = document.createElement('canvas'); off.width = Math.round(exportW * scale); off.height = Math.round(exportH * scale);
    const ctx = off.getContext('2d'), tObj = CANVAS_THEMES[stateRef.current.theme] || CANVAS_THEMES['dark-1'], inkColor = isDarkTheme(stateRef.current.theme) ? '#f2f2f2' : '#101011';
    ctx.fillStyle = tObj.bg; ctx.fillRect(0, 0, off.width, off.height);
    ctx.save(); ctx.scale(scale, scale);
    drawGrid(ctx, { zoom: 1, x: bounds ? -bounds.minX + pad : 0, y: topHeaderH + (bounds ? -bounds.minY + pad : 0) }, exportW, exportH, stateRef.current.gridMode, tObj);
    ctx.save(); ctx.translate(bounds ? -bounds.minX + pad : 0, topHeaderH + (bounds ? -bounds.minY + pad : 0));
    for (const s of items) if (s.type === 'image' || s.type === 'model3d') drawStroke(ctx, s, stateRef.current.theme, imageCacheRef.current);
    for (const s of items) if (s.type === 'highlighter') drawStroke(ctx, s, stateRef.current.theme, imageCacheRef.current);
    for (const s of items) if (s.type !== 'image' && s.type !== 'model3d' && s.type !== 'highlighter') drawStroke(ctx, s, stateRef.current.theme, imageCacheRef.current);
    ctx.restore();
    if (!stateRef.current.watermarkDisabled) {
      ctx.save(); ctx.fillStyle = inkColor; ctx.globalAlpha = 0.06;
      const wmSize = Math.max(26, Math.min(54, Math.round(Math.min(exportW, exportH) * 0.055)));
      ctx.font = `700 ${wmSize}px ${TEXT_FONT_FAMILY}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const stepX = Math.max(360, wmSize * 12), stepY = Math.max(220, wmSize * 6);
      ctx.translate(exportW * 0.5, exportH * 0.5); ctx.rotate(-Math.PI / 6);
      for (let wy = -exportH; wy <= exportH; wy += stepY) for (let wx = -exportW; wx <= exportW; wx += stepX) ctx.fillText('Physics by Shahrukh sir', wx, wy);
      ctx.restore();
    }
    if (topHeaderH > 0) {
      ctx.save(); ctx.fillStyle = tObj.bg; ctx.globalAlpha = 0.92; ctx.fillRect(0, 0, exportW, topHeaderH - 4);
      ctx.globalAlpha = 1; ctx.fillStyle = inkColor; ctx.font = `700 32px ${TEXT_FONT_FAMILY}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(entry.sectionName, 36, topHeaderH * 0.48);
      ctx.font = `500 14px ${TEXT_FONT_FAMILY}`; ctx.globalAlpha = 0.65; ctx.textAlign = 'right';
      ctx.fillText(`Section ${entry.sectionNum}/${entry.totalSections}`, exportW - 36, topHeaderH * 0.52);
      ctx.strokeStyle = inkColor; ctx.globalAlpha = 0.18; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(32, topHeaderH - 8); ctx.lineTo(exportW - 32, topHeaderH - 8); ctx.stroke(); ctx.restore();
    }
    ctx.save(); ctx.fillStyle = inkColor; ctx.globalAlpha = 0.72; ctx.font = `600 15px ${TEXT_FONT_FAMILY}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    const label = entry.sectionName ? `${entry.sectionName} (${entry.sectionPageNum}/${entry.sectionTotalPages})   •   ${entry.globalPageNum}/${entry.totalPages}` : `${entry.globalPageNum}/${entry.totalPages}`;
    ctx.fillText(label, exportW - 28, exportH - bottomFooterH * 0.45); ctx.restore();
    ctx.restore(); return off;
  }, []);

  const revealExportedFile = useCallback((filePath) => {
    const tauri = getTauriApi(), inv = tauri?.core?.invoke || tauri?.tauri?.invoke;
    if (inv && filePath) inv('reveal_in_folder', { path: filePath }).catch(() => {});
  }, []);

  const handleExportPng = useCallback(async () => {
    const ordered = getOrderedExportPages(), baseCanvases = ordered.map((e) => renderExportPageCanvas(e, 1.25));
    const maxW = Math.max(...baseCanvases.map((c) => c.width)), rawTotalH = baseCanvases.reduce((acc, c) => acc + c.height, 0);
    const fitScale = Math.min(1, 16000 / Math.max(1, rawTotalH), 2400 / Math.max(1, maxW));
    const master = document.createElement('canvas'); master.width = Math.max(1, Math.round(maxW * fitScale)); master.height = Math.max(1, Math.round(rawTotalH * fitScale));
    const mCtx = master.getContext('2d'), tObj = CANVAS_THEMES[stateRef.current.theme] || CANVAS_THEMES['dark-1'];
    mCtx.fillStyle = tObj.bg; mCtx.fillRect(0, 0, master.width, master.height);
    let y = 0;
    baseCanvases.forEach((c, idx) => {
      const dw = Math.round(c.width * fitScale), dh = Math.round(c.height * fitScale), dx = Math.round((master.width - dw) * 0.5);
      mCtx.drawImage(c, dx, y, dw, dh);
      if (idx > 0) { mCtx.save(); mCtx.strokeStyle = isDarkTheme(stateRef.current.theme) ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.22)'; mCtx.lineWidth = 2; mCtx.beginPath(); mCtx.moveTo(0, y + 0.5); mCtx.lineTo(master.width, y + 0.5); mCtx.stroke(); mCtx.restore(); }
      y += dh;
    });
    const bytes = dataUrlToUint8Array(master.toDataURL('image/png')), fileName = getExportFileName('png'), tauri = getTauriApi();
    if (tauri?.dialog?.save && tauri?.fs?.writeFile) {
      try { const tp = await tauri.dialog.save({ defaultPath: fileName, filters: [{ name: 'PNG Image', extensions: ['png'] }] }); if (!tp) return; await tauri.fs.writeFile(tp, bytes); revealExportedFile(tp); showToast(`Exported ${ordered.length}-page PNG`); } catch { showToast('PNG export failed'); }
      return;
    }
    await triggerBrowserDownloadOrShare(new Blob([bytes], { type: 'image/png' }), fileName, 'image/png');
    showToast(`Exported ${ordered.length}-page PNG`);
  }, [getExportFileName, getOrderedExportPages, renderExportPageCanvas, revealExportedFile, showToast]);

  const handleExportPdf = useCallback(async () => {
    const ordered = getOrderedExportPages();
    const pageImages = ordered.map((e) => { const c = renderExportPageCanvas(e); return { jpegUrl: c.toDataURL('image/jpeg', 0.92), width: c.width, height: c.height }; });
    const pdfBytes = buildMultiPagePdfBytes(pageImages), fileName = getExportFileName('pdf'), tauri = getTauriApi();
    if (tauri?.dialog?.save && tauri?.fs?.writeFile) {
      try { const tp = await tauri.dialog.save({ defaultPath: fileName, filters: [{ name: 'PDF Document', extensions: ['pdf'] }] }); if (!tp) return; await tauri.fs.writeFile(tp, pdfBytes); revealExportedFile(tp); showToast(`Exported ${pageImages.length}-page PDF`); } catch { showToast('PDF export failed'); }
      return;
    }
    await triggerBrowserDownloadOrShare(new Blob([pdfBytes], { type: 'application/pdf' }), fileName, 'application/pdf');
    showToast(`Exported ${pageImages.length}-page PDF`);
  }, [getExportFileName, getOrderedExportPages, renderExportPageCanvas, revealExportedFile, showToast]);
  const pieCount = RADIAL_PIE_ITEMS.length, pieStepDeg = 360 / pieCount;
  const minViewport = typeof window !== 'undefined' ? Math.min(window.innerWidth, window.innerHeight) : 800;
  const pieRadius = Math.max(86, Math.min(126, Math.round(minViewport * 0.15))), pieItemSize = Math.max(32, Math.min(40, Math.round(pieRadius * 0.33)));

  useEffect(() => {
    if (!pieMenu || pieMenu.closing) return;
    const selectThreshold = Math.round(pieRadius * 0.72);
    const getSectorIndex = (cx, cy, px, py) => { const dx = px - cx, dy = py - cy; if (Math.hypot(dx, dy) < 18) return -1; return Math.floor((((((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360) + pieStepDeg * 0.5) % 360) / pieStepDeg) % pieCount; };
    const onMove = (e) => {
      const cur = pieMenuRef.current; if (!cur || cur.closing) return;
      const dist = Math.hypot(e.clientX - cur.x, e.clientY - cur.y), idx = getSectorIndex(cur.x, cur.y, e.clientX, e.clientY);
      if (idx !== cur.activeIndex) setPieMenu((prev) => (prev && !prev.closing ? { ...prev, activeIndex: idx } : prev));
      if (idx !== -1 && dist >= selectThreshold) {
        if (piePendingIdxRef.current !== idx) {
          if (pieSelectTimerRef.current) clearTimeout(pieSelectTimerRef.current);
          piePendingIdxRef.current = idx;
          pieSelectTimerRef.current = setTimeout(() => { pieSelectTimerRef.current = null; piePendingIdxRef.current = -1; const l = pieMenuRef.current; if (l && !l.closing) { penBarrelDownRef.current = false; selectToolFromPie(RADIAL_PIE_ITEMS[idx].id); } }, 200);
        }
      } else { if (pieSelectTimerRef.current) { clearTimeout(pieSelectTimerRef.current); pieSelectTimerRef.current = null; } piePendingIdxRef.current = -1; }
      if (cur.triggeredBy === 'pen-hover' && e.pointerType === 'pen' && (e.buttons & 2) === 0 && (e.buttons & 32) === 0) { penBarrelDownRef.current = false; if (idx !== -1) selectToolFromPie(RADIAL_PIE_ITEMS[idx].id); else closePieMenuClockwise(); }
    };
    const onUp = (e) => { const cur = pieMenuRef.current; if (!cur || cur.closing) return; if (cur.triggeredBy === 'pen' && (e.button === 2 || e.button === 5)) { const idx = getSectorIndex(cur.x, cur.y, e.clientX, e.clientY); if (idx !== -1) selectToolFromPie(RADIAL_PIE_ITEMS[idx].id); else closePieMenuClockwise(); } };
    window.addEventListener('pointermove', onMove, { passive: true }); window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); if (pieSelectTimerRef.current) { clearTimeout(pieSelectTimerRef.current); pieSelectTimerRef.current = null; } piePendingIdxRef.current = -1; };
  }, [Boolean(pieMenu && !pieMenu.closing), pieRadius, pieStepDeg, pieCount, selectToolFromPie, closePieMenuClockwise]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    const resize = () => { const dpr = window.devicePixelRatio || 1; canvas.width = Math.round(window.innerWidth * dpr); canvas.height = Math.round(window.innerHeight * dpr); canvas.style.width = `${window.innerWidth}px`; canvas.style.height = `${window.innerHeight}px`; needsRenderRef.current = true; };
    const onVisChange = () => { if (!document.hidden) needsRenderRef.current = true; };
    resize(); window.addEventListener('resize', resize); window.addEventListener('orientationchange', resize); window.visualViewport?.addEventListener('resize', resize); document.addEventListener('visibilitychange', onVisChange);

    let rafId = null, lastLive3DFrame = 0;
    const onBgModelReady = () => { needsRenderRef.current = true; };

    const drawLaserStrokeVisual = (ls, alphaFactor, zoom) => {
      const pts = ls.points; if (!pts || pts.length < 2) return;
      const hex = getAdaptiveColor(ls.colorId, stateRef.current.theme), lTh = ls.thickness || 7;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
      if (ls.closed && pts.length > 2) {
        ctx.moveTo((pts[pts.length - 1].x + pts[0].x) * 0.5, (pts[pts.length - 1].y + pts[0].y) * 0.5);
        for (let k = 0; k < pts.length; k++) { const nx = pts[(k + 1) % pts.length]; ctx.quadraticCurveTo(pts[k].x, pts[k].y, (pts[k].x + nx.x) * 0.5, (pts[k].y + nx.y) * 0.5); }
        ctx.closePath();
      } else {
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length - 1; k++) ctx.quadraticCurveTo(pts[k].x, pts[k].y, (pts[k].x + pts[k + 1].x) * 0.5, (pts[k].y + pts[k + 1].y) * 0.5);
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      }
      if (ls.laserStyle === 'pen') { ctx.globalAlpha = alphaFactor; ctx.strokeStyle = hex; ctx.lineWidth = lTh / zoom; ctx.stroke(); }
      else {
        ctx.globalAlpha = alphaFactor * 0.42; ctx.strokeStyle = hex; ctx.shadowColor = hex; ctx.shadowBlur = 14; ctx.lineWidth = lTh / zoom; ctx.stroke();
        ctx.shadowBlur = 0; ctx.globalAlpha = alphaFactor * 0.96; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(1.2, lTh * 0.34) / zoom; ctx.stroke();
      }
      ctx.restore();
    };

    const renderFrame = () => {
      rafId = requestAnimationFrame(renderFrame);
      const now = performance.now(), width = window.innerWidth, height = window.innerHeight, cam = cameraRef.current;
      const vb = { minX: -cam.x / cam.zoom - 40, minY: -cam.y / cam.zoom - 40, maxX: (width - cam.x) / cam.zoom + 40, maxY: (height - cam.y) / cam.zoom + 40 };
      const hasE = eraserTrailRef.current.length > 0, hasL = laserStrokesRef.current.length > 0 || activeLaserRef.current !== null, hasLH = laserHoverTrailRef.current.length > 0;
      const curTool = stateRef.current.tool, ghostOn = stateRef.current.ghostStylusEnabled && (curTool === 'draw' || curTool === 'pencil' || curTool === 'laser') && ghostStylusPosRef.current.visible;
      const docVisible = typeof document === 'undefined' || !document.hidden;
      const hasVisibleLive3D = docVisible && strokesRef.current.some((s) => isModelLivePlaying(s) && s.id !== stateRef.current.editingModelId && boxesIntersect(s.bounds || computeBounds(s), vb));
      const dueForLive3D = hasVisibleLive3D && now - lastLive3DFrame >= 32;

      if (!needsRenderRef.current && !hasE && !hasL && !hasLH && !ghostOn && !dueForLive3D) return;
      needsRenderRef.current = false;
      if (hasVisibleLive3D) lastLive3DFrame = now;

      const dpr = window.devicePixelRatio || 1, curTheme = stateRef.current.theme, tObj = CANVAS_THEMES[curTheme] || CANVAS_THEMES['dark-1'];
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = tObj.bg; ctx.fillRect(0, 0, width, height);
      drawGrid(ctx, cam, width, height, stateRef.current.gridMode, tObj);

      ctx.save(); ctx.translate(cam.x, cam.y); ctx.scale(cam.zoom, cam.zoom);
      const strokes = strokesRef.current, active = activeStrokeRef.current, selSet = selectedIdsRef.current;
      const liveCtx = docVisible ? { now, zoom: cam.zoom, onReady: onBgModelReady } : null;

      for (const s of strokes) if ((s.type === 'image' || s.type === 'model3d') && !(s.type === 'model3d' && s.id === stateRef.current.editingModelId) && boxesIntersect(s.bounds || computeBounds(s), vb)) drawStroke(ctx, s, curTheme, imageCacheRef.current, liveCtx);
      for (const s of strokes) if (s.type === 'highlighter' && boxesIntersect(s.bounds || computeBounds(s), vb)) drawStroke(ctx, s, curTheme, imageCacheRef.current);
      if (active && active.type === 'highlighter') drawStroke(ctx, active, curTheme, imageCacheRef.current);
      for (const s of strokes) if (s.type !== 'highlighter' && s.type !== 'image' && s.type !== 'model3d' && !(s.type === 'text' && s.id === stateRef.current.editingTextId) && boxesIntersect(s.bounds || computeBounds(s), vb)) drawStroke(ctx, s, curTheme, imageCacheRef.current);
      if (active && active.type !== 'highlighter') drawStroke(ctx, active, curTheme, imageCacheRef.current);

      if (polygonDraftRef.current && polygonDraftRef.current.points.length > 0) {
        const pd = polygonDraftRef.current, pHex = getAdaptiveColor(pd.colorId, curTheme);
        ctx.save(); ctx.strokeStyle = pHex; ctx.fillStyle = pHex; ctx.lineWidth = pd.size || 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(pd.points[0].x, pd.points[0].y); for (let i = 1; i < pd.points.length; i++) ctx.lineTo(pd.points[i].x, pd.points[i].y); ctx.stroke();
        if (pd.hoverPt) { ctx.setLineDash([5 / cam.zoom, 4 / cam.zoom]); ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(pd.points[pd.points.length - 1].x, pd.points[pd.points.length - 1].y); ctx.lineTo(pd.hoverPt.x, pd.hoverPt.y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
        for (let i = 0; i < pd.points.length; i++) { ctx.beginPath(); ctx.arc(pd.points[i].x, pd.points[i].y, (i === 0 ? 5 : 3) / cam.zoom, 0, Math.PI * 2); ctx.fill(); }
        if (pd.hoverSnapPt) { ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 2 / cam.zoom; ctx.beginPath(); ctx.arc(pd.hoverSnapPt.x, pd.hoverSnapPt.y, 10 / cam.zoom, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
      }

      if (insertSpaceRef.current) {
        const { startY, currentY } = insertSpaceRef.current, dy = currentY - startY;
        ctx.save(); ctx.fillStyle = dy >= 0 ? 'rgba(56,189,248,0.14)' : 'rgba(244,114,182,0.14)'; ctx.fillRect(vb.minX, Math.min(startY, currentY), vb.maxX - vb.minX, Math.abs(dy));
        ctx.strokeStyle = dy >= 0 ? tObj.selectionStroke : '#F472B6'; ctx.lineWidth = 1.6 / cam.zoom;
        ctx.setLineDash([6 / cam.zoom, 5 / cam.zoom]); ctx.beginPath(); ctx.moveTo(vb.minX, startY); ctx.lineTo(vb.maxX, startY); ctx.stroke();
        ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(vb.minX, currentY); ctx.lineTo(vb.maxX, currentY); ctx.stroke(); ctx.restore();
      } else if (stateRef.current.tool === 'insert-space' && insertSpaceHoverYRef.current !== null) {
        ctx.save(); ctx.strokeStyle = tObj.selectionStroke; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.4 / cam.zoom; ctx.setLineDash([6 / cam.zoom, 5 / cam.zoom]);
        ctx.beginPath(); ctx.moveTo(vb.minX, insertSpaceHoverYRef.current); ctx.lineTo(vb.maxX, insertSpaceHoverYRef.current); ctx.stroke(); ctx.restore();
      }

      const isTrans = transformStateRef.current?.mode === 'scale' || transformStateRef.current?.mode === 'rotate' || transformStateRef.current?.mode === 'move';
      if (selSet.size > 0 && !isTrans) {
        const selItems = strokes.filter((s) => selSet.has(s.id)), sb = getCombinedBounds(selItems);
        if (sb) {
          const anyLocked = selItems.some((s) => s.locked), pad = 8 / cam.zoom, x1 = sb.minX - pad, y1 = sb.minY - pad, x2 = sb.maxX + pad, y2 = sb.maxY + pad, cx = (x1 + x2) * 0.5, cy = (y1 + y2) * 0.5, rotY = y1 - 28 / cam.zoom, hs = 7.5 / cam.zoom;
          ctx.save(); ctx.globalAlpha = 0.5;
          ctx.strokeStyle = anyLocked ? '#F59E0B' : tObj.selectionStroke; ctx.fillStyle = anyLocked ? 'rgba(245,158,11,0.12)' : tObj.selectionFill; ctx.lineWidth = 1.4 / cam.zoom;
          ctx.setLineDash([5 / cam.zoom, 4 / cam.zoom]); ctx.fillRect(x1, y1, x2 - x1, y2 - y1); ctx.strokeRect(x1, y1, x2 - x1, y2 - y1); ctx.setLineDash([]);
          if (!anyLocked) {
            ctx.beginPath(); ctx.moveTo(cx, y1); ctx.lineTo(cx, rotY); ctx.stroke();
            ctx.fillStyle = tObj.bg; ctx.beginPath(); ctx.arc(cx, rotY, (5 / cam.zoom) * 1.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            for (const h of [{ x: x1, y: y1 }, { x: cx, y: y1 }, { x: x2, y: y1 }, { x: x2, y: cy }, { x: x2, y: y2 }, { x: cx, y: y2 }, { x: x1, y: y2 }, { x: x1, y: cy }]) { ctx.fillRect(h.x - hs * 0.5, h.y - hs * 0.5, hs, hs); ctx.strokeRect(h.x - hs * 0.5, h.y - hs * 0.5, hs, hs); }
            const px = pivotRef.current ? pivotRef.current.x : cx, py = pivotRef.current ? pivotRef.current.y : cy, pr = 6.5 / cam.zoom;
            ctx.strokeStyle = '#F59E0B'; ctx.fillStyle = 'rgba(245,158,11,0.25)'; ctx.lineWidth = 1.6 / cam.zoom;
            ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(px - pr * 1.5, py); ctx.lineTo(px + pr * 1.5, py); ctx.moveTo(px, py - pr * 1.5); ctx.lineTo(px, py + pr * 1.5); ctx.stroke();
          }
          ctx.restore();
        }
      }

      if (marqueeRectRef.current) {
        const mr = marqueeRectRef.current, rx = Math.min(mr.x1, mr.x2), ry = Math.min(mr.y1, mr.y2), rw = Math.abs(mr.x2 - mr.x1), rh = Math.abs(mr.y2 - mr.y1);
        ctx.save(); ctx.fillStyle = tObj.selectionFill; ctx.strokeStyle = tObj.selectionStroke; ctx.lineWidth = 1.5 / cam.zoom; ctx.setLineDash([5 / cam.zoom, 4 / cam.zoom]);
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh); ctx.restore();
      }
      if (lassoRef.current && lassoRef.current.points.length >= 2) {
        const lPts = lassoRef.current.points;
        ctx.save(); ctx.fillStyle = tObj.selectionFill; ctx.strokeStyle = tObj.selectionStroke; ctx.lineWidth = 1.5 / cam.zoom; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([5 / cam.zoom, 4 / cam.zoom]);
        ctx.beginPath(); ctx.moveTo(lPts[0].x, lPts[0].y); for (let i = 1; i < lPts.length; i++) ctx.lineTo(lPts[i].x, lPts[i].y); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      }

      if (hasL) {
        const idle = activeLaserRef.current ? 0 : now - laserLastActivityRef.current, surviving = [];
        for (const ls of laserStrokesRef.current) {
          const maxFade = ls.postFade ?? 1800;
          if (maxFade <= 0 && !activeLaserRef.current) continue;
          if (activeLaserRef.current === null && idle > maxFade) continue;
          surviving.push(ls);
          const hold = maxFade * 0.65, fadeWin = Math.max(1, maxFade - hold);
          drawLaserStrokeVisual(ls, idle <= hold ? 1 : Math.max(0, 1 - (idle - hold) / fadeWin), cam.zoom);
        }
        laserStrokesRef.current = surviving;
        if (activeLaserRef.current) drawLaserStrokeVisual(activeLaserRef.current, 1, cam.zoom);
      }
      ctx.restore();

      if (hasE) {
        const tr = eraserTrailRef.current.filter((pt) => now - pt.t < 240); eraserTrailRef.current = tr;
        if (tr.length > 1) { ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (let i = 1; i < tr.length; i++) { const l = 1 - (now - tr[i].t) / 240; ctx.strokeStyle = tObj.eraserTrail; ctx.globalAlpha = Math.max(0, l * 0.85); ctx.lineWidth = Math.max(1.5, l * 10); ctx.beginPath(); ctx.moveTo(tr[i - 1].x, tr[i - 1].y); ctx.lineTo(tr[i].x, tr[i].y); ctx.stroke(); } ctx.restore(); }
      }

      if (hasLH) {
        const lastKind = laserHoverTrailRef.current[laserHoverTrailRef.current.length - 1]?.kind || 'draw', isLaserTrail = lastKind === 'laser-neon' || lastKind === 'laser-pen';
        if (!isLaserTrail && !stateRef.current.penTrailEnabled) laserHoverTrailRef.current = [];
        else {
          const lTypeKey = lastKind === 'laser-pen' ? 'pen' : 'neon', lCfg = stateRef.current.laserConfigs?.[lTypeKey] || DEFAULT_LASER_CONFIGS.neon;
          const LIFE = isLaserTrail ? Math.max(0, lCfg.trailLength) : Math.max(0, stateRef.current.penTrailLength);
          const ht = LIFE <= 0 ? [] : laserHoverTrailRef.current.filter((pt) => now - pt.t < LIFE); laserHoverTrailRef.current = ht;
          if (ht.length > 0 && LIFE > 0) {
            const hex = isLaserTrail ? getAdaptiveColor(stateRef.current.toolColors.laser, curTheme) : getAdaptiveColor(stateRef.current.toolColors.draw, curTheme);
            const pThScale = stateRef.current.penTrailThickness || 1, lTh = lCfg.thickness || 7;
            ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            for (let i = 1; i < ht.length; i++) {
              const p0 = ht[i - 1], p1 = ht[i]; if (p0.kind !== p1.kind) continue;
              const l = Math.max(0, 1 - (now - p1.t) / LIFE), ez = l * l;
              if (lastKind === 'laser-neon') {
                ctx.strokeStyle = hex; ctx.globalAlpha = ez * 0.65; ctx.lineWidth = Math.max(0.8, ez * (lTh * 1.2)); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
                if (l > 0.35) { ctx.strokeStyle = '#FFFFFF'; ctx.globalAlpha = ez * 0.9; ctx.lineWidth = Math.max(0.5, ez * (lTh * 0.36)); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); }
              } else if (lastKind === 'laser-pen') {
                ctx.strokeStyle = hex; ctx.globalAlpha = ez * 0.92; ctx.lineWidth = Math.max(0.8, ez * lTh); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
              } else {
                ctx.strokeStyle = hex; ctx.globalAlpha = ez * 0.20; ctx.lineWidth = Math.max(1.2, ez * Math.min(14, Math.max(5.5, (stateRef.current.strokeSize || 4) * 1.3 * pThScale))); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
              }
            }
            const tip = ht[ht.length - 1], tl = Math.max(0, 1 - (now - tip.t) / LIFE);
            if (tl > 0.08) {
              if (lastKind === 'laser-neon') {
                ctx.strokeStyle = hex; ctx.globalAlpha = tl * 0.85; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(tip.x, tip.y, Math.max(7, lTh * 1.3), 0, Math.PI * 2); ctx.stroke();
                ctx.fillStyle = hex; ctx.shadowColor = hex; ctx.shadowBlur = 14; ctx.globalAlpha = tl; ctx.beginPath(); ctx.arc(tip.x, tip.y, Math.max(3, lTh * 0.6) * tl, 0, Math.PI * 2); ctx.fill();
                ctx.shadowBlur = 0; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(tip.x, tip.y, Math.max(1.4, lTh * 0.25) * tl, 0, Math.PI * 2); ctx.fill();
              } else if (lastKind === 'laser-pen') { ctx.fillStyle = hex; ctx.globalAlpha = tl * 0.9; ctx.beginPath(); ctx.arc(tip.x, tip.y, Math.max(2, lTh * 0.5) * tl, 0, Math.PI * 2); ctx.fill(); }
              else { ctx.fillStyle = hex; ctx.globalAlpha = tl * 0.28; ctx.beginPath(); ctx.arc(tip.x, tip.y, Math.max(2.6, (stateRef.current.strokeSize || 4) * 0.56 * pThScale), 0, Math.PI * 2); ctx.fill(); }
            }
            ctx.restore();
          }
        }
      }

      if (ghostOn) {
        const gs = ghostStylusPosRef.current, target = lastPointerPosRef.current;
        gs.x += (target.x - gs.x) * 0.45; gs.y += (target.y - gs.y) * 0.45;
        if (now - (gs.lastTime || 0) > 45) gs.speed *= 0.84;
        const speedFactor = Math.min(1, gs.speed * 0.42), wiggle = speedFactor > 0.03 ? Math.sin(now * 0.017) * (gs.active ? 0.068 : 0.032) * speedFactor : 0;
        gs.angle += (((75 * Math.PI) / 180 + wiggle) - gs.angle) * 0.35;
        const gKind = curTool === 'pencil' ? 'pencil' : curTool === 'laser' ? 'laser' : 'draw';
        const gColId = gKind === 'pencil' ? stateRef.current.toolColors.pencil : gKind === 'laser' ? stateRef.current.toolColors.laser : stateRef.current.toolColors.draw;
        drawGhostStylus(ctx, gs.x, gs.y, gs.angle, gKind, getAdaptiveColor(gColId, curTheme), tObj.mode === 'dark');
      }
      ctx.restore();
    };
    rafId = requestAnimationFrame(renderFrame);
    return () => { if (rafId) cancelAnimationFrame(rafId); window.removeEventListener('resize', resize); window.removeEventListener('orientationchange', resize); window.visualViewport?.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVisChange); };
  }, []);

  const clearHoldTimer = useCallback(() => { if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; } }, []);
  const scheduleHoldRecognition = useCallback((wp) => {
    clearHoldTimer(); holdAnchorRef.current = { x: wp.x, y: wp.y };
    holdTimerRef.current = setTimeout(() => {
      const curLaser = activeLaserRef.current;
      if (curLaser && !curLaser.snapped) {
        const res = recognizeHeldShape(curLaser.points);
        if (res) { curLaser.points = res.points; curLaser.closed = Boolean(res.closed); curLaser.snapped = true; laserLastActivityRef.current = performance.now(); needsRenderRef.current = true; showToast(`Laser Snapped: ${res.label}`); }
        return;
      }
      const cur = activeStrokeRef.current; if (!cur || (cur.type !== 'draw' && cur.type !== 'pencil') || cur.snapped) return;
      const res = recognizeHeldShape(cur.points);
      if (res) {
        cur.points = res.points; cur.closed = Boolean(res.closed); cur.snapped = true;
        if (res.ellipseMarkers) cur.ellipseMarkers = true;
        if (res.label === 'Line') cur.colorId = stateRef.current.toolColors[cur.type] || stateRef.current.toolColors.draw;
        else if (res.label === 'Arrow') cur.colorId = consumeRandomHighContrastColor();
        else if (['Rectangle', 'Square', 'Circle', 'Ellipse', 'Triangle', 'Polygon', 'Container'].includes(res.label)) cur.colorId = consumeNextShapeColor();
        if ((res.label === 'Rectangle' || res.label === 'Square') && (!cur.fill || cur.fill === 'none')) cur.fill = 'semi';
        cur.bounds = computeBounds(cur); needsRenderRef.current = true; showToast(`Snapped: ${res.label}`);
      }
    }, 875);
  }, [clearHoldTimer, consumeNextShapeColor, consumeRandomHighContrastColor, showToast]);

  const snapPolygonPoint = useCallback((rawWp, shiftKey) => {
    const d = polygonDraftRef.current, snapDist = 14 / cameraRef.current.zoom;
    let bestPt = { x: rawWp.x, y: rawWp.y }, snapTarget = null, bestD = snapDist;
    if (d && d.points.length >= 1) {
      for (let i = 0; i < d.points.length - 1; i++) { const dist = Math.hypot(rawWp.x - d.points[i].x, rawWp.y - d.points[i].y); if (dist < bestD) { bestD = dist; bestPt = { x: d.points[i].x, y: d.points[i].y }; snapTarget = bestPt; } }
    }
    if (!snapTarget) {
      for (const s of strokesRef.current) {
        if (s.type === 'draw' && s.points && s.points.length >= 2 && s.points.length <= 24) {
          for (const cp of s.points) { const dist = Math.hypot(rawWp.x - cp.x, rawWp.y - cp.y); if (dist < bestD) { bestD = dist; bestPt = { x: cp.x, y: cp.y }; snapTarget = bestPt; } }
        }
      }
    }
    if (!snapTarget && shiftKey && d && d.points.length > 0) {
      const prev = d.points[d.points.length - 1], rawL = Math.hypot(rawWp.x - prev.x, rawWp.y - prev.y), sn = Math.PI / 12, a = Math.round(Math.atan2(rawWp.y - prev.y, rawWp.x - prev.x) / sn) * sn;
      bestPt = { x: prev.x + Math.cos(a) * rawL, y: prev.y + Math.sin(a) * rawL };
    }
    return { pt: bestPt, snapTarget };
  }, []);

  const handlePointerDown = useCallback((e) => {
    ctrlTapCandidateRef.current = false; clearHamburgerTimers(); clearWheelHoverTimer(); clearToolHoverTimer();
    setHamburgerOpen(false); setPageOverviewOpen(false); setColorWheelOpen(false); setToolSettingsOpen(null);
    const isAndroidSPenErase = isAndroidDevice() && e.pointerType === 'pen' && (e.button === 2 || e.button === 5 || (e.buttons & 2) !== 0 || (e.buttons & 32) !== 0);
    if (e.pointerType === 'pen' && !isAndroidDevice() && (e.button === 2 || e.button === 5)) { e.preventDefault(); clearHoldTimer(); if (editingTextRef.current) commitEditingText(editingTextRef.current); openPieMenuAt(e.clientX, e.clientY, 'pen'); return; }
    if (pieMenuRef.current && !pieMenuRef.current.closing) { closePieMenuClockwise(); return; }

    const canvas = canvasRef.current; if (!canvas) return;
    if ((e.button === 2 && e.pointerType !== 'pen') || isAndroidSPenErase) {
      e.preventDefault(); clearHoldTimer(); try { canvas.setPointerCapture(e.pointerId); } catch {}
      rightMouseEraserRef.current = true; erasedThisDragRef.current = false; preEraseSnapshotRef.current = strokesRef.current;
      eraserTrailRef.current.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      const wpR = screenToWorld(e.clientX, e.clientY), thR = (isAndroidSPenErase ? 14 : 12) / cameraRef.current.zoom;
      const remR = eraseStrokesAtPoint(strokesRef.current, wpR.x, wpR.y, thR);
      if (remR.length !== strokesRef.current.length) {
        erasedThisDragRef.current = true; strokesRef.current = remR;
        if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = remR;
        selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; needsRenderRef.current = true;
      }
      return;
    }

    const { tool: curTool, isSpacePressed: spaceDown } = stateRef.current;
    if (spaceDown) return;
    if (editingTextRef.current) { e.preventDefault(); commitEditingText(editingTextRef.current); if (curTool === 'text') return; }

    if (curTool === 'text' && e.button !== 1) {
      e.preventDefault(); const wp = screenToWorld(e.clientX, e.clientY), th = 10 / cameraRef.current.zoom;
      let hitText = null; for (let i = strokesRef.current.length - 1; i >= 0; i--) { const it = strokesRef.current[i]; if (it.type === 'text' && !it.locked && isPointNearStroke(wp.x, wp.y, it, th)) { hitText = it; break; } }
      if (hitText) setEditingText({ id: hitText.id, text: hitText.text, x: hitText.x, y: hitText.y, fontSize: hitText.fontSize || 24, colorId: hitText.colorId, isNew: false, openedAt: performance.now() });
      else { const fs = strokeSizeToFontSize(stateRef.current.strokeSize); setEditingText({ id: makeId(), text: '', x: wp.x, y: wp.y - fs * 0.55, fontSize: fs, colorId: stateRef.current.toolColors.draw, isNew: true, openedAt: performance.now() }); }
      return;
    }

    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointersRef.current.size === 2) {
        clearHoldTimer(); activeStrokeRef.current = null; activeLaserRef.current = null; lassoRef.current = null; marqueeRectRef.current = null; insertSpaceRef.current = null;
        const pts = Array.from(activePointersRef.current.values());
        pinchStateRef.current = { startDist: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)), startZoom: cameraRef.current.zoom, lastMidX: (pts[0].x + pts[1].x) * 0.5, lastMidY: (pts[0].y + pts[1].y) * 0.5 };
        return;
      }
    }

    if (e.button === 1 || curTool === 'hand') { if (e.button === 1) e.preventDefault(); isPanningRef.current = true; panStartRef.current = { x: e.clientX, y: e.clientY, camX: cameraRef.current.x, camY: cameraRef.current.y }; return; }
    const wp = screenToWorld(e.clientX, e.clientY), cam = cameraRef.current;

    if (curTool === 'insert-space') {
      selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; const startY = wp.y, aff = new Set();
      for (const it of strokesRef.current) if ((it.bounds || computeBounds(it)).minY >= startY - 2) aff.add(it.id);
      insertSpaceRef.current = { startY, currentY: startY, originalStrokes: strokesRef.current, affectedIds: aff }; insertSpaceHoverYRef.current = null; needsRenderRef.current = true; return;
    }

    if (curTool === 'select') {
      const selItemsNow = strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id)), anySelectedLocked = selItemsNow.some((s) => s.locked);
      if (selItemsNow.length > 0 && !anySelectedLocked) {
        const sb = getCombinedBounds(selItemsNow);
        if (sb) {
          const pad = 8 / cam.zoom, x1 = sb.minX - pad, y1 = sb.minY - pad, x2 = sb.maxX + pad, y2 = sb.maxY + pad, cx = (x1 + x2) * 0.5, cy = (y1 + y2) * 0.5, rotY = y1 - 28 / cam.zoom, hh = 12 / cam.zoom;
          const px = pivotRef.current ? pivotRef.current.x : cx, py = pivotRef.current ? pivotRef.current.y : cy;
          if (Math.hypot(wp.x - px, wp.y - py) <= hh) { transformStateRef.current = { mode: 'pivot' }; return; }
          if (Math.hypot(wp.x - cx, wp.y - rotY) <= hh) {
            if (!pivotRef.current) pivotRef.current = { x: cx, y: cy };
            transformStateRef.current = { mode: 'rotate', pivot: { x: px, y: py }, startAngle: Math.atan2(wp.y - py, wp.x - px) };
            dragOriginalStrokesRef.current = strokesRef.current.map((s) => (selectedIdsRef.current.has(s.id) ? cloneStrokeItem(s) : s));
            setIsHidingTransformUI(true); needsRenderRef.current = true; return;
          }
          const hitScale = [{ name: 'tl', x: x1, y: y1 }, { name: 't', x: cx, y: y1 }, { name: 'tr', x: x2, y: y1 }, { name: 'r', x: x2, y: cy }, { name: 'br', x: x2, y: y2 }, { name: 'b', x: cx, y: y2 }, { name: 'bl', x: x1, y: y2 }, { name: 'l', x: x1, y: cy }].find((h) => Math.hypot(wp.x - h.x, wp.y - h.y) <= hh);
          if (hitScale) {
            transformStateRef.current = { mode: 'scale', handle: hitScale.name, anchor: { x: px, y: py }, origBox: { x1, y1, x2, y2 }, origPivot: pivotRef.current ? { ...pivotRef.current } : null };
            dragOriginalStrokesRef.current = strokesRef.current.map((s) => (selectedIdsRef.current.has(s.id) ? cloneStrokeItem(s) : s));
            setIsHidingTransformUI(true); needsRenderRef.current = true; return;
          }
        }
      }

      const th = 10 / cam.zoom, hitsAtPoint = [];
      for (let i = strokesRef.current.length - 1; i >= 0; i--) if (isPointNearStroke(wp.x, wp.y, strokesRef.current[i], th)) hitsAtPoint.push(strokesRef.current[i]);

      if (hitsAtPoint.length > 0) {
        const now = performance.now(), sameSpot = Math.hypot(e.clientX - lastSelectClickRef.current.x, e.clientY - lastSelectClickRef.current.y) <= 7 && (now - lastSelectClickRef.current.time < 1200);
        let hitItem = hitsAtPoint[0];
        if (sameSpot && hitsAtPoint.length > 1 && !e.shiftKey) {
          const curHitIdx = hitsAtPoint.findIndex((it) => selectedIdsRef.current.has(it.id));
          if (curHitIdx !== -1) hitItem = hitsAtPoint[(curHitIdx + 1) % hitsAtPoint.length];
        }
        lastSelectClickRef.current = { x: e.clientX, y: e.clientY, time: now };
        if (hitItem.type === 'model3d' && !hitItem.locked) {
          const isDbl = e.detail >= 2 || (lastModelClickRef.current.id === hitItem.id && now - lastModelClickRef.current.time < 400);
          lastModelClickRef.current = { id: hitItem.id, time: now };
          if (isDbl) { e.preventDefault(); try { canvas.releasePointerCapture(e.pointerId); } catch {} openModelEditor(hitItem); return; }
        }
        if (hitItem.type === 'text' && !hitItem.locked && e.detail >= 2) {
          e.preventDefault(); try { canvas.releasePointerCapture(e.pointerId); } catch {}
          selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null;
          setEditingText({ id: hitItem.id, text: hitItem.text, x: hitItem.x, y: hitItem.y, fontSize: hitItem.fontSize || 24, colorId: hitItem.colorId, isNew: false, openedAt: performance.now() }); return;
        }
        if (hitItem.groupId && e.detail >= 2) {
          isolatedGroupIdRef.current = hitItem.groupId; selectedIdsRef.current = new Set([hitItem.id]); pivotRef.current = hitItem.pivot ? { ...hitItem.pivot } : null;
          showToast('Editing inside Group (click outside to exit)');
        } else {
          if (isolatedGroupIdRef.current && hitItem.groupId !== isolatedGroupIdRef.current) isolatedGroupIdRef.current = null;
          const inIsolation = Boolean(isolatedGroupIdRef.current && hitItem.groupId === isolatedGroupIdRef.current);
          const members = (!inIsolation && hitItem.groupId) ? strokesRef.current.filter((s) => s.groupId === hitItem.groupId).map((s) => s.id) : [hitItem.id];
          if (e.shiftKey) {
            if (selectedIdsRef.current.has(hitItem.id)) members.forEach((id) => selectedIdsRef.current.delete(id));
            else members.forEach((id) => selectedIdsRef.current.add(id));
            const firstSel = strokesRef.current.find((s) => selectedIdsRef.current.has(s.id)); pivotRef.current = firstSel?.pivot ? { ...firstSel.pivot } : null;
          } else if (!selectedIdsRef.current.has(hitItem.id) || (sameSpot && hitsAtPoint.length > 1)) {
            selectedIdsRef.current = new Set(members); pivotRef.current = hitItem.pivot ? { ...hitItem.pivot } : null;
          }
        }
        if (!strokesRef.current.some((s) => selectedIdsRef.current.has(s.id) && s.locked)) {
          transformStateRef.current = { mode: 'move', startX: wp.x, startY: wp.y, origPivot: pivotRef.current ? { ...pivotRef.current } : null };
          dragOriginalStrokesRef.current = strokesRef.current; setIsMovingSelection(true);
        }
        syncSelectedModelUI(); needsRenderRef.current = true;
      } else {
        isolatedGroupIdRef.current = null; setOutlineMenuOpen(false);
        const baseSelection = e.shiftKey ? new Set(selectedIdsRef.current) : new Set();
        if (!e.shiftKey) { selectedIdsRef.current.clear(); pivotRef.current = null; }
        if (e.shiftKey) lassoRef.current = { points: [{ x: wp.x, y: wp.y }], bounds: { minX: wp.x, minY: wp.y, maxX: wp.x, maxY: wp.y }, baseSelection };
        else marqueeRectRef.current = { x1: wp.x, y1: wp.y, x2: wp.x, y2: wp.y, baseSelection };
        syncSelectedModelUI(); needsRenderRef.current = true;
      }
      return;
    }

    if (curTool === 'eraser') {
      erasedThisDragRef.current = false; preEraseSnapshotRef.current = strokesRef.current; eraserTrailRef.current.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      const rem = eraseStrokesAtPoint(strokesRef.current, wp.x, wp.y, 12 / cam.zoom);
      if (rem.length !== strokesRef.current.length) {
        erasedThisDragRef.current = true; strokesRef.current = rem;
        if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = rem;
        selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; needsRenderRef.current = true;
      }
      return;
    }
    if (curTool === 'laser') {
      laserHoverTrailRef.current = []; laserLastActivityRef.current = performance.now();
      const lStyle = stateRef.current.laserType || 'neon', lCfg = stateRef.current.laserConfigs?.[lStyle] || DEFAULT_LASER_CONFIGS.neon;
      if (stateRef.current.ghostStylusEnabled) ghostStylusPosRef.current.active = true;
      activeLaserRef.current = { id: makeId(), colorId: stateRef.current.toolColors.laser, laserStyle: lStyle, thickness: lCfg.thickness, postFade: lCfg.postFade, points: [{ x: wp.x, y: wp.y }], startPt: { x: wp.x, y: wp.y }, snapped: false, closed: false, createdAt: performance.now() };
      if (!e.shiftKey) scheduleHoldRecognition(wp);
      needsRenderRef.current = true; return;
    }
    if (curTool === 'polygon') {
      selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null;
      const d = polygonDraftRef.current, { pt: snappedPt } = snapPolygonPoint(wp, e.shiftKey);
      if (!d) polygonDraftRef.current = { points: [snappedPt], hoverPt: snappedPt, hoverSnapPt: null, colorId: consumeNextShapeColor(), size: stateRef.current.strokeSize, dash: stateRef.current.dashStyle, fill: stateRef.current.fillMode };
      else {
        if (e.detail >= 2) { const last = d.points[d.points.length - 1]; if (last && Math.hypot(snappedPt.x - last.x, snappedPt.y - last.y) > 4 / cam.zoom) d.points.push(snappedPt); commitPolygonDraft(false); return; }
        const first = d.points[0]; if (d.points.length >= 3 && Math.hypot(snappedPt.x - first.x, snappedPt.y - first.y) <= 14 / cam.zoom) { commitPolygonDraft(true); return; }
        d.points.push(snappedPt);
      }
      needsRenderRef.current = true; return;
    }
    if (curTool === 'resistor') {
      selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; shapeOriginRef.current = { x: wp.x, y: wp.y };
      const r = { id: makeId(), type: 'resistor', shapeMode: 'resistor', p1: { x: wp.x, y: wp.y }, p2: { x: wp.x, y: wp.y }, coilCount: 5, colorId: consumeRandomHighContrastColor(), size: stateRef.current.strokeSize };
      r.bounds = computeBounds(r); activeStrokeRef.current = r; needsRenderRef.current = true; return;
    }
    if (PROCEDURAL_3D_TOOLS.includes(curTool)) {
      selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; shapeOriginRef.current = { x: wp.x, y: wp.y };
      const g = { id: makeId(), type: curTool === 'xy-plane' ? 'xy-plane' : 'coord-grid', shapeMode: curTool, x: wp.x, y: wp.y, w: 24, h: 24, colorId: consumeNextShapeColor(), size: stateRef.current.strokeSize, rotation: 0 };
      g.bounds = computeBounds(g); activeStrokeRef.current = g; needsRenderRef.current = true; return;
    }
    if (curTool === 'rect' || curTool === 'circle' || curTool === 'arrow') {
      selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; shapeOriginRef.current = { x: wp.x, y: wp.y };
      const closed = curTool === 'rect' || curTool === 'circle', shapeCol = curTool === 'arrow' ? consumeRandomHighContrastColor() : consumeNextShapeColor();
      const ns = { id: makeId(), type: 'draw', shapeMode: curTool, ellipseMarkers: curTool === 'circle', colorId: shapeCol, size: stateRef.current.strokeSize, dash: stateRef.current.dashStyle, fill: closed ? stateRef.current.fillMode : 'none', closed, snapped: true, points: buildShapePoints(curTool, wp, wp, e.shiftKey) };
      ns.bounds = computeBounds(ns); activeStrokeRef.current = ns; needsRenderRef.current = true; return;
    }
    if (curTool === 'draw' || curTool === 'pencil' || curTool === 'highlighter') {
      selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null;
      if (stateRef.current.ghostStylusEnabled && (curTool === 'draw' || curTool === 'pencil')) ghostStylusPosRef.current.active = true;
      activeStrokeRef.current = { id: makeId(), type: curTool, colorId: curTool === 'highlighter' ? stateRef.current.toolColors.highlighter : curTool === 'pencil' ? stateRef.current.toolColors.pencil : stateRef.current.toolColors.draw, size: stateRef.current.strokeSize, dash: curTool === 'draw' ? stateRef.current.dashStyle : 'solid', fill: curTool === 'draw' ? stateRef.current.fillMode : 'none', closed: false, snapped: false, startPt: { x: wp.x, y: wp.y }, points: [{ x: wp.x, y: wp.y, p: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.56 }] };
      if ((curTool === 'draw' || curTool === 'pencil') && !e.shiftKey) scheduleHoldRecognition(wp); needsRenderRef.current = true;
    }
  }, [clearHamburgerTimers, clearHoldTimer, clearToolHoverTimer, clearWheelHoverTimer, closePieMenuClockwise, commitEditingText, commitPolygonDraft, consumeNextShapeColor, consumeRandomHighContrastColor, openModelEditor, openPieMenuAt, scheduleHoldRecognition, screenToWorld, showToast, snapPolygonPoint, syncSelectedModelUI]);
  const handlePointerMove = useCallback((e) => {
    if (e.pointerType === 'pen' && !isAndroidDevice() && !rightMouseEraserRef.current) {
      const bp = (e.buttons & 2) !== 0 || (e.buttons & 32) !== 0;
      if (bp && !penBarrelDownRef.current && !(pieMenuRef.current && !pieMenuRef.current.closing)) {
        penBarrelDownRef.current = true; clearHamburgerTimers(); setHamburgerOpen(false); clearHoldTimer();
        openPieMenuAt(e.clientX, e.clientY, 'pen-hover'); return;
      } else if (!bp && penBarrelDownRef.current) penBarrelDownRef.current = false;
    }
    if ((pieMenuRef.current && !pieMenuRef.current.closing) || stateRef.current.isSpacePressed) return;

    if (rightMouseEraserRef.current) {
      const stillActive = isAndroidDevice()
        ? ((e.buttons & 1) !== 0 || (e.buttons & 2) !== 0 || (e.buttons & 32) !== 0)
        : (e.buttons & 2) !== 0;
      if (!stillActive) {
        rightMouseEraserRef.current = false;
        if (preEraseSnapshotRef.current !== null) {
          if (erasedThisDragRef.current) {
            pushDocHistory({ kind: 'strokes', pageId: pagesRef.current[activePageIdxRef.current]?.id, prevStrokes: preEraseSnapshotRef.current, nextStrokes: strokesRef.current });
            markDirty(true); syncFlags();
          }
          preEraseSnapshotRef.current = null; erasedThisDragRef.current = false;
        }
        return;
      }
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e], th = (isAndroidDevice() ? 14 : 12) / cameraRef.current.zoom, now = performance.now();
      for (const ev of evs) {
        eraserTrailRef.current.push({ x: ev.clientX, y: ev.clientY, t: now });
        const p = screenToWorld(ev.clientX, ev.clientY), rem = eraseStrokesAtPoint(strokesRef.current, p.x, p.y, th);
        if (rem.length !== strokesRef.current.length) {
          erasedThisDragRef.current = true; strokesRef.current = rem;
          if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = rem;
          selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null;
        }
      }
      needsRenderRef.current = true; return;
    }

    if (e.pointerType === 'touch' && activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointersRef.current.size === 2 && pinchStateRef.current) {
        const pts = Array.from(activePointersRef.current.values()), ps = pinchStateRef.current, cam = cameraRef.current;
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y), mx = (pts[0].x + pts[1].x) * 0.5, my = (pts[0].y + pts[1].y) * 0.5;
        const tz = Math.max(0.1, Math.min(8, ps.startZoom * (dist / ps.startDist)));
        cam.x = mx - ((ps.lastMidX - cam.x) / cam.zoom) * tz; cam.y = my - ((ps.lastMidY - cam.y) / cam.zoom) * tz;
        cam.zoom = tz; ps.lastMidX = mx; ps.lastMidY = my; needsRenderRef.current = true; syncFlags(); return;
      }
    }

    if (isPanningRef.current) {
      if (e.pointerType === 'mouse' && e.buttons === 0) { isPanningRef.current = false; bumpModelOverlay(); return; }
      cameraRef.current.x = panStartRef.current.camX + (e.clientX - panStartRef.current.x);
      cameraRef.current.y = panStartRef.current.camY + (e.clientY - panStartRef.current.y);
      needsRenderRef.current = true; return;
    }

    const wp = screenToWorld(e.clientX, e.clientY);
    if (insertSpaceRef.current) {
      const dy = wp.y - insertSpaceRef.current.startY; insertSpaceRef.current.currentY = wp.y;
      const next = insertSpaceRef.current.originalStrokes.map((s) => (insertSpaceRef.current.affectedIds.has(s.id) ? translateItem(s, 0, dy) : s));
      strokesRef.current = next; if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = next;
      needsRenderRef.current = true; return;
    }
    if (stateRef.current.tool === 'insert-space' && e.buttons === 0) { insertSpaceHoverYRef.current = wp.y; needsRenderRef.current = true; return; }

    if (transformStateRef.current) {
      const ts = transformStateRef.current;
      if (ts.mode === 'pivot') { pivotRef.current = { x: wp.x, y: wp.y }; needsRenderRef.current = true; return; }
      if (ts.mode === 'rotate' && dragOriginalStrokesRef.current) {
        let d = Math.atan2(wp.y - ts.pivot.y, wp.x - ts.pivot.x) - ts.startAngle;
        if (e.shiftKey) d = Math.round(d / ((15 * Math.PI) / 180)) * ((15 * Math.PI) / 180);
        const next = dragOriginalStrokesRef.current.map((s) => (selectedIdsRef.current.has(s.id) ? rotateItem(s, ts.pivot.x, ts.pivot.y, d) : s));
        strokesRef.current = next; if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = next;
        needsRenderRef.current = true; return;
      }
     if (ts.mode === 'scale' && dragOriginalStrokesRef.current) {
        const { x1, y1, x2, y2 } = ts.origBox, h = ts.handle;
        const ax = ts.anchor ? ts.anchor.x : (x1 + x2) * 0.5;
        const ay = ts.anchor ? ts.anchor.y : (y1 + y2) * 0.5;
        const minDenom = 6 / cameraRef.current.zoom;
        let sx = 1, sy = 1;
        if (h.includes('r')) { const d = x2 - ax; sx = Math.abs(d) > minDenom ? (wp.x - ax) / d : 1; }
        else if (h.includes('l')) { const d = x1 - ax; sx = Math.abs(d) > minDenom ? (wp.x - ax) / d : 1; }
        if (h.includes('b')) { const d = y2 - ay; sy = Math.abs(d) > minDenom ? (wp.y - ay) / d : 1; }
        else if (h.includes('t')) { const d = y1 - ay; sy = Math.abs(d) > minDenom ? (wp.y - ay) / d : 1; }
        if (Math.abs(sx) < 0.05) sx = sx < 0 ? -0.05 : 0.05;
        if (Math.abs(sy) < 0.05) sy = sy < 0 ? -0.05 : 0.05;
        if (e.shiftKey && h.length === 2) {
          const u = (Math.abs(sx) + Math.abs(sy)) * 0.5;
          sx = (sx < 0 ? -1 : 1) * u;
          sy = (sy < 0 ? -1 : 1) * u;
        }
        const next = dragOriginalStrokesRef.current.map((s) => (selectedIdsRef.current.has(s.id) ? scaleItem(s, ax, ay, sx, sy) : s));
        strokesRef.current = next;
        if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = next;
        if (ts.origPivot) pivotRef.current = { x: ax + (ts.origPivot.x - ax) * sx, y: ay + (ts.origPivot.y - ay) * sy };
        needsRenderRef.current = true; return;
      }
      if (ts.mode === 'move' && dragOriginalStrokesRef.current) {
        let dx = wp.x - ts.startX, dy = wp.y - ts.startY;
        if (e.shiftKey) { if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0; }
        const next = dragOriginalStrokesRef.current.map((s) => (selectedIdsRef.current.has(s.id) ? translateItem(s, dx, dy) : s));
        strokesRef.current = next; if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = next;
        if (ts.origPivot) pivotRef.current = { x: ts.origPivot.x + dx, y: ts.origPivot.y + dy };
        needsRenderRef.current = true; return;
      }
    }

    if (marqueeRectRef.current) {
      const mr = marqueeRectRef.current; mr.x2 = wp.x; mr.y2 = wp.y;
      const rBox = { minX: Math.min(mr.x1, mr.x2), minY: Math.min(mr.y1, mr.y2), maxX: Math.max(mr.x1, mr.x2), maxY: Math.max(mr.y1, mr.y2) };
      const hits = new Set(mr.baseSelection);
      for (const s of strokesRef.current) if (!s.locked && !hits.has(s.id) && boxesIntersect(s.bounds || computeBounds(s), rBox)) hits.add(s.id);
      selectedIdsRef.current = expandSelectionWithGroups(hits, strokesRef.current);
      const firstSel = strokesRef.current.find((s) => selectedIdsRef.current.has(s.id)); pivotRef.current = firstSel?.pivot ? { ...firstSel.pivot } : null;
      needsRenderRef.current = true; return;
    }

    if (lassoRef.current) {
      const l = lassoRef.current, last = l.points[l.points.length - 1];
      if (!last || Math.hypot(wp.x - last.x, wp.y - last.y) >= 3.5 / cameraRef.current.zoom) {
        l.points.push({ x: wp.x, y: wp.y });
        if (wp.x < l.bounds.minX) l.bounds.minX = wp.x; if (wp.y < l.bounds.minY) l.bounds.minY = wp.y;
        if (wp.x > l.bounds.maxX) l.bounds.maxX = wp.x; if (wp.y > l.bounds.maxY) l.bounds.maxY = wp.y;
        const tr = 6 / cameraRef.current.zoom, hits = new Set(l.baseSelection);
        for (const s of strokesRef.current) if (!s.locked && !hits.has(s.id) && isItemHitByLasso(s, l.points, l.bounds, tr)) hits.add(s.id);
        selectedIdsRef.current = expandSelectionWithGroups(hits, strokesRef.current);
        const firstSel = strokesRef.current.find((s) => selectedIdsRef.current.has(s.id)); pivotRef.current = firstSel?.pivot ? { ...firstSel.pivot } : null;
        needsRenderRef.current = true;
      }
      return;
    }

    if (stateRef.current.tool === 'eraser' && preEraseSnapshotRef.current !== null) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e], th = 12 / cameraRef.current.zoom, now = performance.now();
      for (const ev of evs) {
        eraserTrailRef.current.push({ x: ev.clientX, y: ev.clientY, t: now });
        const p = screenToWorld(ev.clientX, ev.clientY), rem = eraseStrokesAtPoint(strokesRef.current, p.x, p.y, th);
        if (rem.length !== strokesRef.current.length) {
          erasedThisDragRef.current = true; strokesRef.current = rem;
          if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = rem;
          selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null;
        }
      }
      needsRenderRef.current = true; return;
    }

    if (activeLaserRef.current) {
      const curL = activeLaserRef.current; laserLastActivityRef.current = performance.now();
      if (e.shiftKey && curL.startPt && !ctrlShiftTempLaserRef.current) {
        clearHoldTimer();
        const st = curL.startPt, rawL = Math.hypot(wp.x - st.x, wp.y - st.y), sn = Math.PI / 12, a = Math.round(Math.atan2(wp.y - st.y, wp.x - st.x) / sn) * sn;
        curL.points = [st, { x: st.x + Math.cos(a) * rawL, y: st.y + Math.sin(a) * rawL }];
        curL.snapped = true; curL.closed = false; needsRenderRef.current = true; return;
      }
      if (curL.snapped) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e], pts = curL.points;
      for (const ev of evs) { const p = screenToWorld(ev.clientX, ev.clientY), last = pts[pts.length - 1]; if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1.2) pts.push({ x: p.x, y: p.y }); }
      if (holdAnchorRef.current && Math.hypot(wp.x - holdAnchorRef.current.x, wp.y - holdAnchorRef.current.y) > 6 / cameraRef.current.zoom) scheduleHoldRecognition(wp);
      needsRenderRef.current = true; return;
    }

    if (stateRef.current.tool === 'laser' && e.buttons === 0) {
      const kind = stateRef.current.laserType === 'pen' ? 'laser-pen' : 'laser-neon', now = performance.now(), trail = laserHoverTrailRef.current, last = trail[trail.length - 1];
      if (last && last.kind === kind) {
        const dist = Math.hypot(e.clientX - last.x, e.clientY - last.y);
        if (dist > 1.5) {
          const steps = Math.min(40, Math.max(1, Math.ceil(dist / 2.5)));
          for (let s = 1; s <= steps; s++) { const t = s / steps; trail.push({ x: last.x + (e.clientX - last.x) * t, y: last.y + (e.clientY - last.y) * t, t: last.t + (now - last.t) * t, kind }); }
        }
      } else laserHoverTrailRef.current = [{ x: e.clientX, y: e.clientY, t: now, kind }];
      needsRenderRef.current = true; return;
    }

    if (stateRef.current.tool === 'draw' && stateRef.current.penTrailEnabled && e.buttons === 0) {
      const kind = 'draw', now = performance.now(), trail = laserHoverTrailRef.current, last = trail[trail.length - 1];
      if (last && last.kind === kind) {
        const dist = Math.hypot(e.clientX - last.x, e.clientY - last.y);
        if (dist > 1.5) {
          const steps = Math.min(40, Math.max(1, Math.ceil(dist / 2.5)));
          for (let s = 1; s <= steps; s++) { const t = s / steps; trail.push({ x: last.x + (e.clientX - last.x) * t, y: last.y + (e.clientY - last.y) * t, t: last.t + (now - last.t) * t, kind }); }
        }
      } else laserHoverTrailRef.current = [{ x: e.clientX, y: e.clientY, t: now, kind }];
      needsRenderRef.current = true; return;
    }

    if (stateRef.current.tool === 'polygon' && polygonDraftRef.current) {
      const { pt, snapTarget } = snapPolygonPoint(wp, e.shiftKey);
      polygonDraftRef.current.hoverPt = pt; polygonDraftRef.current.hoverSnapPt = snapTarget; needsRenderRef.current = true; return;
    }

    if (activeStrokeRef.current) {
      const cur = activeStrokeRef.current;
      if (cur.shapeMode === 'resistor' && shapeOriginRef.current) {
        let tx = wp.x, ty = wp.y;
        if (e.shiftKey) {
          const sx = shapeOriginRef.current.x, sy = shapeOriginRef.current.y, rawL = Math.hypot(tx - sx, ty - sy);
          const sn = Math.PI / 12, a = Math.round(Math.atan2(ty - sy, tx - sx) / sn) * sn;
          tx = sx + Math.cos(a) * rawL; ty = sy + Math.sin(a) * rawL;
        }
        cur.p2 = { x: tx, y: ty }; cur.bounds = computeBounds(cur); needsRenderRef.current = true; return;
      }
      if (PROCEDURAL_3D_TOOLS.includes(cur.shapeMode) && shapeOriginRef.current) {
        let dx = wp.x - shapeOriginRef.current.x, dy = wp.y - shapeOriginRef.current.y;
        if (e.shiftKey) { const side = Math.max(Math.abs(dx), Math.abs(dy)); dx = (dx < 0 ? -1 : 1) * side; dy = (dy < 0 ? -1 : 1) * side; }
        cur.x = Math.min(shapeOriginRef.current.x, shapeOriginRef.current.x + dx); cur.y = Math.min(shapeOriginRef.current.y, shapeOriginRef.current.y + dy);
        cur.w = Math.max(20, Math.abs(dx)); cur.h = Math.max(20, Math.abs(dy)); cur.bounds = computeBounds(cur); needsRenderRef.current = true; return;
      }
      if (cur.shapeMode && shapeOriginRef.current) { cur.points = buildShapePoints(cur.shapeMode, shapeOriginRef.current, wp, e.shiftKey); cur.bounds = computeBounds(cur); needsRenderRef.current = true; return; }
      if ((cur.type === 'draw' || cur.type === 'pencil') && e.shiftKey && cur.startPt) {
        clearHoldTimer();
        const st = cur.startPt, rawL = Math.hypot(wp.x - st.x, wp.y - st.y), sn = Math.PI / 12, a = Math.round(Math.atan2(wp.y - st.y, wp.x - st.x) / sn) * sn;
        cur.points = [{ x: st.x, y: st.y, p: 0.56 }, { x: st.x + Math.cos(a) * rawL, y: st.y + Math.sin(a) * rawL, p: 0.56 }];
        cur.snapped = true; cur.straightVerts = true; cur.bounds = computeBounds(cur); needsRenderRef.current = true; return;
      }
      if (cur.snapped) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e], pts = cur.points;
      for (const ev of evs) {
        const p = screenToWorld(ev.clientX, ev.clientY), last = pts[pts.length - 1];
        if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1.1 / cameraRef.current.zoom) pts.push({ x: p.x, y: p.y, p: ev.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.56 });
      }
      if ((cur.type === 'draw' || cur.type === 'pencil') && holdAnchorRef.current && Math.hypot(wp.x - holdAnchorRef.current.x, wp.y - holdAnchorRef.current.y) > 6 / cameraRef.current.zoom) scheduleHoldRecognition(wp);
      needsRenderRef.current = true;
    }
  }, [bumpModelOverlay, clearHamburgerTimers, clearHoldTimer, markDirty, openPieMenuAt, pushDocHistory, scheduleHoldRecognition, screenToWorld, snapPolygonPoint, syncFlags]);

  const handlePointerUp = useCallback((e) => {
    clearHoldTimer(); ghostStylusPosRef.current.active = false;
    if (rightMouseEraserRef.current) {
      rightMouseEraserRef.current = false;
      if (preEraseSnapshotRef.current !== null) {
        if (erasedThisDragRef.current) { pushDocHistory({ kind: 'strokes', pageId: pagesRef.current[activePageIdxRef.current]?.id, prevStrokes: preEraseSnapshotRef.current, nextStrokes: strokesRef.current }); markDirty(true); syncFlags(); }
        preEraseSnapshotRef.current = null; erasedThisDragRef.current = false;
      }
      return;
    }
    if (e.pointerType === 'touch') { activePointersRef.current.delete(e.pointerId); if (activePointersRef.current.size < 2) pinchStateRef.current = null; }
    if (isPanningRef.current) { isPanningRef.current = false; bumpModelOverlay(); return; }
    if (insertSpaceRef.current) {
      const { startY, currentY, originalStrokes, affectedIds } = insertSpaceRef.current; insertSpaceRef.current = null;
      if (Math.abs(currentY - startY) > 0.5 && affectedIds.size > 0) { pushDocHistory({ kind: 'strokes', pageId: pagesRef.current[activePageIdxRef.current]?.id, prevStrokes: originalStrokes, nextStrokes: strokesRef.current }); markDirty(true); syncFlags(); }
      needsRenderRef.current = true; return;
    }
    if (transformStateRef.current) {
      const mode = transformStateRef.current.mode; transformStateRef.current = null;
      if (mode === 'move') setIsMovingSelection(false); else setIsHidingTransformUI(false);
      if (mode === 'pivot' && pivotRef.current) {
        const pv = { x: pivotRef.current.x, y: pivotRef.current.y };
        commitStrokes(strokesRef.current.map((s) => (selectedIdsRef.current.has(s.id) ? { ...s, pivot: { ...pv } } : s)));
        dragOriginalStrokesRef.current = null; bumpModelOverlay(); needsRenderRef.current = true; return;
      }
      if (mode === 'scale') {
        const curTheme = stateRef.current.theme; let scaledUpdated = false;
        const refreshed = strokesRef.current.map((s) => {
          if (!selectedIdsRef.current.has(s.id) || s.type !== 'model3d' || s.proceduralKind !== 'xy-plane') return s;
          scaledUpdated = true;
          const rw = Math.max(256, Math.min(768, Math.round(512 * ((s.w || 1) / Math.max(1, s.h || 1)))));
          const next = { ...s, src: renderProceduralToSnapshot('xy-plane', getAdaptiveColor(s.colorId, curTheme), s.orbitState, rw, 512) }; ensureImageLoaded(next); return next;
        });
        if (scaledUpdated) { strokesRef.current = refreshed; if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = refreshed; }
      }
      if (mode !== 'pivot' && dragOriginalStrokesRef.current && strokesRef.current !== dragOriginalStrokesRef.current) {
        pushDocHistory({ kind: 'strokes', pageId: pagesRef.current[activePageIdxRef.current]?.id, prevStrokes: dragOriginalStrokesRef.current, nextStrokes: strokesRef.current });
        markDirty(true); syncFlags();
      }
      dragOriginalStrokesRef.current = null; bumpModelOverlay(); needsRenderRef.current = true; return;
    }
    if (marqueeRectRef.current) { marqueeRectRef.current = null; syncSelectedModelUI(); needsRenderRef.current = true; return; }
    if (lassoRef.current) { lassoRef.current = null; syncSelectedModelUI(); needsRenderRef.current = true; return; }
    if (preEraseSnapshotRef.current !== null) {
      if (erasedThisDragRef.current) { pushDocHistory({ kind: 'strokes', pageId: pagesRef.current[activePageIdxRef.current]?.id, prevStrokes: preEraseSnapshotRef.current, nextStrokes: strokesRef.current }); markDirty(true); syncFlags(); }
      preEraseSnapshotRef.current = null; erasedThisDragRef.current = false; return;
    }
    if (activeLaserRef.current) {
      const doneLaser = activeLaserRef.current; activeLaserRef.current = null; laserLastActivityRef.current = performance.now();
      if ((doneLaser.postFade ?? 1800) > 0) laserStrokesRef.current.push(doneLaser);
      needsRenderRef.current = true; return;
    }
    if (activeStrokeRef.current) {
      const f = activeStrokeRef.current, sm = f.shapeMode; shapeOriginRef.current = null; activeStrokeRef.current = null;
      if (sm) {
        if (PROCEDURAL_3D_TOOLS.includes(sm)) {
          const w = Math.max(120, f.w > 32 ? f.w : (sm === 'xy-plane' ? 260 : 180) / cameraRef.current.zoom);
          const h = Math.max(120, f.h > 32 ? f.h : (sm === 'xy-plane' ? 200 : 180) / cameraRef.current.zoom);
          const x = f.w > 32 ? f.x : f.x - w * 0.5, y = f.h > 32 ? f.y : f.y - h * 0.5, colId = f.colorId === 'ink' ? 'yellow' : f.colorId;
          const defOrbit = sm === 'xy-plane' ? { theta: 0, phi: 0.06, distance: 6.3, panX: 0, panY: 0, wireframe: false, spinning: false }
            : sm === 'cube-simple' ? { theta: -0.56, phi: 1.08, distance: 6.0, panX: 0, panY: 0, wireframe: false, spinning: false }
            : sm === 'cube-xyz' ? { theta: 0.68, phi: 1.02, distance: 6.3, panX: 0, panY: 0, wireframe: false, spinning: false }
            : { theta: 0.65, phi: 1.15, distance: 6.0, panX: 0, panY: 0, wireframe: false, spinning: false };
          const rw = sm === 'xy-plane' ? Math.max(256, Math.min(768, Math.round(512 * (w / Math.max(1, h))))) : 512;
          const item = { id: makeId(), type: 'model3d', format: 'procedural', proceduralKind: sm, name: sm, colorId: colId, orbitState: defOrbit, src: renderProceduralToSnapshot(sm, getAdaptiveColor(colId, stateRef.current.theme), defOrbit, rw, 512), x, y, w, h, rotation: 0 };
          item.bounds = computeBounds(item); ensureImageLoaded(item); commitStrokes([...strokesRef.current, item]);
          selectedIdsRef.current = new Set([item.id]); pivotRef.current = null; syncSelectedModelUI(); setTool('select');
        } else {
          const b = computeBounds(f);
          if (Math.hypot(b.maxX - b.minX, b.maxY - b.minY) > 10) { f.bounds = b; if (sm === 'resistor') delete f.shapeMode; commitStrokes([...strokesRef.current, f]); } else needsRenderRef.current = true;
          if (['rect', 'circle'].includes(sm)) setTool(prevToolBeforeOneShotRef.current || 'draw');
        }
      } else { f.bounds = computeBounds(f); commitStrokes([...strokesRef.current, f]); }
    }
  }, [bumpModelOverlay, clearHoldTimer, commitStrokes, ensureImageLoaded, markDirty, pushDocHistory, syncFlags, syncSelectedModelUI]);

  const handleWheel = useCallback((e) => { ctrlTapCandidateRef.current = false; e.preventDefault(); if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) zoomAtPoint(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY); }, [zoomAtPoint]);
  const handleDrop = useCallback((e) => { e.preventDefault(); processIncomingFiles(e.dataTransfer?.files); }, [processIncomingFiles]);

  useEffect(() => {
    const onPaste = (e) => {
      const ae = document.activeElement;
      if (ae instanceof HTMLInputElement || ae instanceof HTMLTextAreaElement) return;
      for (const it of e.clipboardData?.items || []) {
        if (it.type.startsWith('image/')) { const b = it.getAsFile(); if (b) { e.preventDefault(); importImageFile(b); return; } }
      }
      for (const f of e.clipboardData?.files || []) {
        if (f.type?.startsWith('image/')) { e.preventDefault(); importImageFile(f); return; }
      }
      let src = clipboardRef.current;
      if (!src || !src.length) {
        try { const saved = JSON.parse(localStorage.getItem(CLIPBOARD_STORAGE_KEY) || '[]'); if (Array.isArray(saved) && saved.length) src = saved; } catch {}
      }
      if (!src || !src.length) return;
      e.preventDefault();
      const offset = 24 / cameraRef.current.zoom, gMap = new Map();
      const cloned = src.map((s) => {
        let gid; if (s.groupId) { if (!gMap.has(s.groupId)) gMap.set(s.groupId, `grp_${makeId()}`); gid = gMap.get(s.groupId); }
        const c = translateItem({ ...cloneStrokeItem(s), id: makeId(), groupId: gid, locked: false }, offset, offset);
        ensureImageLoaded(c); return c;
      });
      selectedIdsRef.current = new Set(cloned.map((s) => s.id));
      pivotRef.current = cloned[0]?.pivot ? { ...cloned[0].pivot } : null;
      commitStrokes([...strokesRef.current, ...cloned]);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [commitStrokes, ensureImageLoaded, importImageFile]);

  useEffect(() => {
    const finishActiveLaserToStack = () => {
      if (activeLaserRef.current) {
        const doneL = activeLaserRef.current; activeLaserRef.current = null; laserLastActivityRef.current = performance.now();
        if ((doneL.postFade ?? 1800) > 0) laserStrokesRef.current.push(doneL);
      }
    };
    const restoreFromTempModes = () => {
      ctrlTapCandidateRef.current = false;
      if (ctrlShiftTempLaserRef.current) {
        ctrlShiftTempLaserRef.current = false; ctrlTempEraserRef.current = false; finishActiveLaserToStack();
        setTool(ctrlPrevToolRef.current || 'draw'); needsRenderRef.current = true; return;
      }
      if (!ctrlTempEraserRef.current) return;
      ctrlTempEraserRef.current = false;
      if (preEraseSnapshotRef.current !== null) {
        if (erasedThisDragRef.current) { pushDocHistory({ kind: 'strokes', pageId: pagesRef.current[activePageIdxRef.current]?.id, prevStrokes: preEraseSnapshotRef.current, nextStrokes: strokesRef.current }); markDirty(true); syncFlags(); }
        preEraseSnapshotRef.current = null; erasedThisDragRef.current = false;
      }
      setTool(ctrlPrevToolRef.current || 'draw'); needsRenderRef.current = true;
    };

    const onKeyDown = (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key !== 'Control') ctrlTapCandidateRef.current = false;
      if (showWatermarkCodePromptRef.current) { if (e.key === 'Escape') { e.preventDefault(); setShowWatermarkCodePrompt(false); } return; }
      if (assetBrowserOpenRef.current) { if (e.key === 'Escape') { e.preventDefault(); setAssetBrowserOpen(false); } return; }
      if (showClosePromptRef.current) { if (e.key === 'Escape') { e.preventDefault(); setShowClosePrompt(false); } return; }
      if (pendingImportRef.current) { if (e.key === 'Escape') { e.preventDefault(); setPendingImport(null); } return; }
      if (showExportPromptRef.current) { if (e.key === 'Escape') { e.preventDefault(); setShowExportPrompt(false); } return; }
      if (showStartModalRef.current) { if (e.key === 'Escape') { e.preventDefault(); handleCreateNewBoard(); } return; }
      if (showNewBoardPromptRef.current) { if (e.key === 'Escape') { e.preventDefault(); setShowNewBoardPrompt(false); } return; }

      const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();

      if (editingModelRef.current) {
        if (e.key === 'Alt' && !e.repeat && !e.ctrlKey && !e.metaKey) { e.preventDefault(); clearHamburgerTimers(); setHamburgerOpen(false); clearHoldTimer(); openPieMenuAt(lastPointerPosRef.current.x, lastPointerPosRef.current.y, 'alt'); return; }
        if ((e.key === 'Tab' || e.code === 'Backquote' || e.key === '`') && !mod && !e.altKey) { e.preventDefault(); selectToolCleanly(stateRef.current.tool === 'draw' ? 'laser' : 'draw'); return; }
        if (!mod && !e.shiftKey && !e.altKey) {
          const dm = e.code.match(/^(?:Digit|Numpad)([1-5])$/);
          if (dm) { const idx = Number(dm[1]) - 1; if (idx === 0) handleSelectColor('ink'); else { const slot = WHEEL_SWATCHES[idx - 1]; if (slot) handleSelectColor(getSlotActiveColor(slot.id)); } return; }
          if (key === 'd') selectToolCleanly('draw'); else if (key === 'p') activateShapeTool('polygon', { oneShot: false, toastLabel: 'Polygon Tool' });
          else if (key === 'm') selectToolCleanly('highlighter'); else if (key === 'e') selectToolCleanly('eraser');
          else if (key === 'l') { laserHoverTrailRef.current = []; selectToolCleanly('laser'); }
          else if (key === 't') selectToolCleanly('text'); else if (key === 'v') selectToolCleanly('select');
          else if (key === 'h') selectToolCleanly('hand'); else if (key === 'i') { selectToolCleanly('insert-space'); showToast('Insert Space'); }
          else if (key === 'a') activateShapeTool('arrow', { oneShot: false, toastLabel: 'Arrow Line' });
          else if (key === 'r') activateShapeTool('rect', { oneShot: true, toastLabel: 'Rectangle (1x)' });
          else if (key === 'c') activateShapeTool('circle', { oneShot: true, toastLabel: 'Circle (1x)' });
        }
        return;
      }

      if (e.altKey && key === 'g') { e.preventDefault(); closePieMenuClockwise(); handleUngroupSelected(); return; }
      if (e.key === 'Alt') {
        e.preventDefault();
        if (!e.repeat && !e.ctrlKey && !e.metaKey) {
          if (pieMenuRef.current && !pieMenuRef.current.closing) closePieMenuClockwise();
          else { clearHamburgerTimers(); setHamburgerOpen(false); clearHoldTimer(); openPieMenuAt(lastPointerPosRef.current.x, lastPointerPosRef.current.y, 'alt'); }
        }
        return;
      }
      if (pieMenuRef.current && !pieMenuRef.current.closing) { if (e.key === 'Escape') { e.preventDefault(); closePieMenuClockwise(); } return; }

      if (e.key === 'Shift' && !e.repeat && e.ctrlKey && !e.metaKey && !e.altKey) {
        const curT = stateRef.current.tool, baseT = ctrlTempEraserRef.current ? ctrlPrevToolRef.current : curT;
        if (baseT === 'draw' || baseT === 'pencil') {
          if (!ctrlTempEraserRef.current && !ctrlShiftTempLaserRef.current) ctrlPrevToolRef.current = baseT;
          if (ctrlTempEraserRef.current && preEraseSnapshotRef.current !== null && erasedThisDragRef.current) {
            pushDocHistory({ kind: 'strokes', pageId: pagesRef.current[activePageIdxRef.current]?.id, prevStrokes: preEraseSnapshotRef.current, nextStrokes: strokesRef.current }); markDirty(true); syncFlags();
          }
          preEraseSnapshotRef.current = null; erasedThisDragRef.current = false;
          if (activeStrokeRef.current) { clearHoldTimer(); const f = activeStrokeRef.current; f.bounds = computeBounds(f); activeStrokeRef.current = null; commitStrokes([...strokesRef.current, f]); }
          ctrlTempEraserRef.current = false; ctrlShiftTempLaserRef.current = true; laserHoverTrailRef.current = []; setTool('laser'); needsRenderRef.current = true;
        }
        return;
      }

      if (e.key === 'Control' && !e.repeat) {
        if (SHAPE_TOOL_IDS.includes(stateRef.current.tool) && !e.shiftKey) { ctrlTapCandidateRef.current = true; return; }
        const curT = stateRef.current.tool;
        if (e.shiftKey && (curT === 'draw' || curT === 'pencil')) {
          ctrlPrevToolRef.current = curT;
          if (activeStrokeRef.current) { clearHoldTimer(); const f = activeStrokeRef.current; f.bounds = computeBounds(f); activeStrokeRef.current = null; commitStrokes([...strokesRef.current, f]); }
          ctrlShiftTempLaserRef.current = true; ctrlTempEraserRef.current = false; laserHoverTrailRef.current = []; setTool('laser'); needsRenderRef.current = true; return;
        }
        if ((curT === 'draw' || curT === 'pencil' || curT === 'select') && !ctrlTempEraserRef.current && !ctrlShiftTempLaserRef.current) {
          ctrlPrevToolRef.current = curT; ctrlTempEraserRef.current = true;
          if (activeStrokeRef.current) { clearHoldTimer(); const f = activeStrokeRef.current; f.bounds = computeBounds(f); activeStrokeRef.current = null; commitStrokes([...strokesRef.current, f]); erasedThisDragRef.current = false; preEraseSnapshotRef.current = strokesRef.current; }
          setTool('eraser'); needsRenderRef.current = true;
        }
        return;
      }

      if (mod && e.shiftKey && key !== 'control' && key !== 'shift' && (ctrlShiftTempLaserRef.current || ctrlTempEraserRef.current)) restoreFromTempModes();

      if ((e.key === 'Tab' || e.code === 'Backquote' || e.key === '`') && !mod && !e.altKey) {
        e.preventDefault(); ctrlTempEraserRef.current = false; ctrlShiftTempLaserRef.current = false; finishActiveLaserToStack();
        laserHoverTrailRef.current = []; setTool((p) => (p === 'draw' ? 'laser' : 'draw')); needsRenderRef.current = true; return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          const wpH = screenToWorld(lastPointerPosRef.current.x, lastPointerPosRef.current.y);
          let hoveredModel = null;
          for (let i = strokesRef.current.length - 1; i >= 0; i--) if (strokesRef.current[i].type === 'model3d' && isPointInFullModelBox(wpH.x, wpH.y, strokesRef.current[i])) { hoveredModel = strokesRef.current[i]; break; }
          if (hoveredModel && (isModelLivePlaying(hoveredModel) || hoveredModel.animState?.hasAnimations)) {
            const curTheme = stateRef.current.theme;
            if (isModelLivePlaying(hoveredModel)) {
              const cap = captureBackgroundModelState(hoveredModel, getAdaptiveColor(hoveredModel.colorId, curTheme));
              const nextOrbit = { ...(cap?.orbitState || hoveredModel.orbitState || {}), spinning: false }, nextAnim = hoveredModel.animState ? { ...(cap?.animState || hoveredModel.animState), playing: false } : undefined;
              disposeBackgroundModel(hoveredModel.id);
              const next = strokesRef.current.map((s) => { if (s.id !== hoveredModel.id) return s; const u = { ...s, src: cap?.src || s.src, orbitState: nextOrbit, animState: nextAnim }; ensureImageLoaded(u); return u; });
              strokesRef.current = next; if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = next;
              markDirty(true); syncSelectedModelUI(); needsRenderRef.current = true; showToast('3D Paused');
            } else if (hoveredModel.animState?.hasAnimations) {
              const nextOrbit = { ...(hoveredModel.orbitState || {}), spinning: false }, nextAnim = { ...hoveredModel.animState, playing: true };
              syncBackgroundModelState(hoveredModel.id, nextOrbit, nextAnim);
              const next = strokesRef.current.map((s) => (s.id === hoveredModel.id ? { ...s, orbitState: nextOrbit, animState: nextAnim } : s));
              strokesRef.current = next; if (pagesRef.current[activePageIdxRef.current]) pagesRef.current[activePageIdxRef.current].strokes = next;
              markDirty(true); syncSelectedModelUI(); needsRenderRef.current = true; showToast('Animation Resumed');
            }
            return;
          }
          spacePanLastPosRef.current = { x: lastPointerPosRef.current.x, y: lastPointerPosRef.current.y }; setIsSpacePressed(true);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (polygonDraftRef.current) { polygonDraftRef.current = null; needsRenderRef.current = true; return; }
        setHamburgerOpen(false); setPageOverviewOpen(false); setColorWheelOpen(false); setToolSettingsOpen(null); setAssetBrowserOpen(false); setOutlineMenuOpen(false);
        isolatedGroupIdRef.current = null;
        const { tool: curTool, focusMode: inFocus, fillMode: curFill, dashStyle: curDash } = stateRef.current;
        const hasSel = selectedIdsRef.current.size > 0, hasLaser = laserStrokesRef.current.length > 0 || activeLaserRef.current !== null;
        if (inFocus || hasSel || hasLaser) { setFocusMode(false); selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; laserStrokesRef.current = []; activeLaserRef.current = null; setTool('select'); setFillMode('none'); setDashStyle('solid'); }
        else if (curTool === 'select') {
          if (curFill !== 'none' || curDash !== 'solid') { setFillMode('none'); setDashStyle('solid'); }
          else { setTool('draw'); setDashStyle('solid'); setStrokeSize(4); setToolColors((p) => ({ ...p, draw: 'ink' })); }
        } else { setTool('select'); setFillMode('none'); setDashStyle('solid'); }
        needsRenderRef.current = true; return;
      }

      if (mod && key === 'l') { e.preventDefault(); handleToggleLockSelected(); return; }
      if (mod && key === 'f') { e.preventDefault(); setFocusMode((p) => !p); return; }
      if (mod && key === 'n') { e.preventDefault(); handleRequestNewBoard(); return; }
      if (mod && key === 'e') { e.preventDefault(); setShowExportPrompt(true); return; }
      if (mod && key === 'g') { e.preventDefault(); if (e.shiftKey || e.altKey) handleUngroupSelected(); else handleGroupSelected(); return; }
      if (e.shiftKey && !mod && !e.altKey && key === 'g') { e.preventDefault(); handleUngroupSelected(); return; }
      if (mod && key === 's') { e.preventDefault(); handleSaveBoard(); return; }
      if (mod && key === 'o') { e.preventDefault(); handleOpenBoardClick(); return; }
      if (mod && key === 'z') { e.preventDefault(); if (e.shiftKey) handleRedo(); else handleUndo(); return; }
      if (mod && key === 'y') { e.preventDefault(); handleRedo(); return; }
      if (mod && key === 'a') { e.preventDefault(); ctrlTempEraserRef.current = false; ctrlShiftTempLaserRef.current = false; setTool('select'); selectedIdsRef.current = new Set(strokesRef.current.filter((s) => !s.locked).map((s) => s.id)); pivotRef.current = null; syncSelectedModelUI(); needsRenderRef.current = true; return; }
      if (mod && key === 'c') {
        if (selectedIdsRef.current.size > 0) {
          const copied = strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id)).map((s) => cloneStrokeItem(s));
          clipboardRef.current = copied;
          try { localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(copied)); } catch {}
          try { navigator.clipboard?.writeText?.('__SRKNOTES_CLIPBOARD__').catch(() => {}); } catch {}
          showToast(`Copied ${copied.length} item(s)`);
        }
        return;
      }
      if (mod && key === 'd') { e.preventDefault(); handleDuplicateSelected(); return; }
      if (mod && key === '0') { e.preventDefault(); handleZoomReset(); return; }
      if (mod && !e.shiftKey && e.key === ']') { e.preventDefault(); handleLayerOrder('front'); return; }
      if (mod && !e.shiftKey && e.key === '[') { e.preventDefault(); handleLayerOrder('back'); return; }
      if (e.shiftKey && !mod && (e.key === '!' || e.code === 'Digit1')) { e.preventDefault(); handleZoomFit(); return; }
      if (e.shiftKey && !mod && (e.key === '@' || e.code === 'Digit2')) { e.preventDefault(); handleZoomFitSelected(); return; }
      if (e.shiftKey && !mod && !e.altKey && key === 'n') { e.preventDefault(); handleAddBlankPage(); return; }
      if (e.shiftKey && !mod && !e.altKey && key === 't') { e.preventDefault(); handleCycleTheme(); return; }
      if (e.shiftKey && !mod && !e.altKey && key === 'd') { e.preventDefault(); handleCycleDockPosition(); return; }
      if (e.shiftKey && !mod && !e.altKey && key === 'p') { e.preventDefault(); selectToolCleanly('pencil'); return; }
      if (e.shiftKey && !mod && !e.altKey && key === 'r') { e.preventDefault(); activateShapeTool('resistor', { oneShot: false, toastLabel: 'Resistor Tool' }); return; }

      if (polygonDraftRef.current) {
        if (e.key === 'Enter') { e.preventDefault(); commitPolygonDraft(false); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (polygonDraftRef.current.points.length > 1) polygonDraftRef.current.points.pop(); else polygonDraftRef.current = null; needsRenderRef.current = true; return; }
      }
      if (e.key === 'ArrowUp' && !mod && selectedIdsRef.current.size > 0) { e.preventDefault(); handleLayerOrder('forward'); return; }
      if (e.key === 'ArrowDown' && !mod && selectedIdsRef.current.size > 0) { e.preventDefault(); handleLayerOrder('backward'); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (pageOverviewOpenRef.current && selectedPageIdsRef.current.size > 0) { e.preventDefault(); handleDeletePagesByIds(selectedPageIdsRef.current); return; }
        if (selectedIdsRef.current.size > 0) { e.preventDefault(); handleDeleteSelected(); return; }
      }

      if (!mod && !e.shiftKey && !e.altKey) {
        const dm = e.code.match(/^(?:Digit|Numpad)([1-5])$/);
        if (dm) { const i = Number(dm[1]) - 1; if (i === 0) { handleSelectColor('ink'); return; } const slot = WHEEL_SWATCHES[i - 1]; if (slot) { handleSelectColor(getSlotActiveColor(slot.id)); return; } }
        finishActiveLaserToStack();
        if (key === 'v') setTool('select');
        else if (key === 'a') activateShapeTool('arrow', { oneShot: false, toastLabel: 'Arrow Line' });
        else if (key === 'r') activateShapeTool('rect', { oneShot: true, toastLabel: 'Rectangle (1x)' });
        else if (key === 'c') activateShapeTool('circle', { oneShot: true, toastLabel: 'Circle (1x)' });
        else if (key === 'h') setTool('hand');
        else if (key === 'p') activateShapeTool('polygon', { oneShot: false, toastLabel: 'Polygon Tool (Click vertices)' });

        else if (key === 's') { const nextSize = stateRef.current.strokeSize <= 4 ? 8 : 4; handleSelectSize(nextSize); showToast(`Size: ${nextSize === 4 ? 'S (4px)' : 'M (8px)'}`); }

else if (key === 'i') { setTool('insert-space'); showToast('Insert Space'); }
        else if (key === 'f' || key === 'b') handleCycleFill();
        else if (key === 'd') { if (stateRef.current.tool !== 'draw') setTool('draw'); else { const n = DASH_STYLES[(DASH_STYLES.findIndex((d) => d.id === stateRef.current.dashStyle) + 1) % DASH_STYLES.length]; handleCycleDash(); showToast(`Stroke: ${n.label}`); } }
        else if (key === 'm') setTool('highlighter');
        else if (key === 'e') setTool('eraser');
        else if (key === 'l') { laserHoverTrailRef.current = []; setTool((p) => (p === 'laser' ? 'draw' : 'laser')); }
        else if (key === 't') setTool('text');
        else if (key === 'g') setGridMode((p) => GRID_ORDER[(GRID_ORDER.indexOf(p) + 1) % GRID_ORDER.length]);
        else if (key === 'x') { e.preventDefault(); setAssetBrowserOpen((p) => !p); }
        else if (key === '=' || key === '+') { e.preventDefault(); handleZoomIn(); }
        else if (key === '-') { e.preventDefault(); handleZoomOut(); }
        else if (key === '[' || e.key === 'PageUp' || e.key === 'ArrowLeft') { e.preventDefault(); handlePrevPage(); }
        else if (key === ']' || e.key === 'PageDown' || e.key === 'ArrowRight') { e.preventDefault(); handleNextPage(); }
        else if (key === 'o') { e.preventDefault(); syncActivePageFromRefs(); syncPagesUI(); setPageOverviewOpen((p) => !p); }
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') { spacePanLastPosRef.current = null; setIsSpacePressed(false); bumpModelOverlay(); }
      if (e.key === 'Alt') { e.preventDefault(); return; }
      if (e.key === 'Shift' && ctrlShiftTempLaserRef.current) {
        ctrlShiftTempLaserRef.current = false; finishActiveLaserToStack();
        if (e.ctrlKey) { ctrlTempEraserRef.current = true; erasedThisDragRef.current = false; preEraseSnapshotRef.current = strokesRef.current; setTool('eraser'); }
        else setTool(ctrlPrevToolRef.current || 'draw');
        needsRenderRef.current = true; return;
      }
      if (e.key === 'Control') {
        if (ctrlTapCandidateRef.current && SHAPE_TOOL_IDS.includes(stateRef.current.tool)) {
          ctrlTapCandidateRef.current = false;
          const cycleIds = ['ink', getSlotActiveColor('yellow'), getSlotActiveColor('green'), getSlotActiveColor('pink'), getSlotActiveColor('custom')];
          const nextId = cycleIds[(cycleIds.indexOf(stateRef.current.toolColors.shape) + 1) % cycleIds.length];
          setToolColors((prev) => ({ ...prev, shape: nextId })); showToast(`Shape Color: ${nextId === 'ink' ? 'White / Black' : nextId.toUpperCase()}`); needsRenderRef.current = true; return;
        }
        restoreFromTempModes();
      }
    };
    const onBlur = () => { spacePanLastPosRef.current = null; setIsSpacePressed(false); clearPieTimers(); setPieMenu(null); restoreFromTempModes(); };
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); };
  }, [activateShapeTool, bumpModelOverlay, clearHamburgerTimers, clearHoldTimer, clearPieTimers, closePieMenuClockwise, commitPolygonDraft, commitStrokes, ensureImageLoaded, getSlotActiveColor, handleAddBlankPage, handleCreateNewBoard, handleCycleDash, handleCycleDockPosition, handleCycleFill, handleCycleTheme, handleDeletePagesByIds, handleDeleteSelected, handleDuplicateSelected, handleGroupSelected, handleLayerOrder, handleNextPage, handleOpenBoardClick, handlePrevPage, handleRedo, handleRequestNewBoard, handleSaveBoard, handleSelectColor, handleSelectSize, handleToggleLockSelected, handleUndo, handleUngroupSelected, handleZoomFit, handleZoomFitSelected, handleZoomIn, handleZoomOut, handleZoomReset, markDirty, openPieMenuAt, pushDocHistory, screenToWorld, selectToolCleanly, showToast, syncActivePageFromRefs, syncFlags, syncPagesUI, syncSelectedModelUI]);

  const getCursorClass = () => isHidingTransformUI ? 'cursor-none' : isSpacePressed ? 'cursor-grabbing' : tool === 'hand' ? 'cursor-grab active:cursor-grabbing' : tool === 'select' ? 'cursor-default' : tool === 'insert-space' ? 'cursor-ns-resize' : tool === 'eraser' ? 'cursor-cell' : tool === 'text' ? 'cursor-text' : 'cursor-crosshair';

  const isDark = isDarkTheme(theme), isVerticalDock = dockPosition === 'left' || dockPosition === 'right';
  const dockDividerClass = isVerticalDock ? 'col-span-2 h-px w-8 my-0.5 mx-auto shrink-0 opacity-25' : 'w-px h-4 mx-1 mt-1 shrink-0 opacity-25';
  const currentThemeObj = CANVAS_THEMES[theme] || CANVAS_THEMES['dark-1'];
  const activeDrawHex = getAdaptiveColor(toolColors.draw, theme), activePencilHex = getAdaptiveColor(toolColors.pencil, theme), activeHighlighterHex = getAdaptiveColor(toolColors.highlighter, theme), activeLaserHex = getAdaptiveColor(toolColors.laser, theme);
  const activeShapeHex = getAdaptiveColor(toolColors.shape || getContrastingShapeColor(toolColors.draw, toolColors.shape), theme);
  const dashIcon = dashStyle === 'draw' ? Icons.dashDraw : dashStyle === 'dashed' ? Icons.dashDashed : dashStyle === 'dotted' ? Icons.dashDotted : Icons.dashSolid;
  const fillIcon = fillMode === 'semi' ? Icons.fillSemi : fillMode === 'solid' ? Icons.fillSolid : fillMode === 'pattern' ? Icons.fillPattern : Icons.fillNone;

  const uiDropShadow = isDark ? 'drop-shadow(0 2px 3px rgba(0,0,0,0.98)) drop-shadow(0 6px 14px rgba(0,0,0,0.92)) drop-shadow(0 0 8px rgba(0,0,0,0.85))' : 'drop-shadow(0 2px 3px rgba(15,23,42,0.45)) drop-shadow(0 6px 14px rgba(15,23,42,0.32)) drop-shadow(0 0 5px rgba(255,255,255,0.9))';
  const laserCursorUrl = `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'><circle cx='14' cy='14' r='9' fill='none' stroke='${activeLaserHex}' stroke-width='1.8' stroke-dasharray='3 2'/><circle cx='14' cy='14' r='3.5' fill='${activeLaserHex}'/><circle cx='14' cy='14' r='1.3' fill='#ffffff'/></svg>`)}") 14 14, crosshair`;
  const hideCursorForGhost = !isHidingTransformUI && !isSpacePressed && ghostStylusEnabled && (tool === 'draw' || tool === 'pencil' || tool === 'laser');
  const canvasStyle = hideCursorForGhost ? { cursor: 'none' } : (!isHidingTransformUI && !isSpacePressed && tool === 'laser' ? { cursor: laserCursorUrl } : undefined);

  const getPieItemColor = (id) => id === 'draw' ? activeDrawHex : id === 'pencil' ? activePencilHex : id === 'laser' ? activeLaserHex : id === 'calculator' ? (isDark ? '#34D399' : '#059669') : SHAPE_TOOL_IDS.includes(id) ? activeShapeHex : id === 'select' ? (isDark ? '#38BDF8' : '#0284C7') : (isDark ? '#FFFFFF' : '#0F172A');
  const visualOrderIndices = getOrderedVisualPageIndices(), visualOrderIds = visualOrderIndices.map((i) => pagesState[i]?.id).filter(Boolean), currentVisualPos = visualOrderIndices.indexOf(activePageIdx);
  const isFirstVisualPage = currentVisualPos <= 0, isLastVisualPageEmpty = currentVisualPos >= visualOrderIndices.length - 1 && (pagesState[activePageIdx]?.strokes?.length || 0) === 0;
  const activeWheelColorHex = swatchColors[wheelSlotId] || getThemeSwatchDefaults(theme).custom, activeWheelDefaultHex = getThemeSwatchDefaults(theme)[wheelSlotId] || getThemeSwatchDefaults(theme).custom, androidMode = isAndroidDevice();

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden select-none" style={{ backgroundColor: currentThemeObj.bg }} onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
      <style>{`
        .srk-no-scrollbar::-webkit-scrollbar { display: none; }
        @keyframes srkPiePopOut { 0% { opacity: 0; transform: translate(-50%,-50%) translate(0px,0px) scale(0.25); } 100% { opacity: 1; transform: translate(-50%,-50%) translate(var(--pie-tx),var(--pie-ty)) scale(1); } }
        @keyframes srkPieFadeOut { 0% { opacity: 1; transform: translate(-50%,-50%) translate(var(--pie-tx),var(--pie-ty)) scale(1); } 100% { opacity: 0; transform: translate(-50%,-50%) translate(0px,0px) scale(0.25); } }
        @keyframes srkPieHubIn { 0% { opacity: 0; transform: translate(-50%,-50%) scale(0.5); } 100% { opacity: 1; transform: translate(-50%,-50%) scale(1); } }
        @keyframes srkPieHubOut { 0% { opacity: 1; transform: translate(-50%,-50%) scale(1); } 100% { opacity: 0; transform: translate(-50%,-50%) scale(0.5); } }
      `}</style>

      <canvas
        ref={canvasRef}
        onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }} onAuxClick={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp}
        onPointerLeave={() => { ghostStylusPosRef.current.visible = false; if (insertSpaceHoverYRef.current !== null) { insertSpaceHoverYRef.current = null; needsRenderRef.current = true; } }}
        onWheel={handleWheel} onContextMenu={(e) => e.preventDefault()}
        className={`block w-full h-full touch-none ${getCursorClass()}`}
        style={canvasStyle}
      />

      {showClock && clockText && (
        <div className={`fixed top-3 z-20 pointer-events-none select-none font-bold text-xs sm:text-sm tracking-wide tabular-nums ${dockPosition === 'right' ? 'right-16' : 'right-4'} ${isDark ? 'text-white/85' : 'text-slate-900/85'}`} style={{ filter: uiDropShadow }}>
          {clockText}
        </div>
      )}

      {editingText && (
        <textarea
          ref={textAreaRef} autoFocus value={editingText.text}
          onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}
          onChange={(e) => setEditingText((prev) => (prev ? { ...prev, text: e.target.value } : null))}
          onBlur={() => { if (performance.now() - (editingText.openedAt || 0) < 180) { textAreaRef.current?.focus(); return; } commitEditingText(editingText); }}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) { e.preventDefault(); commitEditingText(editingText); } }}
          placeholder="Type text..." rows={Math.max(1, editingText.text.split('\n').length)}
          className="fixed z-40 bg-transparent outline-none resize-none overflow-hidden p-0.5 border border-dashed rounded select-text"
          style={{ left: `${editingText.x * cameraRef.current.zoom + cameraRef.current.x}px`, top: `${editingText.y * cameraRef.current.zoom + cameraRef.current.y}px`, fontSize: `${editingText.fontSize * cameraRef.current.zoom}px`, lineHeight: 1.28, fontWeight: 500, fontFamily: TEXT_FONT_FAMILY, color: getAdaptiveColor(editingText.colorId, theme), borderColor: currentThemeObj.selectionStroke, width: `${Math.max(140, (measureTextBox(editingText.text || 'Type text...', editingText.fontSize).w + 24) * cameraRef.current.zoom)}px` }}
        />
      )}

      {!editingModel && !isHidingTransformUI && !isMovingSelection && selectedIdsRef.current.size > 0 && (
        <SelectionFloatingPill
          selItems={strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id))}
          cam={cameraRef.current} isDark={isDark} theme={theme} swatchColors={swatchColors}
          outlineMenuOpen={outlineMenuOpen} setOutlineMenuOpen={setOutlineMenuOpen}
          onToggleLock={() => handleToggleLockSelected()} onGroup={handleGroupSelected} onUngroup={handleUngroupSelected}
          onLayerOrder={handleLayerOrder} onApplyStyle={applyStyleToSelected} onDuplicate={handleDuplicateSelected} onDelete={handleDeleteSelected}
        />
      )}

      {!editingModel && !isHidingTransformUI && !isMovingSelection && selectedModelId && (() => {
        const m = strokesRef.current.find((s) => s.id === selectedModelId && s.type === 'model3d');
        if (!m || m.locked) return null;
        const hasAnim = Boolean(m.animState?.hasAnimations), isAnimPlaying = Boolean(hasAnim && m.animState?.playing), isSpinning = Boolean(m.orbitState?.spinning);
        const cam = cameraRef.current, vw = typeof window !== 'undefined' ? window.innerWidth : 1280, vh = typeof window !== 'undefined' ? window.innerHeight : 800;
        const sx = m.x * cam.zoom + cam.x, sy = m.y * cam.zoom + cam.y, sw = m.w * cam.zoom;
        const btnLeft = Math.max(10, Math.min(vw - 124, sx + sw + 14)), btnTop = Math.max(56, Math.min(vh - (hasAnim ? 136 : 96), sy));
        const btnCls = `px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap shadow-lg ${isDark ? 'bg-[#1c1c1e]/92 border-white/15 text-white hover:bg-white/15' : 'bg-white/95 border-slate-900/15 text-slate-800 hover:bg-slate-100'}`;
        return (
          <div onPointerDown={(e) => e.stopPropagation()} style={{ left: `${btnLeft}px`, top: `${btnTop}px` }} className="fixed z-[25] flex flex-col gap-1.5">
            {hasAnim && <button type="button" onClick={() => { if (isAnimPlaying) stopModelBackgroundField(m.id, 'anim'); else openModelEditor(m, { playOverride: true }); }} className={`${btnCls} border-emerald-400/70 text-emerald-400`}>{isAnimPlaying ? '⏸ Stop Anim' : '▶ Play Anim'}</button>}
            <button type="button" onClick={() => openModelEditor(m)} className={btnCls}>⟳ Orbit 3D</button>
            <button type="button" onClick={() => { if (isSpinning) stopModelBackgroundField(m.id, 'spin'); else openModelEditor(m, { spinOverride: true }); }} className={`${btnCls} border-amber-400/70 text-amber-400`}>{isSpinning ? '⏹ Stop Spin' : '▶ Spin 360°'}</button>
          </div>
        );
      })()}

      {editingModel && (
        <Model3DViewer
          item={editingModel}
          screenRect={{ x: editingModel.x * cameraRef.current.zoom + cameraRef.current.x, y: editingModel.y * cameraRef.current.zoom + cameraRef.current.y, w: editingModel.w * cameraRef.current.zoom, h: editingModel.h * cameraRef.current.zoom }}
          colorHex={getAdaptiveColor(editingModel.colorId, theme)} isDark={isDark} autoSpin={modelAutoSpin} initialAutoPlayAnim={modelAutoPlayAnim}
          commitRef={modelViewerCommitRef} onToggleSpin={() => setModelAutoSpin((p) => !p)}
          onCommit={(id, newSnapshot, newOrbit, newAnimState) => {
            const updated = strokesRef.current.map((s) => { if (s.id !== id) return s; const next = { ...s, src: newSnapshot, orbitState: newOrbit, animState: newAnimState ?? s.animState, colorId: editingModel.colorId || s.colorId }; ensureImageLoaded(next); return next; });
            const staysLive = Boolean(newOrbit?.spinning) || Boolean(newAnimState?.hasAnimations && newAnimState?.playing);
            commitStrokes(updated); setEditingModel(null); setModelAutoSpin(false); setModelAutoPlayAnim(false);
            if (staysLive) { selectedIdsRef.current.clear(); setSelectedModelId(null); pivotRef.current = null; } else { selectedIdsRef.current = new Set([id]); setSelectedModelId(id); }
            needsRenderRef.current = true;
          }}
        />
      )}

      <input ref={fileInputRef} type="file" accept={androidMode ? '*/*' : '.srknotes,.json'} onChange={handleFallbackOpenFile} className="hidden" />
      <input ref={mediaInputRef} type="file" accept={androidMode ? '*/*' : 'image/*,.pdf,application/pdf,.obj,.glb'} multiple onChange={handleUnifiedMediaChange} className="hidden" />

      {!focusMode && (
        <MacDock uiDropShadow={uiDropShadow} position={dockPosition} reserveTopRightClock={showClock && Boolean(clockText) && dockPosition === 'top'} magnifyEnabled={dockMagnifyEnabled}>
          <MacDockItem id="tool-select" onClick={() => selectToolCleanly('select')} active={tool === 'select'} label="Select (Shift=Lasso)" shortcut="V" isDark={isDark} iconColor={isDark ? '#38BDF8' : '#0284C7'}>{Icons.select}</MacDockItem>
          <MacDockItem id="tool-hand" onClick={() => selectToolCleanly('hand')} active={tool === 'hand'} label="Hand Pan" shortcut="H" isDark={isDark} iconColor={isDark ? '#A78BFA' : '#7C3AED'}>{Icons.hand}</MacDockItem>
          <MacDockItem id="tool-draw" buttonRef={(el) => { toolBtnRefs.current.draw = el; }} onClick={() => { clearToolHoverTimer(); setToolSettingsOpen(null); selectToolCleanly('draw'); }} onDoubleClick={(e) => { clearToolHoverTimer(); openToolSettingsAtPoint('draw', e.clientX, e.clientY); }} onHoverEnter={(e) => handleToolHoverEnter('draw', e)} onHoverLeave={clearToolHoverTimer} suppressTooltip={toolSettingsOpen === 'draw'} active={tool === 'draw'} label="Pen (2x / 1s = Settings)" shortcut="D" isDark={isDark} iconColor={activeDrawHex}>{Icons.draw}</MacDockItem>
          <MacDockItem id="tool-pencil" buttonRef={(el) => { toolBtnRefs.current.pencil = el; }} onClick={() => { clearToolHoverTimer(); setToolSettingsOpen(null); selectToolCleanly('pencil'); }} onDoubleClick={(e) => { clearToolHoverTimer(); openToolSettingsAtPoint('pencil', e.clientX, e.clientY); }} onHoverEnter={(e) => handleToolHoverEnter('pencil', e)} onHoverLeave={clearToolHoverTimer} suppressTooltip={toolSettingsOpen === 'pencil'} active={tool === 'pencil'} label="Pencil (2x / 1s = Settings)" shortcut="Shift+P" isDark={isDark} iconColor={activePencilHex}>{Icons.pencil}</MacDockItem>
          <MacDockItem id="tool-highlighter" onClick={() => selectToolCleanly('highlighter')} active={tool === 'highlighter'} label="Highlighter" shortcut="M" isDark={isDark} iconColor={activeHighlighterHex}>{Icons.highlighter}</MacDockItem>
          <MacDockItem id="tool-eraser" onClick={() => selectToolCleanly('eraser')} active={tool === 'eraser'} label="Swipe Eraser" shortcut="E" isDark={isDark} iconColor={isDark ? '#F472B6' : '#DB2777'}>{Icons.eraser}</MacDockItem>
          <MacDockItem id="tool-laser" buttonRef={(el) => { toolBtnRefs.current.laser = el; }} onClick={() => { clearToolHoverTimer(); setToolSettingsOpen(null); selectToolCleanly('laser'); }} onDoubleClick={(e) => { clearToolHoverTimer(); openToolSettingsAtPoint('laser', e.clientX, e.clientY); }} onHoverEnter={(e) => handleToolHoverEnter('laser', e)} onHoverLeave={clearToolHoverTimer} suppressTooltip={toolSettingsOpen === 'laser'} active={tool === 'laser'} label="Laser (2x / 1s = Settings)" shortcut="L" isDark={isDark} iconColor={activeLaserHex}>{Icons.laser}</MacDockItem>
          <MacDockItem id="tool-text" onClick={() => selectToolCleanly('text')} active={tool === 'text'} label="Text" shortcut="T" isDark={isDark} iconColor={isDark ? '#34D399' : '#059669'}>{Icons.text}</MacDockItem>
          <MacDockItem id="tool-polygon" onClick={() => activateShapeTool('polygon', { oneShot: false, toastLabel: 'Polygon Tool (Click vertices)' })} active={tool === 'polygon'} label="Polygon" shortcut="P" isDark={isDark} iconColor={activeShapeHex}>{Icons.polygon}</MacDockItem>
          <span className={dockDividerClass} style={{ backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }} />

          {(() => {
            const sw = ADAPTIVE_PALETTE[0], hex = isDark ? sw.dark : sw.light, act = colorId === sw.id;
            return (
              <MacDockItem key={sw.id} id={`color-${sw.id}`} onClick={() => { clearWheelHoverTimer(); setColorWheelOpen(false); handleSelectColor(sw.id); }} active={act} label={sw.name} shortcut={sw.key} isDark={isDark} iconColor={hex} accentDotColor={hex} baseWidth={22} baseHeight={22}>
                <span className="w-[74%] h-[74%] rounded-full block" style={{ backgroundColor: hex, boxShadow: act ? `0 0 0 1.5px ${isDark ? '#161616' : '#FFFFFF'}, 0 0 8px ${hex}` : 'none' }} />
              </MacDockItem>
            );
          })()}

          {WHEEL_SWATCHES.map((sw) => {
            const hex = swatchColors[sw.id], defForTheme = getThemeSwatchDefaults(theme)[sw.id];
            const isLegacyMatch = sw.id !== 'custom' && colorId === sw.id && hex.toLowerCase() === defForTheme.toLowerCase();
            const isCustomLegacyMatch = sw.id === 'custom' && colorId === 'red';
            const act = colorId === hex || isLegacyMatch || isCustomLegacyMatch, isWheelOpenHere = colorWheelOpen && wheelSlotId === sw.id;
            return (
              <MacDockItem
                key={sw.id} id={`color-${sw.id}`} buttonRef={(el) => { swatchBtnRefs.current[sw.id] = el; }}
                onClick={() => handleWheelSwatchClick(sw.id)} onDoubleClick={(e) => handleWheelSwatchDoubleClick(sw.id, e)}
                onHoverEnter={(e) => handleWheelSwatchEnter(sw.id, e)} onHoverLeave={clearWheelHoverTimer}
                active={act} suppressTooltip={isWheelOpenHere} label={`${sw.name} (2x / 1s = Wheel)`} shortcut={sw.key}
                isDark={isDark} iconColor={hex} accentDotColor={hex} baseWidth={22} baseHeight={22}
              >
                <span className="w-[82%] h-[82%] rounded-full flex items-center justify-center p-[2.2px]" style={{ background: 'conic-gradient(#ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff2d55, #ff3b30)', boxShadow: act ? `0 0 0 1.5px ${isDark ? '#161616' : '#FFFFFF'}, 0 0 8px ${hex}` : 'none' }}>
                  <span className="w-full h-full rounded-full block" style={{ backgroundColor: hex, boxShadow: `inset 0 0 0 1px ${isDark ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.7)'}` }} />
                </span>
              </MacDockItem>
            );
          })}

          <span className={dockDividerClass} style={{ backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }} />
          {PEN_SIZES.map((ps) => <MacDockItem key={ps.id} id={`size-${ps.id}`} onClick={() => handleSelectSize(ps.value)} active={strokeSize === ps.value} label={`Size: ${ps.label}`} shortcut="S" isDark={isDark} iconColor={isDark ? '#E2E8F0' : '#1E293B'} baseWidth={22} baseHeight={22}><span className="text-[11px] font-bold tracking-tight leading-none">{ps.text}</span></MacDockItem>)}
          <MacDockItem id="style-dash" onClick={handleCycleDash} active={dashStyle !== 'solid'} label={`Stroke: ${DASH_STYLES.find((d) => d.id === dashStyle)?.label || dashStyle}`} shortcut="D" isDark={isDark} iconColor={isDark ? '#60A5FA' : '#2563EB'}>{dashIcon}</MacDockItem>
          <MacDockItem id="style-fill" onClick={handleCycleFill} active={fillMode !== 'none'} label={`Fill: ${FILL_MODES.find((f) => f.id === fillMode)?.label || fillMode}`} shortcut="F" isDark={isDark} iconColor={isDark ? '#C084FC' : '#9333EA'}>{fillIcon}</MacDockItem>
          <span className={dockDividerClass} style={{ backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }} />
          <MacDockItem id="zoom-out" onClick={handleZoomOut} label="Zoom Out" shortcut="-" isDark={isDark} iconColor={isDark ? '#2DD4BF' : '#0D9488'}>{Icons.zoomOut}</MacDockItem>
          <MacDockItem id="zoom-reset" onClick={handleZoomReset} label="Reset Zoom (100%)" shortcut="Ctrl+0" isDark={isDark} iconColor={isDark ? '#E2E8F0' : '#1E293B'} baseWidth={34} baseHeight={24}><span className="text-[10px] font-semibold tabular-nums leading-none">{zoomPercent}%</span></MacDockItem>
          <MacDockItem id="zoom-in" onClick={handleZoomIn} label="Zoom In" shortcut="+" isDark={isDark} iconColor={isDark ? '#2DD4BF' : '#0D9488'}>{Icons.zoomIn}</MacDockItem>
          <MacDockItem id="zoom-fit" onClick={handleZoomFit} label="Zoom to Fit" shortcut="Shift+1" isDark={isDark} iconColor={isDark ? '#2DD4BF' : '#0D9488'}>{Icons.zoomFit}</MacDockItem>
          <MacDockItem id="zoom-fit-selected" onClick={handleZoomFitSelected} label="Fit to Selected" shortcut="Shift+2" isDark={isDark} iconColor={isDark ? '#38BDF8' : '#0284C7'}>{Icons.zoomFitSelected}</MacDockItem>
          <MacDockItem id="tool-insert-space" onClick={() => selectToolCleanly('insert-space')} active={tool === 'insert-space'} label="Insert Space" shortcut="I" isDark={isDark} iconColor={isDark ? '#F59E0B' : '#D97706'}>{Icons.insertSpace}</MacDockItem>
          <span className={dockDividerClass} style={{ backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }} />
          <MacDockItem id="page-prev" onClick={handlePrevPage} disabled={isFirstVisualPage} label="Previous Page" shortcut="← / [" isDark={isDark} iconColor={isDark ? '#E2E8F0' : '#1E293B'} baseWidth={20} baseHeight={24}>{Icons.pagePrev}</MacDockItem>
          <MacDockItem id="page-overview" onClick={() => { syncActivePageFromRefs(); syncPagesUI(); setPageOverviewOpen((p) => !p); }} active={pageOverviewOpen} label={`Pages (${Math.max(1, currentVisualPos + 1)}/${pagesState.length})`} shortcut="O" isDark={isDark} iconColor={isDark ? '#38BDF8' : '#0284C7'} baseWidth={42} baseHeight={24}>
            <span className="flex items-center gap-0.5 text-[10px] font-semibold tabular-nums leading-none"><span className="w-3.5 h-3.5">{Icons.pages}</span><span>{Math.max(1, currentVisualPos + 1)}/{pagesState.length}</span></span>
          </MacDockItem>
          <MacDockItem id="page-next" onClick={handleNextPage} disabled={isLastVisualPageEmpty} label="Next Page" shortcut="→ / ]" isDark={isDark} iconColor={isDark ? '#E2E8F0' : '#1E293B'} baseWidth={20} baseHeight={24}>{Icons.pageNext}</MacDockItem>
          <MacDockItem id="page-add" onClick={handleAddBlankPage} label="Add Blank Page (After Current)" shortcut="Shift+N" isDark={isDark} iconColor={isDark ? '#4ADE80' : '#16A34A'} baseWidth={24} baseHeight={24}>{Icons.pageAdd}</MacDockItem>
          <span className={dockDividerClass} style={{ backgroundColor: isDark ? '#FFFFFF' : '#0F172A' }} />
          <MacDockItem id="tool-assets" onClick={() => setAssetBrowserOpen((p) => !p)} active={assetBrowserOpen} label="Asset Browser" shortcut="X" isDark={isDark} iconColor={isDark ? '#FBBF24' : '#D97706'}>{Icons.assets}</MacDockItem>
          <MacDockItem id="menu-hamburger" buttonRef={hamburgerBtnRef} onClick={handleHamburgerToggleClick} onDoubleClick={handleHamburgerDoubleClick} onHoverEnter={handleHamburgerButtonEnter} onHoverLeave={scheduleHamburgerClose} suppressTooltip={hamburgerOpen} active={hamburgerOpen} label="Menu (2x = Open)" isDark={isDark} iconColor={isDark ? '#E2E8F0' : '#1E293B'}>
            <span className="relative w-full h-full flex items-center justify-center">
              {Icons.hamburger}
              {showDirtyDot && isDirtyUI && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-red-500 ring-1 ring-black/30 pointer-events-none" />}
            </span>
          </MacDockItem>
        </MacDock>
      )}

      {!focusMode && (
        <ColorWheelPopover
          open={colorWheelOpen} anchorRect={colorWheelAnchor} dockPosition={dockPosition}
          colorHex={activeWheelColorHex} defaultHex={activeWheelDefaultHex} isDark={isDark}
          onChange={handleCustomColorWheelChange} onReset={() => handleResetColorSlot(wheelSlotId)}
          onClose={() => { wheelHistoryPushedRef.current = false; setColorWheelOpen(false); }}
        />
      )}

      {!focusMode && (
        <ToolSettingsPopover
          openTool={toolSettingsOpen} anchorRect={toolSettingsAnchor} dockPosition={dockPosition} isDark={isDark}
          strokeSize={strokeSize} onChangeStrokeSize={handleSelectSize}
          ghostStylusEnabled={ghostStylusEnabled} onToggleGhostStylus={() => setGhostStylusEnabled((p) => !p)}
          penTrailEnabled={penTrailEnabled} onTogglePenTrail={() => setPenTrailEnabled((p) => !p)}
          penTrailThickness={penTrailThickness} onChangePenTrailThickness={setPenTrailThickness}
          penTrailLength={penTrailLength} onChangePenTrailLength={setPenTrailLength}
          laserType={laserType} onChangeLaserType={setLaserType}
          laserConfigs={laserConfigs} onChangeLaserConfig={(tKey, patch) => setLaserConfigs((prev) => ({ ...prev, [tKey]: { ...(prev[tKey] || DEFAULT_LASER_CONFIGS[tKey]), ...patch } }))}
          onResetDefaults={handleResetToolDefaults} onClose={() => setToolSettingsOpen(null)}
        />
      )}

      {!focusMode && pageOverviewOpen && (
        <PageOverviewPanel
          isDark={isDark} dockPosition={dockPosition} pagesState={pagesState} activePageIdx={activePageIdx} sections={sections}
          selectedPageIds={selectedPageIds} selectedPageIdsRef={selectedPageIdsRef} lastClickedPageIdRef={lastClickedPageIdRef}
          visualOrderIds={visualOrderIds} panelDrag={panelDrag} setPanelDrag={setPanelDrag} suppressPageClickRef={suppressPageClickRef}
          sectionRenameStartRef={sectionRenameStartRef} theme={theme} imageCache={imageCacheRef.current}
          onClose={() => setPageOverviewOpen(false)} onSetSelectedPageIds={setSelectedPageIds}
          onDeletePagesByIds={handleDeletePagesByIds} onCreateSection={handleCreateSection} onAddBlankPage={handleAddBlankPage}
          onToggleSection={handleToggleSection} onRenameSectionLive={handleRenameSectionLive} onCommitSectionRename={handleCommitSectionRename}
          onDeleteSection={handleDeleteSection} onMovePageToSection={handleMovePageToSection} onSwitchToPage={switchToPage}
          onDuplicatePage={handleDuplicatePage} onDeletePage={handleDeletePage}
        />
      )}

      {panelDrag?.active && (
        <div className={`fixed z-50 pointer-events-none px-2.5 py-1 rounded-lg text-[11px] font-semibold border shadow-xl ${isDark ? 'bg-[#1c1c1e]/95 border-sky-400/70 text-white' : 'bg-white/95 border-sky-600/70 text-slate-900'}`} style={{ left: `${panelDrag.curX + 12}px`, top: `${panelDrag.curY + 12}px` }}>
          {panelDrag.kind === 'section' ? `Section: ${panelDrag.label}` : panelDrag.label}
        </div>
      )}

      {!focusMode && (
        <HamburgerMenu
          open={hamburgerOpen} anchor={hamburgerAnchor} dockPosition={dockPosition} isDark={isDark}
          canUndo={canUndo} canRedo={canRedo} gridMode={gridMode} currentThemeObj={currentThemeObj}
          dockMagnifyEnabled={dockMagnifyEnabled} showDirtyDot={showDirtyDot} showClock={showClock} watermarkDisabled={watermarkDisabled}
          onPanelEnter={handleHamburgerPanelEnter} onPanelLeave={scheduleHamburgerClose} onClose={() => setHamburgerOpen(false)}
          onUndo={handleUndo} onRedo={handleRedo} onClearCanvas={handleClearCanvas}
          onCycleGrid={() => setGridMode((p) => GRID_ORDER[(GRID_ORDER.indexOf(p) + 1) % GRID_ORDER.length])}
          onCycleTheme={handleCycleTheme} onCycleDockPosition={handleCycleDockPosition}
          onToggleDockMagnify={() => setDockMagnifyEnabled((p) => !p)} onFocusMode={() => setFocusMode(true)}
          onSpawnCalculator={handleSpawnCalculator} onImportMedia={handleTriggerImportMedia}
          onRequestNewBoard={handleRequestNewBoard} onOpenBoard={handleOpenBoardClick} onSaveBoard={handleSaveBoard}
          onExportPng={handleExportPng} onExportPdf={handleExportPdf}
          onToggleDirtyDot={() => setShowDirtyDot((p) => !p)} onToggleClock={() => setShowClock((p) => !p)}
          onEnableWatermark={() => { setWatermarkDisabled(false); try { localStorage.setItem(WATERMARK_DISABLED_KEY, 'false'); } catch {} showToast('Watermark Enabled'); }}
          onOpenWatermarkPrompt={() => { setWatermarkCodeInput(''); setShowWatermarkCodePrompt(true); }}
        />
      )}

      <RadialPieMenu
        pieMenu={pieMenu} pieRadius={pieRadius} pieItemSize={pieItemSize} pieStepDeg={pieStepDeg}
        isDark={isDark} activeTool={tool} getPieItemColor={getPieItemColor} onSelect={selectToolFromPie}
      />

      {toast && <div className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full text-xs font-medium tracking-wide pointer-events-none ${isDark ? 'bg-neutral-900/90 text-white' : 'bg-white/95 text-slate-900'}`} style={{ boxShadow: isDark ? '0 4px 16px rgba(0,0,0,0.45)' : '0 4px 16px rgba(15,23,42,0.14)' }}>{toast}</div>}

      <WatermarkCodeModal
        open={showWatermarkCodePrompt} isDark={isDark} codeInput={watermarkCodeInput} setCodeInput={setWatermarkCodeInput}
        onClose={() => setShowWatermarkCodePrompt(false)}
        onDisableSuccess={() => { setWatermarkDisabled(true); setShowWatermarkCodePrompt(false); showToast('Watermark Disabled'); }}
        onShowToast={showToast}
      />

      <PendingImportModal pendingImport={pendingImport} isDark={isDark} onChoose={executePendingImport} onCancel={() => setPendingImport(null)} />
      <CloseUnsavedModal open={showClosePrompt} isDark={isDark} onCancel={() => setShowClosePrompt(false)} onDiscard={performTauriWindowClose} onSaveAndExit={async () => { if (await handleSaveBoard()) await performTauriWindowClose(); }} />
      <ExportModal open={showExportPrompt} isDark={isDark} pageCount={pagesState.length} onClose={() => setShowExportPrompt(false)} onExportPng={handleExportPng} onExportPdf={handleExportPdf} />
      <NewBoardModal open={showNewBoardPrompt} isDark={isDark} onCancel={() => setShowNewBoardPrompt(false)} onDontSave={handleResetToStartScreen} onSave={async () => { if (await handleSaveBoard()) handleResetToStartScreen(); }} />

      <MiniCalculatorModal
        calculators={calculators} activeCalcId={activeCalcId} isDark={isDark}
        onFocusCalculator={(id) => setActiveCalcId(id)} onAddCalculator={handleSpawnCalculator}
        onUpdateCalculatorRect={(id, r) => setCalculators((prev) => prev.map((c) => (c.id === id ? { ...c, ...r } : c)))}
        onSendResultToCanvas={handleSendCalcResultToCanvas}
        onCloseCalculator={(id) => setCalculators((prev) => prev.filter((c) => c.id !== id))}
      />

      <AssetBrowserModal open={assetBrowserOpen} isDark={isDark} onClose={() => setAssetBrowserOpen(false)} onImportFiles={(files) => processIncomingFiles(files)} />

      <StartModal
        open={showStartModal} isDark={isDark} search={startSearch} setSearch={setStartSearch} recentFiles={recentFiles}
        onNewBoard={handleCreateNewBoard} onOpenBoard={handleOpenBoardClick}
        onOpenRecent={handleOpenRecentBoard} onRemoveRecent={removeRecentFile}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <WhiteboardCanvas />
    </AppErrorBoundary>
  );
}
