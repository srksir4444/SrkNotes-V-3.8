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
  wL; ty = sy + Math.sin(a) * rawL; }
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
      for (const ev of evs) { const p = screenToWorld(ev.clientX, ev.clientY), last = pts[pts.length - 1]; if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1.1 / cameraRef.current.zoom) pts.push({ x: p.x, y: p.y, p: ev.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.56 }); }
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
          const w = Math.max(120, f.w > 32 ? f.w : (sm === 'xy-plane' ? 260 : 180) / cameraRef.current.zoom), h = Math.max(120, f.h > 32 ? f.h : (sm === 'xy-plane' ? 200 : 180) / cameraRef.current.zoom);
          const x = f.w > 32 ? f.x : f.x - w * 0.5, y = f.h > 32 ? f.y : f.y - h * 0.5, colId = f.colorId === 'ink' ? 'yellow' : f.colorId;
          const defOrbit = sm === 'xy-plane' ? { theta: 0, phi: 0.06, distance: 6.3, panX: 0, panY: 0, wireframe: false, spinning: false } : sm === 'cube-simple' ? { theta: -0.56, phi: 1.08, distance: 6.0, panX: 0, panY: 0, wireframe: false, spinning: false } : sm === 'cube-xyz' ? { theta: 0.68, phi: 1.02, distance: 6.3, panX: 0, panY: 0, wireframe: false, spinning: false } : { theta: 0.65, phi: 1.15, distance: 6.0, panX: 0, panY: 0, wireframe: false, spinning: false };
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
        if (it.type.startsWith('image/')) {
          const b = it.getAsFile();
          if (b) { e.preventDefault(); importImageFile(b); return; }
        }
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
        const curT = stateRef.current.tool;
        const baseT = ctrlTempEraserRef.current ? ctrlPrevToolRef.current : curT;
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

      if (mod && e.shiftKey && key !== 'control' && key !== 'shift' && (ctrlShiftTempLaserRef.current || ctrlTempEraserRef.current)) {
        restoreFromTempModes();
      }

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
        else if (key === 's') { const nextSize = stateRef.current.strokeSize <= 4 ? 6 : 4; handleSelectSize(nextSize); showToast(`Size: ${nextSize === 4 ? 'S (4px)' : 'M (6px)'}`); }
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
            const hex = swatchColors[sw.id];
            const defForTheme = getThemeSwatchDefaults(theme)[sw.id];
            const isLegacyMatch = sw.id !== 'custom' && colorId === sw.id && hex.toLowerCase() === defForTheme.toLowerCase();
            const isCustomLegacyMatch = sw.id === 'custom' && colorId === 'red';
            const act = colorId === hex || isLegacyMatch || isCustomLegacyMatch;
            const isWheelOpenHere = colorWheelOpen && wheelSlotId === sw.id;
            return (
              <MacDockItem
                key={sw.id} id={`color-${sw.id}`}
                buttonRef={(el) => { swatchBtnRefs.current[sw.id] = el; }}
                onClick={() => handleWheelSwatchClick(sw.id)}
                onDoubleClick={(e) => handleWheelSwatchDoubleClick(sw.id, e)}
                onHoverEnter={(e) => handleWheelSwatchEnter(sw.id, e)}
                onHoverLeave={clearWheelHoverTimer}
                active={act} suppressTooltip={isWheelOpenHere}
                label={`${sw.name} (2x / 1s = Wheel)`} shortcut={sw.key}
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
