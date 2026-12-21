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
  const w = Math.max(264, Math.min(vw - 16, r.w || 306));
  const h = Math.max(365, Math.min(vh - 16, r.h || 420));
  const x = Math.max(8, Math.min(vw - w - 8, r.x ?? vw - w - 20));
  const y = Math.max(8, Math.min(vh - h - 8, r.y ?? vh - h - 20));
  return { x, y, w, h };
}

function SingleCalculatorWindow({ calc, isActive, isDark, onFocus, onAddNew, onUpdateRect, onClose }) {
  const containerRef = useRef(null);
  const [expr, setExpr] = useState('');
  const [resultText, setResultText] = useState('0');
  const [ans, setAns] = useState(0);
  const [isDeg, setIsDeg] = useState(true);
  const [shiftFn, setShiftFn] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [rect, setRect] = useState(() => clampRectToViewport(calc));
  const dragRef = useRef(null);

  const exprRef = useRef(expr);
  const ansRef = useRef(ans);
  const degRef = useRef(isDeg);
  useEffect(() => { exprRef.current = expr; ansRef.current = ans; degRef.current = isDeg; }, [expr, ans, isDeg]);

  // Always keep visible inside resized/restored window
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

  const handleEqual = () => {
    const cur = exprRef.current.trim();
    if (!cur) return;
    try {
      const val = evaluateFx82(cur, degRef.current, ansRef.current);
      const valStr = String(val);
      setAns(val);
      setResultText(valStr);
      setHistory((prev) => [{ expr: cur, res: valStr, id: Date.now() + Math.random() }, ...prev].slice(0, 40));
      setExpr(valStr);
    } catch {
      setResultText('Syntax / Math Error');
    }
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
    if (e.key === 'Delete' || e.key.toLowerCase() === 'c') { e.preventDefault(); e.stopPropagation(); setExpr(''); setResultText('0'); }
  };

  useEffect(() => {
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      if (d.mode === 'move') {
        const next = clampRectToViewport({ ...rect, x: d.origX + (e.clientX - d.startX), y: d.origY + (e.clientY - d.startY) });
        setRect(next);
      } else if (d.mode === 'resize') {
        const next = clampRectToViewport({ ...rect, w: Math.max(264, Math.min(540, d.origW + (e.clientX - d.startX))), h: Math.max(365, Math.min(680, d.origH + (e.clientY - d.startY))) });
        setRect(next);
      }
    };
    const onUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        onUpdateRect?.(rect);
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [rect, onUpdateRect]);

  const sciBtn = `rounded-lg text-[10px] font-semibold py-1.5 cursor-pointer transition-colors ${isDark ? 'bg-white/10 hover:bg-white/20 text-sky-300' : 'bg-slate-900/8 hover:bg-slate-900/15 text-sky-700'}`;
  const numBtn = `rounded-lg text-xs font-semibold py-2 cursor-pointer transition-colors ${isDark ? 'bg-white/12 hover:bg-white/22 text-white' : 'bg-white/85 hover:bg-white text-slate-900 border border-slate-900/10'}`;
  const opBtn = `rounded-lg text-xs font-bold py-2 cursor-pointer transition-colors ${isDark ? 'bg-amber-500/20 hover:bg-amber-500/35 text-amber-300' : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700'}`;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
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
      className={`fixed rounded-2xl border backdrop-blur-2xl backdrop-saturate-150 flex flex-col p-2.5 select-none outline-none ${
        isDark ? 'bg-[#1c1c1e]/82 border-white/20 text-white' : 'bg-white/82 border-white/85 text-slate-900'
      }`}
    >
      {/* Movable Header */}
      <div
        onPointerDown={(e) => {
          if (e.target.closest('button')) return;
          dragRef.current = { mode: 'move', startX: e.clientX, startY: e.clientY, origX: rect.x, origY: rect.y };
        }}
        className="flex items-center justify-between gap-1 pb-1.5 cursor-grab active:cursor-grabbing touch-none"
      >
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-[10px] font-bold tracking-wide opacity-90 truncate">SrkSir-FX-82ms Calc</span>
          <button
            type="button"
            onClick={() => setIsDeg((p) => !p)}
            className={`px-1 py-0.5 rounded text-[9px] font-bold cursor-pointer ${isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-500/15 text-sky-700'}`}
          >
            {isDeg ? 'DEG' : 'RAD'}
          </button>
          <button
            type="button"
            onClick={() => setShiftFn((p) => !p)}
            className={`px-1 py-0.5 rounded text-[9px] font-bold cursor-pointer ${shiftFn ? 'bg-amber-500 text-black' : isDark ? 'bg-white/10 text-white/70' : 'bg-slate-200 text-slate-700'}`}
          >
            INV
          </button>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowHistory((p) => !p)}
            title="Calculation History"
            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${showHistory ? 'bg-sky-500/25 text-sky-300' : isDark ? 'hover:bg-white/15 text-white/75' : 'hover:bg-slate-200 text-slate-600'}`}
          >
            ↺
          </button>
          <button
            type="button"
            onClick={onAddNew}
            title="Open Another Calculator"
            className={`px-1.5 py-0.5 rounded text-[11px] font-bold cursor-pointer ${isDark ? 'hover:bg-white/15 text-emerald-300' : 'hover:bg-slate-200 text-emerald-700'}`}
          >
            +
          </button>
          <button type="button" onClick={onClose} className={`px-1.5 py-0.5 rounded text-[11px] cursor-pointer ${isDark ? 'hover:bg-white/15 text-white/75' : 'hover:bg-slate-200 text-slate-600'}`}>✕</button>
        </div>
      </div>

      {/* Display */}
      <div className={`rounded-xl px-2.5 py-2 mb-2 border flex flex-col items-end justify-between min-h-[54px] ${isDark ? 'bg-black/45 border-white/12' : 'bg-white/80 border-slate-900/10'}`}>
        <div className="w-full text-right text-[11px] opacity-65 truncate tabular-nums">{expr || '0'}</div>
        <div className="w-full text-right text-base font-bold truncate tabular-nums">{resultText}</div>
      </div>

      {showHistory ? (
        <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
          {history.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs opacity-50">No calculations yet</div>
          ) : (
            history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => { setExpr(item.expr); setResultText(item.res); setShowHistory(false); }}
                className={`w-full text-right px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${isDark ? 'bg-white/5 border-white/10 hover:bg-white/12' : 'bg-white/70 border-slate-900/10 hover:bg-white'}`}
              >
                <div className="text-[10px] opacity-60 truncate tabular-nums">{item.expr}</div>
                <div className="font-bold tabular-nums">= {item.res}</div>
              </button>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-5 gap-1 mb-1.5">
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

          <div className="grid grid-cols-4 gap-1 flex-1">
            <button type="button" onClick={() => appendToken('7')} className={numBtn}>7</button>
            <button type="button" onClick={() => appendToken('8')} className={numBtn}>8</button>
            <button type="button" onClick={() => appendToken('9')} className={numBtn}>9</button>
            <div className="grid grid-cols-2 gap-1">
              <button type="button" onClick={() => setExpr((p) => p.slice(0, -1))} className={`rounded-lg text-[10px] font-bold cursor-pointer ${isDark ? 'bg-rose-500/25 hover:bg-rose-500/40 text-rose-300' : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-700'}`}>DEL</button>
              <button type="button" onClick={() => { setExpr(''); setResultText('0'); }} className={`rounded-lg text-[10px] font-bold cursor-pointer ${isDark ? 'bg-rose-500/30 hover:bg-rose-500/45 text-rose-200' : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-700'}`}>AC</button>
            </div>

            <button type="button" onClick={() => appendToken('4')} className={numBtn}>4</button>
            <button type="button" onClick={() => appendToken('5')} className={numBtn}>5</button>
            <button type="button" onClick={() => appendToken('6')} className={numBtn}>6</button>
            <div className="grid grid-cols-2 gap-1">
              <button type="button" onClick={() => appendToken('×')} className={opBtn}>×</button>
              <button type="button" onClick={() => appendToken('÷')} className={opBtn}>÷</button>
            </div>

            <button type="button" onClick={() => appendToken('1')} className={numBtn}>1</button>
            <button type="button" onClick={() => appendToken('2')} className={numBtn}>2</button>
            <button type="button" onClick={() => appendToken('3')} className={numBtn}>3</button>
            <div className="grid grid-cols-2 gap-1">
              <button type="button" onClick={() => appendToken('+')} className={opBtn}>+</button>
              <button type="button" onClick={() => appendToken('-')} className={opBtn}>−</button>
            </div>

            <button type="button" onClick={() => appendToken('0')} className={numBtn}>0</button>
            <button type="button" onClick={() => appendToken('.')} className={numBtn}>.</button>
            <button type="button" onClick={() => appendToken('%')} className={numBtn}>%</button>
            <button type="button" onClick={handleEqual} className="rounded-lg text-sm font-bold bg-sky-500 hover:bg-sky-400 text-white cursor-pointer">=</button>
          </div>
        </>
      )}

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
          onClose={() => onCloseCalculator?.(calc.id)}
        />
      ))}
    </>
  );
}
