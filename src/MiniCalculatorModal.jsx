import React, { useEffect, useRef, useState } from 'react';

function factorial(n) {
  if (n < 0 || !Number.isFinite(n) || Math.floor(n) !== n || n > 170) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function tokenizeMath(expr) {
  const tokens = [];
  let i = 0;
  const s = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/√/g, 'sqrt');
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < s.length && /[0-9.eE]/.test(s[i])) {
        if ((s[i] === 'e' || s[i] === 'E') && i + 1 < s.length && (s[i + 1] === '+' || s[i + 1] === '-')) {
          num += s[i] + s[i + 1];
          i += 2;
          continue;
        }
        if ((s[i] === 'e' || s[i] === 'E') && !/[0-9+-]/.test(s[i + 1] || '')) break;
        num += s[i++];
      }
      tokens.push({ type: 'num', val: parseFloat(num) });
      continue;
    }
    if (/[a-zA-Zπ]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z0-9_π]/.test(s[i])) id += s[i++];
      tokens.push({ type: 'id', val: id });
      continue;
    }
    if ('+-*/^%()!'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i++;
      continue;
    }
    throw new Error('Bad token');
  }
  return tokens;
}

function evaluateFx82(expr, isDeg, ansVal) {
  const raw = tokenizeMath(expr);
  if (!raw.length) return 0;
  const tokens = [];
  const isValEnd = (t) => t && (t.type === 'num' || (t.type === 'op' && (t.val === ')' || t.val === '!' || t.val === '%')) || (t.type === 'id' && ['π', 'pi', 'e', 'Ans'].includes(t.val)));
  const isValStart = (t) => t && (t.type === 'num' || (t.type === 'op' && t.val === '(') || t.type === 'id');
  for (const t of raw) {
    if (tokens.length && isValEnd(tokens[tokens.length - 1]) && isValStart(t)) {
      tokens.push({ type: 'op', val: '*' });
    }
    tokens.push(t);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];
  const toRad = (v) => (isDeg ? (v * Math.PI) / 180 : v);
  const fromRad = (v) => (isDeg ? (v * 180) / Math.PI : v);

  const parseExpr = () => {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek().val === '+' || peek().val === '-')) {
      const op = consume().val;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };
  const parseTerm = () => {
    let left = parseUnary();
    while (peek()?.type === 'op' && (peek().val === '*' || peek().val === '/')) {
      const op = consume().val;
      const right = parseUnary();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  };
  const parseUnary = () => {
    if (peek()?.type === 'op' && (peek().val === '+' || peek().val === '-')) {
      const op = consume().val;
      const v = parseUnary();
      return op === '-' ? -v : v;
    }
    return parsePower();
  };
  const parsePower = () => {
    let base = parsePostfix();
    if (peek()?.type === 'op' && peek().val === '^') {
      consume();
      const exp = parseUnary();
      base = Math.pow(base, exp);
    }
    return base;
  };
  const parsePostfix = () => {
    let val = parsePrimary();
    while (peek()?.type === 'op' && (peek().val === '!' || peek().val === '%')) {
      const op = consume().val;
      val = op === '!' ? factorial(val) : val / 100;
    }
    return val;
  };
  const parsePrimary = () => {
    const t = peek();
    if (!t) throw new Error('Unexpected end');
    if (t.type === 'num') { consume(); return t.val; }
    if (t.type === 'op' && t.val === '(') {
      consume();
      const v = parseExpr();
      if (peek()?.type === 'op' && peek().val === ')') consume();
      return v;
    }
    if (t.type === 'id') {
      consume();
      const id = t.val;
      if (id === 'π' || id === 'pi') return Math.PI;
      if (id === 'e') return Math.E;
      if (id === 'Ans') return ansVal;
      const arg = peek()?.type === 'op' && peek().val === '(' ? parsePrimary() : parseUnary();
      if (id === 'sin') return Math.sin(toRad(arg));
      if (id === 'cos') return Math.cos(toRad(arg));
      if (id === 'tan') return Math.tan(toRad(arg));
      if (id === 'asin') return fromRad(Math.asin(arg));
      if (id === 'acos') return fromRad(Math.acos(arg));
      if (id === 'atan') return fromRad(Math.atan(arg));
      if (id === 'log') return Math.log10(arg);
      if (id === 'ln') return Math.log(arg);
      if (id === 'sqrt') return Math.sqrt(arg);
      if (id === 'exp') return Math.exp(arg);
      if (id === 'abs') return Math.abs(arg);
      throw new Error('Unknown fn');
    }
    throw new Error('Invalid syntax');
  };

  const result = parseExpr();
  if (pos < tokens.length || !Number.isFinite(result)) throw new Error('Math Error');
  return Math.abs(result) < 1e-13 ? 0 : Number(result.toPrecision(12));
}

function clampRectToViewport(r) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const w = Math.max(204, Math.min(vw - 16, r.w || 312));
  const h = Math.max(295, Math.min(vh - 16, r.h || 460));
  const x = Math.max(8, Math.min(vw - w - 8, r.x ?? vw - w - 20));
  const y = Math.max(8, Math.min(vh - h - 8, r.y ?? vh - h - 20));
  return { x, y, w, h };
}

function SingleCalculatorWindow({
  calc,
  isActive,
  isDark,
  onFocus,
  onAddNew,
  onUpdateRect,
  onSendResultToCanvas,
  onClose,
}) {
  const containerRef = useRef(null);
  const displayScrollRef = useRef(null);
  const lcdDragRef = useRef(null);
  const suppressHistoryClickRef = useRef(0);
  const [expr, setExpr] = useState('');
  const [resultText, setResultText] = useState('0');
  const [ans, setAns] = useState(0);
  const [isDeg, setIsDeg] = useState(true);
  const [shiftFn, setShiftFn] = useState(false);
  const [history, setHistory] = useState([]);
  const [rect, setRect] = useState(() => clampRectToViewport(calc));
  const dragRef = useRef(null);

  const exprRef = useRef(expr);
  const ansRef = useRef(ans);
  const degRef = useRef(isDeg);
  useEffect(() => { exprRef.current = expr; ansRef.current = ans; degRef.current = isDeg; }, [expr, ans, isDeg]);

  useEffect(() => {
    const clamped = clampRectToViewport(calc);
    setRect(clamped);
    const onResize = () => setRect((prev) => clampRectToViewport(prev));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [calc.id]);

  useEffect(() => {
    if (isActive) containerRef.current?.focus({ preventScroll: true });
  }, [isActive]);

  useEffect(() => {
    const el = displayScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [history.length, expr, resultText]);

  const handleEqual = () => {
    const cur = exprRef.current.trim();
    if (!cur) return;
    try {
      const val = evaluateFx82(cur, degRef.current, ansRef.current);
      const valStr = String(val);
      setAns(val);
      setResultText(valStr);
      setHistory((prev) => [...prev, { expr: cur, res: valStr, id: Date.now() + Math.random() }].slice(-200));
      setExpr(valStr);
    } catch {
      setResultText('Syntax / Math Error');
    }
  };

  const handleClear = () => {
    if (!expr && resultText === '0') {
      setHistory([]);
    } else {
      setExpr('');
      setResultText('0');
    }
  };

  const handleSendToCanvas = () => {
    let val = NaN;
    const cur = exprRef.current.trim();
    if (cur) {
      try {
        val = evaluateFx82(cur, degRef.current, ansRef.current);
      } catch {
        val = NaN;
      }
    }
    if (!Number.isFinite(val)) {
      const parsedRes = parseFloat(resultText);
      if (Number.isFinite(parsedRes)) val = parsedRes;
      else if (history.length > 0) val = parseFloat(history[history.length - 1].res);
      else val = ansRef.current;
    }
    if (!Number.isFinite(val)) return;
    const rounded = Math.round((val + Number.EPSILON) * 100) / 100;
    const cleanVal = Object.is(rounded, -0) ? 0 : rounded;
    onSendResultToCanvas?.(String(cleanVal));
  };

  const appendToken = (t) => setExpr((prev) => prev + t);

  const handleKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose?.(); return; }
    if (/^[0-9.()+\-*/^%]$/.test(e.key)) {
      e.preventDefault(); e.stopPropagation();
      const mapped = e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key;
      setExpr((p) => p + mapped);
      return;
    }
    if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); e.stopPropagation(); handleEqual(); return; }
    if (e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); setExpr((p) => p.slice(0, -1)); return; }
    if (e.key === 'Delete' || e.key.toLowerCase() === 'c') { e.preventDefault(); e.stopPropagation(); handleClear(); }
  };

  useEffect(() => {
    const onMove = (e) => {
      const ld = lcdDragRef.current, el = displayScrollRef.current;
      if (ld && el) {
        const dy = e.clientY - ld.startY;
        if (!ld.moved && Math.abs(dy) > 4) ld.moved = true;
        if (ld.moved) el.scrollTop = ld.startScroll - dy;
      }
      const d = dragRef.current;
      if (!d) return;
      if (d.mode === 'move') {
        setRect(clampRectToViewport({ ...rect, x: d.origX + (e.clientX - d.startX), y: d.origY + (e.clientY - d.startY) }));
      } else if (d.mode === 'resize') {
        setRect(clampRectToViewport({
          ...rect,
          w: Math.max(204, Math.min(620, d.origW + (e.clientX - d.startX))),
          h: Math.max(295, Math.min(780, d.origH + (e.clientY - d.startY))),
        }));
      }
    };
    const onUp = () => {
      if (lcdDragRef.current?.moved) suppressHistoryClickRef.current = performance.now() + 180;
      lcdDragRef.current = null;
      if (dragRef.current) {
        dragRef.current = null;
        onUpdateRect?.(rect);
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [rect, onUpdateRect]);

  const isCompact = rect.w < 260 || rect.h < 380;
  const sciBtn = `rounded-md font-semibold cursor-pointer transition-colors min-h-0 flex items-center justify-center leading-none ${isCompact ? 'text-[9px] py-1' : 'text-[10px] py-1.5'} ${isDark ? 'bg-white/10 hover:bg-white/20 text-sky-300' : 'bg-slate-900/8 hover:bg-slate-900/15 text-sky-700'}`;
  const numBtn = `rounded-md font-semibold cursor-pointer transition-colors min-h-0 flex items-center justify-center leading-none ${isCompact ? 'text-[11px] py-1' : 'text-xs py-1.5'} ${isDark ? 'bg-white/12 hover:bg-white/22 text-white' : 'bg-white/85 hover:bg-white text-slate-900 border border-slate-900/10'}`;
  const opBtn = `rounded-md font-bold cursor-pointer transition-colors min-h-0 flex items-center justify-center leading-none ${isCompact ? 'text-[11px] py-1' : 'text-xs py-1.5'} ${isDark ? 'bg-amber-500/20 hover:bg-amber-500/35 text-amber-300' : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700'}`;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onWheel={(e) => e.stopPropagation()}
      onPointerDown={(e) => { e.stopPropagation(); onFocus?.(); containerRef.current?.focus({ preventScroll: true }); }}
      style={{
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.w}px`,
        height: `${rect.h}px`,
        zIndex: isActive ? 45 : 42,
        boxShadow: isDark
          ? 'inset 0 1px 0 rgba(255,255,255,0.18), 0 22px 58px rgba(0,0,0,0.72)'
          : 'inset 0 1px 0 rgba(255,255,255,0.88), 0 22px 58px rgba(15,23,42,0.2)',
      }}
      className={`fixed rounded-2xl border backdrop-blur-2xl backdrop-saturate-150 flex flex-col p-2 select-none outline-none overflow-hidden ${
        isDark ? 'bg-[#1c1c1e]/82 border-white/20 text-white' : 'bg-white/82 border-white/85 text-slate-900'
      }`}
    >
      <div
        onPointerDown={(e) => {
          if (e.target.closest('button')) return;
          dragRef.current = { mode: 'move', startX: e.clientX, startY: e.clientY, origX: rect.x, origY: rect.y };
        }}
        className="flex items-center justify-between gap-1 pb-1 cursor-grab active:cursor-grabbing touch-none shrink-0"
      >
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-[10px] font-bold tracking-wide opacity-90 truncate">{rect.w < 245 ? 'FX-82ms' : 'SrkSir-FX-82ms'}</span>
          <button type="button" onClick={() => setIsDeg((p) => !p)} className={`px-1 py-0.5 rounded text-[9px] font-bold cursor-pointer shrink-0 ${isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-500/15 text-sky-700'}`}>
            {isDeg ? 'DEG' : 'RAD'}
          </button>
          <button type="button" onClick={() => setShiftFn((p) => !p)} className={`px-1 py-0.5 rounded text-[9px] font-bold cursor-pointer shrink-0 ${shiftFn ? 'bg-amber-500 text-black' : isDark ? 'bg-white/10 text-white/70' : 'bg-slate-200 text-slate-700'}`}>
            INV
          </button>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button type="button" onClick={handleSendToCanvas} title="Send rounded result (2 dec) in green box to canvas" className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${isDark ? 'bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-300' : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700'}`}>
            ↗ Note
          </button>
          <button type="button" onClick={onAddNew} title="Open Another Calculator" className={`px-1.5 py-0.5 rounded text-[11px] font-bold cursor-pointer ${isDark ? 'hover:bg-white/15 text-emerald-300' : 'hover:bg-slate-200 text-emerald-700'}`}>
            +
          </button>
          <button type="button" onClick={onClose} className={`px-1 py-0.5 rounded text-[11px] cursor-pointer ${isDark ? 'hover:bg-white/15 text-white/75' : 'hover:bg-slate-200 text-slate-600'}`}>✕</button>
        </div>
      </div>

      {/* Scrollable LCD Display (outer handles scroll without justify-end lock; inner aligns bottom) */}
      <div
        ref={displayScrollRef}
        onWheel={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          const el = displayScrollRef.current;
          if (el) lcdDragRef.current = { startY: e.clientY, startScroll: el.scrollTop, moved: false };
        }}
        className={`rounded-xl px-2 py-1.5 mb-1.5 border overflow-y-auto min-h-0 touch-pan-y ${
          isDark ? 'bg-black/45 border-white/12' : 'bg-white/85 border-slate-900/10'
        }`}
        style={{ flex: '1.15 1 68px', minHeight: '68px', scrollbarWidth: 'thin' }}
      >
        <div className="min-h-full flex flex-col justify-end">
          {history.length > 0 && (
            <div className="flex flex-col gap-0.5 pb-1 mb-1 border-b border-current/10">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (performance.now() < suppressHistoryClickRef.current) return;
                    setExpr(item.res);
                    setResultText(item.res);
                  }}
                  title="Click to reuse result (scroll wheel or drag to browse history)"
                  className="w-full text-right text-[10px] opacity-65 hover:opacity-100 truncate tabular-nums cursor-pointer leading-tight"
                >
                  {item.expr} = <span className="font-semibold">{item.res}</span>
                </button>
              ))}
            </div>
          )}
          <div className="w-full text-right text-[10px] opacity-70 truncate tabular-nums shrink-0">{expr || '0'}</div>
          <div className={`w-full text-right font-bold truncate tabular-nums shrink-0 ${isCompact ? 'text-sm' : 'text-base'}`}>{resultText}</div>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1 mb-1 shrink-0" style={{ flex: '0.85 1 auto' }}>
        <button type="button" onClick={() => appendToken(shiftFn ? 'asin(' : 'sin(')} className={sciBtn}>{shiftFn ? 'sin⁻¹' : 'sin'}</button>
        <button type="button" onClick={() => appendToken(shiftFn ? 'acos(' : 'cos(')} className={sciBtn}>{shiftFn ? 'cos⁻¹' : 'cos'}</button>
        <button type="button" onClick={() => appendToken(shiftFn ? 'atan(' : 'tan(')} className={sciBtn}>{shiftFn ? 'tan⁻¹' : 'tan'}</button>
        <button type="button" onClick={() => appendToken(shiftFn ? '10^(' : 'log(')} className={sciBtn}>{shiftFn ? '10ˣ' : 'log'}</button>
        <button type="button" onClick={() => appendToken(shiftFn ? 'exp(' : 'ln(')} className={sciBtn}>{shiftFn ? 'eˣ' : 'ln'}</button>

        <button type="button" onClick={() => appendToken('sqrt(')} className={sciBtn}>√</button>
        <button type="button" onClick={() => appendToken(shiftFn ? '^3' : '^2')} className={sciBtn}>{shiftFn ? 'x³' : 'x²'}</button>
        <button type="button" onClick={() => appendToken('^')} className={sciBtn}>xʸ</button>
        <button type="button" onClick={() => appendToken('!')} className={sciBtn}>n!</button>
        <button type="button" onClick={() => appendToken('π')} className={sciBtn}>π</button>

        <button type="button" onClick={() => appendToken('(')} className={sciBtn}>(</button>
        <button type="button" onClick={() => appendToken(')')} className={sciBtn}>)</button>
        <button type="button" onClick={() => appendToken('e')} className={sciBtn}>e</button>
        <button type="button" onClick={() => appendToken('^(-1)')} className={sciBtn}>1/x</button>
        <button type="button" onClick={() => appendToken('Ans')} className={sciBtn}>Ans</button>
      </div>

      <div className="grid grid-cols-4 gap-1 min-h-0" style={{ flex: '1.55 1 auto' }}>
        <button type="button" onClick={() => appendToken('7')} className={numBtn}>7</button>
        <button type="button" onClick={() => appendToken('8')} className={numBtn}>8</button>
        <button type="button" onClick={() => appendToken('9')} className={numBtn}>9</button>
        <div className="grid grid-cols-2 gap-1 min-h-0">
          <button type="button" onClick={() => setExpr((p) => p.slice(0, -1))} className={`rounded-md text-[9px] font-bold cursor-pointer min-h-0 flex items-center justify-center ${isDark ? 'bg-rose-500/25 hover:bg-rose-500/40 text-rose-300' : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-700'}`}>DEL</button>
          <button type="button" onClick={handleClear} title="Clear (press twice to clear history)" className={`rounded-md text-[9px] font-bold cursor-pointer min-h-0 flex items-center justify-center ${isDark ? 'bg-rose-500/30 hover:bg-rose-500/45 text-rose-200' : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-700'}`}>AC</button>
        </div>

        <button type="button" onClick={() => appendToken('4')} className={numBtn}>4</button>
        <button type="button" onClick={() => appendToken('5')} className={numBtn}>5</button>
        <button type="button" onClick={() => appendToken('6')} className={numBtn}>6</button>
        <div className="grid grid-cols-2 gap-1 min-h-0">
          <button type="button" onClick={() => appendToken('×')} className={opBtn}>×</button>
          <button type="button" onClick={() => appendToken('÷')} className={opBtn}>÷</button>
        </div>

        <button type="button" onClick={() => appendToken('1')} className={numBtn}>1</button>
        <button type="button" onClick={() => appendToken('2')} className={numBtn}>2</button>
        <button type="button" onClick={() => appendToken('3')} className={numBtn}>3</button>
        <div className="grid grid-cols-2 gap-1 min-h-0">
          <button type="button" onClick={() => appendToken('+')} className={opBtn}>+</button>
          <button type="button" onClick={() => appendToken('-')} className={opBtn}>−</button>
        </div>

        <button type="button" onClick={() => appendToken('0')} className={numBtn}>0</button>
        <button type="button" onClick={() => appendToken('.')} className={numBtn}>.</button>
        <button type="button" onClick={() => appendToken('%')} className={numBtn}>%</button>
        <button type="button" onClick={handleEqual} className="rounded-md text-sm font-bold bg-sky-500 hover:bg-sky-400 text-white cursor-pointer min-h-0 flex items-center justify-center">=</button>
      </div>

      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          dragRef.current = { mode: 'resize', startX: e.clientX, startY: e.clientY, origW: rect.w, origH: rect.h };
        }}
        title="Drag to resize"
        className="absolute bottom-1 right-1 w-3.5 h-3.5 cursor-nwse-resize opacity-45 hover:opacity-100 flex items-end justify-end touch-none"
      >
        <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" stroke="currentColor" strokeWidth="1.6"><path d="M11 5L5 11M11 9L9 11" /></svg>
      </div>
    </div>
  );
}

export default function MiniCalculatorModal({
  calculators = [],
  activeCalcId,
  isDark,
  onFocusCalculator,
  onAddCalculator,
  onUpdateCalculatorRect,
  onSendResultToCanvas,
  onCloseCalculator,
}) {
  if (!calculators.length) return null;
  return (
    <>
      {calculators.map((calc) => (
        <SingleCalculatorWindow
          key={calc.id}
          calc={calc}
          isActive={activeCalcId === calc.id}
          isDark={isDark}
          onFocus={() => onFocusCalculator?.(calc.id)}
          onAddNew={onAddCalculator}
          onUpdateRect={(r) => onUpdateCalculatorRect?.(calc.id, r)}
          onSendResultToCanvas={onSendResultToCanvas}
          onClose={() => onCloseCalculator?.(calc.id)}
        />
      ))}
    </>
  );
}
