/**
 * Safe recursive-descent arithmetic evaluator for the Grade 7 Study Calculator.
 * Supports +, -, *, /, %, parentheses, decimals, and unary minus without eval().
 */
export function evaluateMathExpression(rawExpr: string): { ok: true; value: number; formatted: string } | { ok: false; error: string } {
  const cleaned = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');

  if (!cleaned) {
    return { ok: false, error: 'Empty expression' };
  }
  if (!/^[0-9+\-*/().%]+$/.test(cleaned)) {
    return { ok: false, error: 'Invalid characters' };
  }

  let pos = 0;

  function peek(): string {
    return cleaned[pos] ?? '';
  }

  function consume(): string {
    return cleaned[pos++] ?? '';
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parseFactor();
      if (op === '*') left = left * right;
      else if (op === '/') {
        if (right === 0) throw new Error('Cannot divide by zero');
        left = left / right;
      } else {
        if (right === 0) throw new Error('Cannot divide by zero');
        left = left % right;
      }
    }
    return left;
  }

  function parseFactor(): number {
    if (peek() === '+') {
      consume();
      return parseFactor();
    }
    if (peek() === '-') {
      consume();
      return -parseFactor();
    }
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') {
        throw new Error('Mismatched parentheses');
      }
      return val;
    }

    const start = pos;
    let dotCount = 0;
    while (/[0-9.]/.test(peek())) {
      if (peek() === '.') dotCount += 1;
      if (dotCount > 1) throw new Error('Invalid decimal number');
      consume();
    }
    if (pos === start) {
      throw new Error('Unexpected token');
    }
    const num = Number(cleaned.slice(start, pos));
    if (!Number.isFinite(num)) {
      throw new Error('Invalid number');
    }
    return num;
  }

  try {
    const result = parseExpression();
    if (pos !== cleaned.length || !Number.isFinite(result)) {
      return { ok: false, error: 'Invalid expression' };
    }
    const rounded = Math.round(result * 1e9) / 1e9;
    return {
      ok: true,
      value: rounded,
      formatted: String(rounded),
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Math error',
    };
  }
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatStopwatchMs(elapsedMs: number): string {
  const safe = Math.max(0, Math.floor(elapsedMs));
  const totalSeconds = Math.floor(safe / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}
