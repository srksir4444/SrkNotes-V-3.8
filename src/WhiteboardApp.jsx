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
