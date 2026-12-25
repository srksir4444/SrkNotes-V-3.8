export const PREFS_STORAGE_KEY = 'srknotes_v3_prefs';
export const RECENT_FILES_KEY = 'srknotes_v3_recent_files';
export const CLIPBOARD_STORAGE_KEY = 'srknotes_v3_clipboard';
export const WATERMARK_DISABLED_KEY = 'srknotes_v3_watermark_disabled';
export const WATERMARK_LOWER_CODES = ['s4sciencebysrksir', 's4sciencebysrk', 's4sciencesrksir'];
export const HANDLE_DB_NAME = 'srknotes_v3_handles_db';
export const HANDLE_STORE_NAME = 'file_handles';
export const DOCK_POSITIONS = ['top', 'bottom', 'right', 'left'];
export const THEME_ORDER = ['dark-1', 'dark-2', 'light-1', 'light-2'];
export const GRID_ORDER = ['dots', 'lines', 'horizontal', 'notebook', 'none'];
export const BASE_VIEW_SCALE = 0.65;
export const DEFAULT_ZOOM = BASE_VIEW_SCALE;
export const DEFAULT_SECTION_ID = 'sec_default_physics';
export const createDefaultSection = () => ({ id: DEFAULT_SECTION_ID, name: 'Shahrukh Sir - Physics', collapsed: false });
export const SHAPE_TOOL_IDS = ['arrow', 'rect', 'circle', 'xy-plane', 'resistor', 'polygon', 'cube-xyz', 'cube-simple', 'cylinder'];
export const PROCEDURAL_3D_TOOLS = ['cube-xyz', 'cube-simple', 'cylinder', 'xy-plane'];

export const DEFAULT_LASER_CONFIGS = {
  neon: { thickness: 7, trailLength: 1200, postFade: 1800 },
  pen: { thickness: 5, trailLength: 1200, postFade: 1800 },
};

export const DARK_SWATCH_DEFAULTS = {
  yellow: '#ffc034',
  green: '#55ff74',
  pink: '#ff7338',
  custom: '#ff3e6f',
};
export const LIGHT_SWATCH_DEFAULTS = {
  yellow: '#4f65ff',
  green: '#47a14f',
  pink: '#ff7338',
  custom: '#ff3e6f',
};

export const CANVAS_THEMES = {
  'dark-1': { label: 'Dark 1', mode: 'dark', bg: '#161616', gridDot: 'rgba(255,255,255,0.20)', gridLine: 'rgba(255,255,255,0.06)', gridMajorLine: 'rgba(255,255,255,0.13)', eraserTrail: 'rgba(255,92,147,0.6)', selectionStroke: '#38BDF8', selectionFill: 'rgba(56,189,248,0.12)' },
  'dark-2': { label: 'Dark 2', mode: 'dark', bg: '#181e2a', gridDot: 'rgba(255,255,255,0.22)', gridLine: 'rgba(255,255,255,0.07)', gridMajorLine: 'rgba(255,255,255,0.14)', eraserTrail: 'rgba(255,92,147,0.6)', selectionStroke: '#38BDF8', selectionFill: 'rgba(56,189,248,0.12)' },
  'light-1': { label: 'Light 1', mode: 'light', bg: '#F1E8D0', gridDot: 'rgba(51,65,85,0.52)', gridLine: 'rgba(71,85,105,0.14)', gridMajorLine: 'rgba(71,85,105,0.26)', eraserTrail: 'rgba(219,39,119,0.55)', selectionStroke: '#0284C7', selectionFill: 'rgba(2,132,199,0.10)' },
  'light-2': { label: 'Light 2', mode: 'light', bg: '#F5F5F5', gridDot: 'rgba(51,65,85,0.48)', gridLine: 'rgba(71,85,105,0.13)', gridMajorLine: 'rgba(71,85,105,0.24)', eraserTrail: 'rgba(219,39,119,0.55)', selectionStroke: '#0284C7', selectionFill: 'rgba(2,132,199,0.10)' },
};

export const ADAPTIVE_PALETTE = [
  { id: 'ink', name: 'White / Black', dark: '#f2f2f2', light: '#101011', key: '1' },
  { id: 'yellow', name: 'Color 2', dark: DARK_SWATCH_DEFAULTS.yellow, light: LIGHT_SWATCH_DEFAULTS.yellow, key: '2' },
  { id: 'green', name: 'Color 3', dark: DARK_SWATCH_DEFAULTS.green, light: LIGHT_SWATCH_DEFAULTS.green, key: '3' },
  { id: 'pink', name: 'Color 4', dark: DARK_SWATCH_DEFAULTS.pink, light: LIGHT_SWATCH_DEFAULTS.pink, key: '4' },
];
export const WHEEL_SWATCHES = [
  { id: 'yellow', name: 'Color 2', key: '2' },
  { id: 'green', name: 'Color 3', key: '3' },
  { id: 'pink', name: 'Color 4', key: '4' },
  { id: 'custom', name: 'Color 5', key: '5' },
];
export const PEN_SIZES = [
  { id: 's', label: 'S (4px)', value: 4, text: 'S' },
  { id: 'm', label: 'M (6px)', value: 6, text: 'M' },
];
export const DASH_STYLES = [
  { id: 'draw', label: 'Draw (Natural)' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'solid', label: 'Solid' },
];
export const FILL_MODES = [
  { id: 'none', label: 'None' },
  { id: 'semi', label: 'Semi' },
  { id: 'solid', label: 'Solid' },
  { id: 'pattern', label: 'Hatch' },
];
export const RADIAL_PIE_ITEMS = [
  { id: 'draw', label: 'Pen', iconKey: 'draw' },
  { id: 'pencil', label: 'Pencil', iconKey: 'pencil' },
  { id: 'laser', label: 'Laser', iconKey: 'laser' },
  { id: 'arrow', label: 'Arrow', iconKey: 'arrow' },
  { id: 'resistor', label: 'Resistor', iconKey: 'resistor' },
  { id: 'polygon', label: 'Polygon', iconKey: 'polygon' },
  { id: 'cube-simple', label: '3D Cube', iconKey: 'cubeSimple' },
  { id: 'cylinder', label: '3D Cylinder', iconKey: 'cylinder' },
  { id: 'cube-xyz', label: '3D XYZ Cube', iconKey: 'cubeXyz' },
  { id: 'xy-plane', label: 'XY Grid Plane', iconKey: 'xyPlane' },
  { id: 'calculator', label: 'Calculator', iconKey: 'calculator' },
  { id: 'select', label: 'Select', iconKey: 'select' },
];

export const TEXT_FONT_FAMILY = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export const isHexColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v);
export const isDarkTheme = (tid) => (CANVAS_THEMES[tid]?.mode || 'dark') === 'dark';
export const getThemeSwatchDefaults = (tid) => (isDarkTheme(tid) ? DARK_SWATCH_DEFAULTS : LIGHT_SWATCH_DEFAULTS);
export const isModelLivePlaying = (it) =>
  it?.type === 'model3d' &&
  (Boolean(it.orbitState?.spinning) ||
    Boolean(it.animState?.hasAnimations && it.animState?.playing));
export const isErasableItem = (s) => Boolean(s) && s.type !== 'model3d' && s.type !== 'image' && !s.locked;

export const getTauriApi = () => (typeof window !== 'undefined' && window.__TAURI__ ? window.__TAURI__ : null);
export const isAndroidDevice = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '');
export const getFileNameFromPath = (p) => (!p ? 'Untitled' : String(p).split(/[\\/]/).pop() || 'Untitled');
export const getFolderHintFromPath = (p) => { if (!p) return ''; const pts = String(p).split(/[\\/]/); return pts.length <= 1 ? '' : pts.slice(0, -1).join('\\'); };
export function dataUrlToUint8Array(u) { const s = atob(u.split(',')[1]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function getDefaultBoardFileName() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}_${MONTHS_SHORT[d.getMonth()]}_${String(d.getFullYear()).slice(-2)}.srknotes`;
}
export function getDefaultExportBaseName() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `SrkSir_${dd}${mm}${yy}`;
}
export function normalizeLaunchPath(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let fp = raw.trim().replace(/^["']|["']$/g, '');
  if (fp.startsWith('file:///')) {
    fp = decodeURIComponent(fp.slice(8));
    if (!/^[a-zA-Z]:/.test(fp) && !fp.startsWith('/')) fp = '/' + fp;
  } else if (fp.startsWith('file://')) {
    fp = decodeURIComponent(fp.slice(7));
  }
  return fp;
}

export async function triggerBrowserDownloadOrShare(blob, fileName, mimeType) {
  if (isAndroidDevice() && typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
    try {
      const file = new File([blob], fileName, { type: mimeType || 'application/octet-stream' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: fileName });
        return true;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

function openHandleDb() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('No IDB'));
    const r = indexedDB.open(HANDLE_DB_NAME, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(HANDLE_STORE_NAME)) r.result.createObjectStore(HANDLE_STORE_NAME); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export async function idbPutHandle(id, h) { try { const db = await openHandleDb(); await new Promise((res, rej) => { const tx = db.transaction(HANDLE_STORE_NAME, 'readwrite'); tx.objectStore(HANDLE_STORE_NAME).put(h, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch {} }
export async function idbGetHandle(id) { try { const db = await openHandleDb(); return await new Promise((res, rej) => { const tx = db.transaction(HANDLE_STORE_NAME, 'readonly'); const r = tx.objectStore(HANDLE_STORE_NAME).get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); }); } catch { return null; } }
export async function idbDeleteHandle(id) { try { const db = await openHandleDb(); await new Promise((res, rej) => { const tx = db.transaction(HANDLE_STORE_NAME, 'readwrite'); tx.objectStore(HANDLE_STORE_NAME).delete(id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch {} }

export const getAdaptiveColor = (cid, tid) => {
  if (isHexColor(cid)) return cid;
  if (cid === 'red' || cid === 'custom') return getThemeSwatchDefaults(tid).custom;
  const e = ADAPTIVE_PALETTE.find((c) => c.id === cid) || ADAPTIVE_PALETTE[0];
  return isDarkTheme(tid) ? e.dark : e.light;
};
export const getContrastingShapeColor = (pen, pref) => (pref && pref !== pen ? pref : pen === 'ink' ? 'yellow' : pen === 'yellow' ? 'ink' : 'yellow');

function hexToHslTuple(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16) || 0;
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) * 0.5, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslTupleToHex(h, s, l) {
  const hh = ((h % 360) + 360) % 360, c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((hh / 60) % 2) - 1)), m = l - c * 0.5;
  let r = 0, g = 0, b = 0;
  if (hh < 60) { r = c; g = x; } else if (hh < 120) { r = x; g = c; } else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; } else if (hh < 300) { r = x; b = c; } else { r = c; b = x; }
  const toH = (v) => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}
export function getNextSnapContrastColor(penColorId, themeId, cycleIdx) {
  const dark = isDarkTheme(themeId);
  const penHex = getAdaptiveColor(penColorId, themeId);
  const [h, s] = hexToHslTuple(penHex);
  const step = ((cycleIdx % 3) + 3) % 3;
  if (s < 0.12) {
    const neutralTriad = dark ? ['#38BDF8', '#FFC034', '#FF6B9D'] : ['#0284C7', '#D97706', '#DB2777'];
    return neutralTriad[step];
  }
  const offsets = [180, 120, 240];
  return hslTupleToHex((h + offsets[step]) % 360, Math.max(0.8, s), dark ? 0.63 : 0.42);
}
export function getRandomContrastingColor(themeId, prevHex = null) {
  const dark = isDarkTheme(themeId);
  const prevHue = prevHex ? hexToHslTuple(prevHex)[0] : -999;
  let hue = Math.random() * 360;
  for (let i = 0; i < 6; i++) {
    const cand = Math.random() * 360;
    const diff = Math.min(Math.abs(cand - prevHue), 360 - Math.abs(cand - prevHue));
    if (diff > 52) { hue = cand; break; }
  }
  const sat = 0.80 + Math.random() * 0.16;
  const light = dark ? 0.58 + Math.random() * 0.14 : 0.34 + Math.random() * 0.12;
  return hslTupleToHex(hue, sat, light);
}

export const makeId = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
export function cloneStrokeItem(s) {
  if (s.type === 'model3d' || s.type === 'image') {
    return {
      ...s,
      pivot: s.pivot ? { ...s.pivot } : undefined,
      orbitState: s.orbitState ? { ...s.orbitState } : undefined,
      animState: s.animState ? { ...s.animState } : undefined,
      bounds: s.bounds ? { ...s.bounds } : undefined,
    };
  }
  return JSON.parse(JSON.stringify(s));
}
export const createBlankPage = (title = 'Page 1', sectionId = DEFAULT_SECTION_ID) => ({ id: makeId(), title, strokes: [], camera: { x: 0, y: 0, zoom: DEFAULT_ZOOM }, sectionId });

export function loadRecentFilesList() { try { const p = JSON.parse(localStorage.getItem(RECENT_FILES_KEY) || '[]'); return Array.isArray(p) ? p.filter((i) => i && i.id && (i.filePath || i.hasHandle)).slice(0, 100) : []; } catch { return []; } }
export function saveRecentFilesList(list) { const t = list.filter((i) => i && i.id && (i.filePath || i.hasHandle)).slice(0, 100); try { localStorage.setItem(RECENT_FILES_KEY, JSON.stringify(t)); } catch {} return t; }

export function buildMultiPagePdfBytes(pageImages) {
  const enc = new TextEncoder(), chunks = [], offsets = [0]; let byteLen = 0;
  const pushStr = (s) => { const b = enc.encode(s); chunks.push(b); byteLen += b.length; };
  const pushBytes = (b) => { chunks.push(b); byteLen += b.length; };
  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
  offsets.push(byteLen); pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets.push(byteLen); pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageImages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${pageImages.length} >>\nendobj\n`);
  pageImages.forEach(({ jpegUrl, width, height }, i) => {
    const imgBytes = dataUrlToUint8Array(jpegUrl), pW = Math.max(300, Math.round(width * 0.75)), pH = Math.max(200, Math.round(height * 0.75));
    const po = 3 + i * 3, io = 4 + i * 3, co = 5 + i * 3;
    offsets.push(byteLen); pushStr(`${po} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pW} ${pH}] /Resources << /XObject << /Im0 ${io} 0 R >> >> /Contents ${co} 0 R >>\nendobj\n`);
    offsets.push(byteLen); pushStr(`${io} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
    pushBytes(imgBytes); pushStr('\nendstream\nendobj\n');
    const cs = `q\n${pW} 0 0 ${pH} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets.push(byteLen); pushStr(`${co} 0 obj\n<< /Length ${cs.length} >>\nstream\n${cs}endstream\nendobj\n`);
  });
  const xref = byteLen; pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const total = new Uint8Array(byteLen); let pos = 0; for (const c of chunks) { total.set(c, pos); pos += c.length; } return total;
}
