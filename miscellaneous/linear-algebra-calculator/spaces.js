/*
 * Vector spaces for the "Linear map" and "Change of basis" tabs of the calculator: ℝⁿ, ℙₙ
 * (polynomials of degree at most n) and M_{m×n} (m × n matrices); their elements; and a small
 * language for writing elements and linear maps, as in Lay:
 *   T(p) = p' + x p             T(a + bx + cx^2) = (a, b, c)        T(x1, x2) = (x1 + x2, 2x2)
 *   T(A) = A^T + tr(A) [1, 0; 0, 1]                               T([a, b; c, d]) = [a + d, b; c, 0]
 * An element is kept as its coordinates in the standard basis: (x1, …, xn); a0, …, an for
 * a0 + a1 x + … + an x^n; the entries row by row. All arithmetic is exact (fractions, la-core.js).
 * Error messages are HTML with \( \) maths in them.
 */
import { Q, inverse as matInverse, determinant, rank as matRank, adjugate } from './la-core.js';

export class InputError extends Error {}
const fail = html => { throw new InputError(html); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

// ---------------------------------------------------------------- values
// a number { t: 's', v }, a polynomial { t: 'p', c } (coefficients, constant term first), a vector
// { t: 'v', c } (a column) or a matrix { t: 'm', r } (its rows); all entries fractions (Q)
const trim = c => { const q = c.slice(); while (q.length > 1 && q[q.length - 1].isZero()) q.pop(); return q.length ? q : [Q.ZERO]; };
const num = v => ({ t: 's', v });
const poly = c => ({ t: 'p', c: trim(c) });
const vec = c => ({ t: 'v', c });
const mat = r => ({ t: 'm', r });
const zeros = n => Array.from({ length: n }, () => Q.ZERO);
const X1 = () => poly([Q.ZERO, Q.ONE]);      // the polynomial x

export function describe(x) {
  if (x.t === 's') return 'a number';
  if (x.t === 'p') return x.c.length === 1 ? 'a number' : `a polynomial of degree ${x.c.length - 1}`;
  if (x.t === 'v') return `a vector with ${x.c.length} entr${x.c.length === 1 ? 'y' : 'ies'}`;
  return `a \\(${x.r.length} \\times ${x.r[0].length}\\) matrix`;
}
// a number, if x is one (a constant polynomial, a 1 × 1 matrix and a vector with one entry count)
function asScalar(x) {
  if (x.t === 's') return x.v;
  if (x.t === 'p' && x.c.length === 1) return x.c[0];
  if (x.t === 'v' && x.c.length === 1) return x.c[0];
  if (x.t === 'm' && x.r.length === 1 && x.r[0].length === 1) return x.r[0][0];
  return null;
}
const asPoly = x => (x.t === 's' ? [x.v] : x.c);
const toMat = x => (x.t === 'v' ? x.c.map(v => [v]) : x.r);
function scale(x, k) {
  if (x.t === 's') return num(x.v.mul(k));
  if (x.t === 'p') return poly(x.c.map(v => v.mul(k)));
  if (x.t === 'v') return vec(x.c.map(v => v.mul(k)));
  return mat(x.r.map(r => r.map(v => v.mul(k))));
}
function add(a, b, minus) {
  if (minus) b = scale(b, Q.ONE.neg());
  if (a.t === 's' && b.t === 's') return num(a.v.add(b.v));
  if ('sp'.includes(a.t) && 'sp'.includes(b.t)) {
    const x = asPoly(a), y = asPoly(b);
    return poly(Array.from({ length: Math.max(x.length, y.length) }, (_, i) => (x[i] || Q.ZERO).add(y[i] || Q.ZERO)));
  }
  if ('vm'.includes(a.t) && 'vm'.includes(b.t)) {
    const A = toMat(a), B = toMat(b);
    if (A.length === B.length && A[0].length === B[0].length) {
      const S = A.map((r, i) => r.map((v, j) => v.add(B[i][j])));
      return (a.t === 'v' || b.t === 'v') && S[0].length === 1 ? vec(S.map(r => r[0])) : mat(S);
    }
  }
  const hint = (a.t === 's' && b.t === 'm') || (a.t === 'm' && b.t === 's') ? ' For a multiple of the identity, write it out, such as 3 [1, 0; 0, 1].' : '';
  return fail(`I can’t add ${describe(a)} and ${describe(b)}.${hint}`);
}
function mul(a, b) {
  if (a.t === 's') return scale(b, a.v);
  if (b.t === 's') return scale(a, b.v);
  if (a.t === 'p' && b.t === 'p') {
    const r = zeros(a.c.length + b.c.length - 1);
    a.c.forEach((x, i) => b.c.forEach((y, j) => { r[i + j] = r[i + j].add(x.mul(y)); }));
    return poly(r);
  }
  if (a.t === 'p' && asScalar(a) != null) return scale(b, asScalar(a));
  if (b.t === 'p' && asScalar(b) != null) return scale(a, asScalar(b));
  if ('vm'.includes(a.t) && 'vm'.includes(b.t)) {
    const A = toMat(a), B = toMat(b);
    if (A[0].length !== B.length) {
      const hint = a.t === 'v' && b.t === 'v' ? ' For the dot product of u and v, write u^T v.' : '';
      return fail(`I can’t multiply ${describe(a)} by ${describe(b)}: the first needs as many columns as the second has rows.${hint}`);
    }
    const P = A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s.add(v.mul(B[k][j])), Q.ZERO)));
    return b.t === 'v' ? vec(P.map(r => r[0])) : mat(P);
  }
  return fail(`I can’t multiply ${describe(a)} by ${describe(b)}.`);
}
function power(x, e) {
  if (Math.abs(e) > 40) fail('That power is too large.');
  if (x.t === 's' || (x.t === 'p' && x.c.length === 1)) {
    let v = asScalar(x);
    if (e < 0) { if (v.isZero()) fail('Division by zero.'); v = v.inv(); e = -e; }
    let r = Q.ONE;
    for (let k = 0; k < e; k++) r = r.mul(v);
    return num(r);
  }
  if (x.t === 'p') {
    if (e < 0) fail('A negative power of a polynomial is not a polynomial.');
    let r = poly([Q.ONE]);
    for (let k = 0; k < e; k++) r = mul(r, x);
    return r;
  }
  const A = toMat(x), n = A.length;
  if (A[0].length !== n) fail(`Only a square matrix has powers; this is ${describe(x)}.`);
  let base = mat(A);
  if (e < 0) {
    const r = matInverse(A);
    if (!r.invertible) fail('That matrix is not invertible, so it has no negative powers.');
    base = mat(r.inv); e = -e;
  }
  let r = mat(A.map((row, i) => row.map((_, j) => (i === j ? Q.ONE : Q.ZERO))));
  for (let k = 0; k < e; k++) r = mul(r, base);
  return r;
}
function transpose(x) {
  if (x.t === 's') return x;
  if (x.t === 'v') return mat([x.c]);
  if (x.t === 'm') return mat(x.r[0].map((_, j) => x.r.map(r => r[j])));
  return fail('^T (the transpose) needs a matrix or a vector, not a polynomial.');
}
function deriv(x) {
  if (x.t === 's') return num(Q.ZERO);
  if (x.t === 'p') return poly(x.c.length === 1 ? [Q.ZERO] : x.c.slice(1).map((v, i) => v.mul(Q.int(i + 1))));
  return fail(`’ (the derivative) needs a polynomial, not ${describe(x)}.`);
}
const antideriv = x => poly([Q.ZERO, ...asPoly(x).map((v, k) => v.div(Q.int(k + 1)))]);
function applyPoly(f, a) {             // f(a): a number, or a polynomial (composition)
  const c = asPoly(f);
  if (a.t === 's') return num(c.reduceRight((s, v) => s.mul(a.v).add(v), Q.ZERO));
  if (a.t === 'p') return c.reduceRight((s, v) => add(mul(s, a), num(v)), num(Q.ZERO));
  return fail(`A polynomial can be evaluated at a number or a polynomial, not at ${describe(a)}.`);
}
function scalarOf(x, what) {
  const v = asScalar(x);
  return v == null ? fail(`${what} must be a number, not ${describe(x)}.`) : v;
}

function evaluate(node, env) {
  const ev = n => evaluate(n, env);
  switch (node.k) {
    case 'num': return num(node.v);
    case 'name': return env[node.id];
    case 'paren': return ev(node.a);
    case 'neg': return scale(ev(node.a), Q.ONE.neg());
    case 'add': return add(ev(node.a), ev(node.b), node.op === '-');
    case 'mul': return mul(ev(node.a), ev(node.b));
    case 'div': {
      const a = ev(node.a), b = ev(node.b), d = asScalar(b);
      if (d == null) fail(`I can only divide by a number, not by ${describe(b)}.`);
      if (d.isZero()) fail('Division by zero.');
      return scale(a, d.inv());
    }
    case 'pow': return power(ev(node.a), node.e);
    case 'transpose': return transpose(ev(node.a));
    case 'prime': { let x = ev(node.a); for (let k = 0; k < node.n; k++) x = deriv(x); return x; }
    case 'app': return applyPoly(ev(node.f), ev(node.arg));
    case 'fn': {
      const xs = node.args.map(ev);
      if (node.name === 'transpose') return transpose(xs[0]);
      if (['det', 'inv', 'rank', 'adj'].includes(node.name)) {
        const x = xs[0], sq = x.t === 'm' && x.r.length === x.r[0].length;
        if (node.name === 'rank') { if (!'vm'.includes(x.t)) fail(`rank needs a matrix, not ${describe(x)}.`); return num(Q.int(matRank(toMat(x)).rank)); }
        if (!sq) fail(`${node.name} needs a square matrix, not ${describe(x)}.`);
        if (node.name === 'det') return num(determinant(x.r).det);
        if (node.name === 'adj') return mat(adjugate(x.r));
        return power(x, -1);
      }
      if (node.name === 'tr') {
        const x = xs[0];
        if (asScalar(x) != null && x.t !== 'v') return num(asScalar(x));
        if (x.t !== 'm' || x.r.length !== x.r[0].length) fail(`tr (the trace) needs a square matrix, not ${describe(x)}.`);
        return num(x.r.reduce((s, r, i) => s.add(r[i]), Q.ZERO));
      }
      // int(f): the integral of f from 0 to x; int(f, a, b): from a to b
      if (!'sp'.includes(xs[0].t)) fail(`int needs a polynomial, not ${describe(xs[0])}.`);
      const F = antideriv(xs[0]);
      if (xs.length === 1) return F;
      const a = scalarOf(xs[1], 'A limit of an integral'), b = scalarOf(xs[2], 'A limit of an integral');
      return num(asScalar(applyPoly(F, num(b))).sub(asScalar(applyPoly(F, num(a)))));
    }
    case 'tuple': return vec(node.items.map(it => scalarOf(ev(it), 'An entry of ( , )')));
    case 'mat': return mat(node.rows.map(r => r.map(e => scalarOf(ev(e), 'An entry of a matrix'))));
    default: return fail('Something went wrong.');
  }
}

// ---------------------------------------------------------------- reading formulas
const FUNCS = ['tr', 'trace', 'int', 'transpose', 'det', 'inv', 'rank', 'adj'];
export function tokenize(src) {
  const s = String(src).replace(/[−–—]/g, '-').replace(/[’′‘`´]/g, "'").replace(/″/g, "''").replace(/[·×⋅∗]/g, '*')
    .replace(/ᵀ/g, '^T').replace(/²/g, '^2').replace(/³/g, '^3');
  const toks = [];
  let i = 0, sp = false;
  while (i < s.length) {
    const ch = s[i], rest = s.slice(i);
    let m;
    if (/\s/.test(ch)) { sp = true; i++; continue; }
    if ((m = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(rest))) {
      toks.push({ k: 'num', v: Q.parse(m[0]), at: i, sp });
      i += m[0].length;
    } else if ((m = /^([A-Za-z]+)(?:_?(\d+)|_\{(\d+)\})?/.exec(rest))) {
      const word = m[1], digits = m[2] || m[3] || '';
      if (!digits && FUNCS.includes(word) && s.slice(i + m[0].length).trimStart().startsWith('(')) toks.push({ k: 'fn', v: word === 'trace' ? 'tr' : word, at: i, sp });
      else [...word].forEach((l, n) => toks.push({ k: 'id', v: n === word.length - 1 ? l + digits : l, at: i + n, sp: n === 0 && sp, word: m[0] }));
      i += m[0].length;
    } else if ("+-*/^()[],;'{}".includes(ch)) {
      toks.push({ k: 'op', v: ch === '{' ? '(' : ch === '}' ? ')' : ch, at: i, sp });
      i++;
    } else if (ch === '\\') {
      fail(`Please write the formula without LaTeX commands such as “${esc((/^\\[A-Za-z]*/.exec(rest) || ['\\'])[0])}”: for example x^2, p', A^T, [1, 2; 3, 4].`);
    } else fail(`I can’t read “${esc(ch)}”.`);
    sp = false;
  }
  return { toks, s };
}

// names: the names that may be used; apps: names of polynomials that can be evaluated, p(2)
export function parse({ toks, s }, names, apps = new Set(), known = '') {
  let pos = 0;
  const peek = (d = 0) => toks[pos + d];
  const isOp = (t, v) => t && t.k === 'op' && t.v === v;
  const near = t => (t ? `near “${esc(s.slice(t.at, t.at + 14).trim())}”` : 'at the end');
  const expect = v => { if (!isOp(peek(), v)) fail(`I expected “${v}” ${near(peek())}.`); pos++; };
  const startsFactor = t => t && (t.k === 'num' || t.k === 'id' || t.k === 'fn' || isOp(t, '(') || isOp(t, '['));
  const canApply = a => (a.k === 'name' && apps.has(a.id)) || (a.k === 'prime' && canApply(a.a));

  // row: inside a matrix whose entries are separated by spaces, [1 -2; x 2x], so a space ends an entry
  function expr(row) {
    let a = term(row);
    for (;;) {
      const t = peek();
      if (!(isOp(t, '+') || isOp(t, '-'))) return a;
      if (row && t.sp && peek(1) && !peek(1).sp) return a;      // [1 -2]: a new entry
      pos++;
      a = { k: 'add', op: t.v, a, b: term(row) };
    }
  }
  function term(row) {
    let a = unary(row);
    for (;;) {
      const t = peek();
      if (isOp(t, '*') || isOp(t, '/')) { pos++; const b = unary(row); a = t.v === '*' ? { k: 'mul', a, b, dot: true } : { k: 'div', a, b }; continue; }
      if (startsFactor(t) && !(row && t.sp)) { a = { k: 'mul', a, b: pow(row) }; continue; }
      return a;
    }
  }
  function unary(row) {
    const t = peek();
    if (isOp(t, '-')) { pos++; return { k: 'neg', a: unary(row) }; }
    if (isOp(t, '+')) { pos++; return unary(row); }
    return pow(row);
  }
  function pow(row) {
    let a = postfix(row);
    while (isOp(peek(), '^')) {
      pos++;
      const t = peek(), isT = x => x && x.k === 'id' && x.v === 'T' && !names.has('T');
      if (isT(t)) { pos++; a = { k: 'transpose', a }; continue; }
      if (isOp(t, '(') && isT(peek(1)) && isOp(peek(2), ')')) { pos += 3; a = { k: 'transpose', a }; continue; }
      let sign = 1, paren = false;
      if (isOp(peek(), '(')) { paren = true; pos++; }
      if (isOp(peek(), '-')) { sign = -1; pos++; }
      const e = peek();
      if (!e || e.k !== 'num' || !e.v.isInt()) fail(`A power should be a whole number, such as x^2 or A^T, ${near(e || t)}.`);
      pos++;
      if (paren) expect(')');
      a = { k: 'pow', a, e: sign * Number(e.v.n) };
    }
    return a;
  }
  function postfix(row) {
    let a = primary(row);
    for (;;) {
      if (isOp(peek(), "'")) { let n = 0; while (isOp(peek(), "'")) { pos++; n++; } a = { k: 'prime', a, n }; continue; }
      if (isOp(peek(), '(') && canApply(a)) { pos++; const arg = expr(false); expect(')'); a = { k: 'app', f: a, arg }; continue; }
      return a;
    }
  }
  function primary(row) {
    const t = peek();
    if (!t) fail('The formula stops too early.');
    if (t.k === 'num') { pos++; return { k: 'num', v: t.v }; }
    if (t.k === 'id') {
      if (!names.has(t.v)) fail(`I don’t know “${esc(t.word.length > 1 && !/\d/.test(t.word) ? t.word : t.v)}” here${known ? `; the names are ${known}` : ''}.`);
      pos++;
      return { k: 'name', id: t.v };
    }
    if (t.k === 'fn') {
      pos++;
      expect('(');
      const args = [expr(false)];
      while (isOp(peek(), ',')) { pos++; args.push(expr(false)); }
      expect(')');
      const ok = { tr: [1], transpose: [1], int: [1, 3], det: [1], inv: [1], rank: [1], adj: [1] }[t.v];
      if (!ok.includes(args.length)) fail(t.v === 'int' ? 'Write int(p) for the integral from 0 to x, or int(p, a, b) for the integral from a to b.' : `${t.v} takes one argument.`);
      return { k: 'fn', name: t.v, args };
    }
    if (isOp(t, '(')) {
      pos++;
      const items = [expr(false)];
      while (isOp(peek(), ',')) { pos++; items.push(expr(false)); }
      expect(')');
      return items.length > 1 ? { k: 'tuple', items } : { k: 'paren', a: items[0] };
    }
    if (isOp(t, '[')) return matrix();
    return fail(isOp(t, ')') || isOp(t, ']') ? `There is an extra “${t.v}” ${near(t)}.` : `I didn’t expect “${esc(t.v)}” ${near(t)}.`);
  }
  function hasTopComma() {          // a comma in this [ ], outside inner brackets
    let depth = 0;
    for (let j = pos; j < toks.length; j++) {
      const t = toks[j];
      if (t.k !== 'op') continue;
      if (t.v === '(' || t.v === '[') depth++;
      else if (t.v === ')' || t.v === ']') { if (depth === 0) return false; depth--; } else if (t.v === ',' && depth === 0) return true;
    }
    return false;
  }
  function matrix() {
    pos++;                                                   // [
    const rows = [[]];
    if (isOp(peek(), '[')) {                                 // [[1, 2], [3, 4]]
      rows.pop();
      for (;;) {
        expect('[');
        const r = [expr(false)];
        while (isOp(peek(), ',')) { pos++; r.push(expr(false)); }
        expect(']');
        rows.push(r);
        if (!isOp(peek(), ',')) break;
        pos++;
      }
    } else {
      const commas = hasTopComma();
      for (;;) {
        if (isOp(peek(), ']')) break;
        rows[rows.length - 1].push(expr(!commas));
        const t = peek();
        if (isOp(t, ',')) { pos++; continue; }
        if (isOp(t, ';')) { pos++; rows.push([]); continue; }
        if (isOp(t, ']')) break;
        if (!commas && t && (startsFactor(t) || isOp(t, '-') || isOp(t, '+'))) continue;
        fail(`I expected “,”, “;” or “]” ${near(t)}.`);
      }
      if (rows.length > 1 && !rows[rows.length - 1].length) rows.pop();
    }
    expect(']');
    if (!rows[0].length) fail('A matrix in [ ] is empty.');
    if (rows.some(r => r.length !== rows[0].length)) fail('Every row of a matrix needs the same number of entries.');
    return { k: 'mat', rows };
  }

  if (!toks.length) fail('The formula is empty.');
  const ast = expr(false);
  if (pos < toks.length) {
    const t = peek();
    if (isOp(t, ',')) fail('A vector needs brackets around its entries: write (a, b, c).');
    fail(isOp(t, ')') || isOp(t, ']') ? `There is an extra “${t.v}” ${near(t)}.` : `I didn’t expect “${esc(t.v)}” ${near(t)}.`);
  }
  return ast;
}

// ---------------------------------------------------------------- formulas as TeX
export const nameTeX = id => id.replace(/^([A-Za-z])(\d+)$/, '$1_{$2}');
// o: { X: the variable of the polynomials, at: what X is written as (inside an integral), apps }
// ( ), or \left( \right) around something tall
const par = tex => (/\\frac|\\begin|\\int/.test(tex) ? `\\left(${tex}\\right)` : `(${tex})`);
function texAST(node, o) {
  const t = n => texAST(n, o);
  const atomic = n => ['name', 'paren', 'mat', 'tuple', 'app', 'fn'].includes(n.k) || (n.k === 'num' && n.v.isInt());
  const base = n => (atomic(n) ? t(n) : par(t(n)));
  const strip = n => (n.k === 'paren' ? t(n.a) : t(n));
  switch (node.k) {
    case 'num': return node.v.toTeX();
    case 'name':
      if (o.at && node.id === o.X) return o.at;
      return o.at && o.apps.has(node.id) ? `${nameTeX(node.id)}(${o.at})` : nameTeX(node.id);
    case 'paren': return par(t(node.a));
    case 'neg': return `-${node.a.k === 'add' ? par(t(node.a)) : t(node.a)}`;
    case 'add': return `${t(node.a)} ${node.op} ${node.b.k === 'neg' ? par(t(node.b)) : t(node.b)}`;
    case 'mul': {
      const A = node.a.k === 'add' ? par(t(node.a)) : t(node.a);
      const B = node.b.k === 'add' || node.b.k === 'neg' ? par(t(node.b)) : t(node.b);
      return /[0-9}]$/.test(A) && /^[0-9]/.test(B) ? `${A} \\cdot ${B}` : `${A} ${B}`;
    }
    case 'div': return `\\frac{${strip(node.a)}}{${strip(node.b)}}`;
    case 'pow': return `${base(node.a)}^{${node.e}}`;
    case 'transpose': return `${base(node.a)}^{T}`;
    case 'prime': {
      const p = "'".repeat(node.n);
      let a = node.a;
      while (a.k === 'prime') a = a.a;
      if (a.k === 'name' && o.apps.has(a.id)) return `${nameTeX(a.id)}${"'".repeat(primes(node))}${o.at ? `(${o.at})` : ''}`;
      return `${base(node.a)}${p}`;
    }
    case 'app': return `${texAST(node.f, { ...o, at: null })}${par(t(node.arg))}`;
    case 'fn': {
      const [a, lo, hi] = node.args;
      if (node.name === 'tr') return `\\operatorname{tr}${par(t(a))}`;
      if (node.name === 'transpose') return `${base(a)}^{T}`;
      if (node.name === 'det') return `\\det${par(t(a))}`;
      if (node.name === 'rank' || node.name === 'adj') return `\\operatorname{${node.name}}${par(t(a))}`;
      if (node.name === 'inv') return `${base(a)}^{-1}`;
      if (!lo) return `\\int_{0}^{${o.X || 'x'}} ${texAST(a, { ...o, at: 's' })}\\, ds`;
      const X = o.X || 'x';
      return `\\int_{${t(lo)}}^{${t(hi)}} ${texAST(a, { ...o, at: X })}\\, d${X}`;
    }
    case 'tuple': return par(node.items.map(t).join(', '));
    case 'mat': return `\\begin{bmatrix}${node.rows.map(r => r.map(t).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
    default: return '';
  }
}
const primes = n => (n.k === 'prime' ? n.n + primes(n.a) : 0);

// ---------------------------------------------------------------- spaces
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', SUB = '₀₁₂₃₄₅₆₇₈₉';
export function makeSpace(kind, a, b) {
  if (kind === 'R') return { kind, n: a, dim: a, tex: `\\mathbb{R}^{${a}}`, text: `ℝ${String(a).replace(/\d/g, d => SUP[d])}` };
  if (kind === 'P') return { kind, n: a, dim: a + 1, tex: `\\mathbb{P}_{${a}}`, text: `ℙ${String(a).replace(/\d/g, d => SUB[d])}` };
  return { kind: 'M', m: a, n: b, dim: a * b, tex: `M_{${a} \\times ${b}}`, text: `M${a}×${b}` };
}
export const sameSpace = (U, V) => U.kind === V.kind && U.n === V.n && U.m === V.m;
const what = V => (V.kind === 'R' ? `a vector with ${V.n} entr${V.n === 1 ? 'y' : 'ies'}` : V.kind === 'P' ? `a polynomial of degree at most ${V.n}` : `a \\(${V.m} \\times ${V.n}\\) matrix`);

// the coordinates of x in the standard basis of V (an error says why x is not in V)
export function coords(V, x) {
  const no = () => fail(`${describe(x)}, not ${what(V)}`);
  if (V.kind === 'R') {
    if (x.t === 'v' && x.c.length === V.n) return x.c;
    if (x.t === 'm' && x.r[0].length === 1 && x.r.length === V.n) return x.r.map(r => r[0]);       // a column
    if (x.t === 'm' && x.r.length === 1 && x.r[0].length === V.n) return x.r[0];                    // a row
    if (V.n === 1 && asScalar(x) != null) return [asScalar(x)];
    return no();
  }
  if (V.kind === 'P') {
    if (x.t === 's') return [x.v, ...zeros(V.n)];
    if (x.t === 'p') {
      const d = x.c.length - 1;
      if (d > V.n) fail(`a polynomial of degree ${d}, which is more than ${V.n}`);
      return [...x.c, ...zeros(V.n - d)];
    }
    if (asScalar(x) != null) return [asScalar(x), ...zeros(V.n)];
    return no();
  }
  if (x.t === 'm' && x.r.length === V.m && x.r[0].length === V.n) return x.r.flat();
  if (x.t === 'v' && V.n === 1 && x.c.length === V.m) return x.c;
  if (V.m === 1 && V.n === 1 && asScalar(x) != null) return [asScalar(x)];
  return no();
}

// TeX of the element of V with coordinates c (fractions, or exact numbers x + y√d)
export function polyTeX(c, X = 'x') {
  const terms = [];
  c.forEach((a, k) => {
    if (a.isZero()) return;
    const pow = k === 0 ? '' : k === 1 ? X : `${X}^{${k}}`;
    if (k === 0) terms.push(a.toTeX());
    else if (a.isOne()) terms.push(pow);
    else if (a.neg().isOne()) terms.push(`-${pow}`);
    else if (a.isSum()) terms.push(`\\left(${a.toTeX()}\\right)${pow}`);
    else terms.push(`${a.toTeX()}${pow}`);
  });
  if (!terms.length) return '0';
  return terms.map((t, i) => (i === 0 ? t : t.startsWith('-') ? `- ${t.slice(1)}` : `+ ${t}`)).join(' ');
}
const colTeX = c => `\\begin{bmatrix}${c.map(v => v.toTeX()).join(' \\\\ ')}\\end{bmatrix}`;
const rowsOf = (V, c) => Array.from({ length: V.m }, (_, i) => c.slice(i * V.n, (i + 1) * V.n));
export function texCoords(V, c, X = 'x') {
  if (V.kind === 'R') return V.n === 1 ? c[0].toTeX() : colTeX(c);
  if (V.kind === 'P') return polyTeX(c, X);
  return `\\begin{bmatrix}${rowsOf(V, c).map(r => r.map(v => v.toTeX()).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
}
export function valueTeX(x, X = 'x') {
  if (x.t === 's') return x.v.toTeX();
  if (x.t === 'p') return polyTeX(x.c, X);
  if (x.t === 'v') return colTeX(x.c);
  return `\\begin{bmatrix}${x.r.map(r => r.map(v => v.toTeX()).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
}
// T(…) around an element: T(1 + x), T\left(\begin{bmatrix}…\end{bmatrix}\right)
export const applyTeX = (F, V, tex) => (V.kind === 'P' ? `${F}(${tex})` : `${F}\\left(${tex}\\right)`);
export const unit = (n, j) => Array.from({ length: n }, (_, i) => (i === j ? Q.ONE : Q.ZERO));
export function stdBasis(V, X = 'x') {
  return Array.from({ length: V.dim }, (_, j) => {
    const c = unit(V.dim, j);
    const name = V.kind === 'R' ? `\\mathbf{e}_{${j + 1}}` : V.kind === 'P' ? (j === 0 ? '1' : j === 1 ? X : `${X}^{${j}}`) : `E_{${Math.floor(j / V.n) + 1}${j % V.n + 1}}`;
    return { c, tex: texCoords(V, c, X), name };
  });
}

// ---------------------------------------------------------------- the left-hand side: T(p), T(x1, x2), T([a, b; c, d])
function pattern(lhs, V) {
  const names = new Map();          // name → { kind: 'main' | 'alias' }
  const declare = (id, kind = 'main') => {
    if (names.has(id)) fail(`The name ${esc(id)} is used twice.`);
    names.set(id, { kind });
  };
  const toks = lhs == null ? null : tokenize(lhs).toks;
  if (toks && !toks.length) fail('Write the name of the input between the brackets, such as T(p).');
  // ids separated by , ; or spaces, inside at most one pair of ( ) or [ ]
  const list = () => {
    let ts = toks;
    if (ts.length > 2 && ts[0].k === 'op' && '(['.includes(ts[0].v) && ts[ts.length - 1].k === 'op' && ')]'.includes(ts[ts.length - 1].v)) ts = ts.slice(1, -1);
    const ids = [];
    let rows = 1;
    for (const t of ts) {
      if (t.k === 'id') ids.push(t.v);
      else if (t.k === 'op' && t.v === ';') rows++;
      else if (!(t.k === 'op' && t.v === ',')) return null;
    }
    return { ids, rows };
  };
  const one = () => { const l = list(); return l && l.ids.length === 1 && l.rows === 1 ? l.ids[0] : null; };
  const letterAliases = (name, count, make) => {       // x → x1, x2, …; A → a11, a12, …
    if (!/^[A-Za-z]$/.test(name)) return [];
    return Array.from({ length: count }, (_, k) => make(k)).filter(a => !names.has(a));
  };

  if (V.kind === 'R') {
    const n = V.n, l = toks ? list() : { ids: ['x'], rows: 1 };
    if (l && l.ids.length === n && (n > 1 || l.rows === 1)) {         // coordinates
      l.ids.forEach(id => declare(id));
      return { names, kind: 'coords', bind: c => Object.fromEntries(l.ids.map((id, i) => [id, num(c[i])])), tex: l.ids.map(nameTeX).join(', ') };
    }
    if (l && l.ids.length === 1 && l.rows === 1) {                    // the vector
      const v = l.ids[0];
      declare(v);
      const al = letterAliases(v, n, k => `${v}${k + 1}`);
      al.forEach(a => declare(a, 'alias'));
      return { names, kind: 'vector', bind: c => ({ [v]: vec(c), ...Object.fromEntries(al.map((a, i) => [a, num(c[i])])) }), tex: nameTeX(v) };
    }
    const xs = Array.from({ length: n }, (_, k) => `x${k + 1}`).join(', ');
    return fail(`For \\(V = ${V.tex}\\), write T(${xs}) = … with ${words[n] || n} names, or T(x) = … with x the vector.`);
  }

  if (V.kind === 'P') {
    // T(p), T(p(x)), T(p(t))
    let p = toks ? one() : 'p', X = null;
    if (!p && toks && toks.length === 4 && toks[0].k === 'id' && toks[1].v === '(' && toks[2].k === 'id' && /^[xt]$/.test(toks[2].v) && toks[3].v === ')') { p = toks[0].v; X = toks[2].v; }
    if (p) {
      if (p === 'x' || p === 't') fail(`Call the polynomial p (not ${p}, which is the variable): T(p) = …`);
      declare(p);
      return { names, kind: 'poly', name: p, X, bind: c => ({ [p]: poly(c) }), tex: X ? `${nameTeX(p)}(${X})` : nameTeX(p) };
    }
    // T(a + bx + cx^2): a name for each coefficient
    const terms = [[]];
    toks.forEach(t => (t.k === 'op' && t.v === '+' ? terms.push([]) : terms[terms.length - 1].push(t)));
    const coef = [];
    for (const term of terms) {
      const ts = term.filter(t => !(t.k === 'op' && t.v === '*'));
      const ok = ts.length && ts[0].k === 'id' && !/^[xt]$/.test(ts[0].v);
      let k = -1;
      if (ok && ts.length === 1) k = 0;
      else if (ok && ts.length === 2 && ts[1].k === 'id' && /^[xt]$/.test(ts[1].v)) { k = 1; X = X || ts[1].v; }
      else if (ok && ts.length === 4 && ts[1].k === 'id' && /^[xt]$/.test(ts[1].v) && ts[2].v === '^' && ts[3].k === 'num' && ts[3].v.isInt()) { k = Number(ts[3].v.n); X = X || ts[1].v; }
      else if (ok && ts.length === 6 && ts[1].k === 'id' && ts[2].v === '^' && ts[3].v === '(' && ts[4].k === 'num' && ts[5].v === ')') { k = Number(ts[4].v.n); X = X || ts[1].v; }
      if (k < 0 || (ts[1] && ts[1].v !== X)) fail(`Write the input as p, as in T(p) = …, or name its coefficients, as in T(a + bx + cx^2) = ….`);
      if (k > V.n) fail(`\\(V = ${V.tex}\\) has degree at most ${V.n}, but the input has a term with \\(${X}^{${k}}\\).`);
      if (coef[k]) fail(`There are two terms with \\(${X}^{${k}}\\).`);
      coef[k] = ts[0].v;
      declare(ts[0].v);
    }
    X = X || 'x';
    if (coef.filter(Boolean).length !== V.n + 1) {
      const ex = ['a', 'b', 'c', 'd', 'e'].slice(0, V.n + 1).map((a, k) => (k === 0 ? a : `${a}${k === 1 ? X : `${X}^${k}`}`)).join(' + ');
      fail(`Name every coefficient: for \\(${V.tex}\\), write T(${V.n <= 4 ? ex : `a0 + a1 ${X} + … + a${V.n} ${X}^${V.n}`}) = ….`);
    }
    const tex = coef.map((a, k) => nameTeX(a) + (k === 0 ? '' : k === 1 ? X : `${X}^{${k}}`)).join(' + ');
    return { names, kind: 'coefs', X, bind: c => Object.fromEntries(coef.map((a, k) => [a, num(c[k])])), tex };
  }

  // M_{m×n}: T(A), or T([a, b; c, d])
  const A = toks ? one() : 'A';
  if (A && !(toks && toks[0].v === '[')) {
    declare(A);
    const aliases = letterAliases(A, V.m * V.n, k => `${A.toLowerCase()}${Math.floor(k / V.n) + 1}${k % V.n + 1}`);
    aliases.forEach(a => declare(a, 'alias'));
    const idx = a => { const d = a.slice(1); return (Number(d[0]) - 1) * V.n + Number(d[1]) - 1; };
    return { names, kind: 'matrix', bind: c => ({ [A]: mat(rowsOf(V, c)), ...Object.fromEntries(aliases.map(a => [a, num(c[idx(a)])])) }), tex: nameTeX(A) };
  }
  const l = list();
  if (l && toks[0].v === '[' && l.rows === V.m && l.ids.length === V.m * V.n) {
    l.ids.forEach(id => declare(id));
    return { names, kind: 'entries', bind: c => Object.fromEntries(l.ids.map((id, i) => [id, num(c[i])])), tex: `\\begin{bmatrix}${rowsOf(V, l.ids.map(nameTeX)).map(r => r.join(' & ')).join(' \\\\ ')}\\end{bmatrix}` };
  }
  return fail(`For \\(V = ${V.tex}\\), write T(A) = …, or name the ${V.m * V.n} entries row by row, as in T([a, b; c, d]) = ….`);
}

// ---------------------------------------------------------------- T given by its values on a basis
// "T(1, 1) = (2, 3); T(1, -1) = (0, 1)": the definitions, split at ; (or at a comma before the
// next T( ), outside brackets
function definitions(src) {
  const parts = [];
  let depth = 0, last = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    else if (depth === 0 && (ch === ';' || ch === '\n' || (ch === ',' && /^,\s*[A-Za-z]\s*\(/.test(src.slice(i)) && src.slice(last, i).includes('=')))) {
      parts.push(src.slice(last, i)); last = i + 1;
    }
  }
  parts.push(src.slice(last));
  return parts.map(p => p.trim()).filter(Boolean);
}
// the letters of a polynomial variable may appear in a vector; nothing else may
const concrete = (text, V) => tokenize(text).toks.every(t => t.k !== 'id' || (V.kind === 'P' && /^[xt]$/.test(t.v)));
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'k'];
// the names of the coordinates of a general element of V, and how it is written
function generalNames(V, X, avoidX) {
  if (V.kind === 'R' && avoidX && V.n <= LETTERS.length) return { ns: LETTERS.slice(0, V.n), tex: LETTERS.slice(0, V.n).join(', ') };
  if (V.kind === 'R') {
    const ns = V.n <= 3 ? ['x', 'y', 'z'].slice(0, V.n) : Array.from({ length: V.n }, (_, i) => `x_{${i + 1}}`);
    return { ns, tex: ns.join(', ') };
  }
  const ns = V.dim <= LETTERS.length ? LETTERS.slice(0, V.dim) : Array.from({ length: V.dim }, (_, i) => `a_{${i + 1}}`);
  if (V.kind === 'P') return { ns, tex: ns.map((a, k) => a + (k === 0 ? '' : k === 1 ? X : `${X}^{${k}}`)).join(' + ') };
  return { ns, tex: `\\begin{bmatrix}${rowsOf(V, ns).map(r => r.join(' & ')).join(' \\\\ ')}\\end{bmatrix}` };
}
// Σ c_j name_j, as TeX: 2x - y, \frac{1}{2}a + c, 0
function linearTeX(cs, ns) {
  const ts = [];
  cs.forEach((c, j) => {
    if (c.isZero()) return;
    const neg = c.sign() < 0, a = neg ? c.neg() : c;
    ts.push({ neg, body: `${a.isOne() ? '' : a.toTeX()}${ns[j]}` });
  });
  return ts.length ? ts.map((t, i) => (i === 0 ? (t.neg ? '-' : '') + t.body : `${t.neg ? '-' : '+'} ${t.body}`)).join(' ') : '0';
}
// the formula of the linear map with matrix A (in the standard bases) as TeX: T(x, y) = (x + y, 2x),
// T(a + bx + cx^2) = …, T\left(\begin{bmatrix} a & b \\ c & d \end{bmatrix}\right) = …
export function formulaOf(F, V, W, A, X = 'x') {
  const g = generalNames(V, X, W.kind === 'P');
  const forms = A.map(r => linearTeX(r, g.ns));
  const bracket = t => (/ [+-] /.test(t) ? `(${t})` : t);
  let out;
  if (W.kind === 'R') out = W.n === 1 ? forms[0] : `(${forms.join(', ')})`;
  else if (W.kind === 'P') {
    const ts = [];
    const more = forms.filter(f => f !== '0').length > 1;
    forms.forEach((f, k2) => { if (f === '0') return; const pow = k2 === 0 ? '' : k2 === 1 ? X : `${X}^{${k2}}`; ts.push(k2 === 0 ? (more ? bracket(f) : f) : `${bracket(f)}${pow}`); });
    out = ts.length ? ts.join(' + ').replace(/\+ -/g, '- ') : '0';
  } else out = `\\begin{bmatrix}${rowsOf(W, forms).map(r => r.join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
  const lhs = V.kind === 'M' ? `${F}\\left(${g.tex}\\right)` : `${F}(${g.tex})`;
  return { tex: `${lhs} = ${out}`, g, forms, lhs };
}
function valuesRule(src, V, W) {
  const parts = definitions(src);
  const defs = [];
  for (const part of parts) {
    const m = /^([A-Za-z])\s*\(([\s\S]*)\)\s*=([\s\S]*)$/.exec(part);
    if (!m || m[3].includes('=') || !m[2].trim() || !concrete(m[2], V)) return null;
    defs.push({ F: m[1], arg: m[2].trim(), val: m[3].trim() });
  }
  if (!defs.length) return null;
  const F = defs[0].F;
  if (defs.some(d => d.F !== F)) fail(`Use the same name for the map in every definition, such as ${F}.`);
  const all = defs.map(d => d.arg + ' ' + d.val).join(' ');
  const X = /(^|[^A-Za-z])t([^A-Za-z]|$)/.test(all) && !/(^|[^A-Za-z])x([^A-Za-z]|$)/.test(all) ? 't' : 'x';
  const read = (text, U, what) => {
    const names = U.kind === 'P' || V.kind === 'P' || W.kind === 'P' ? new Set(['x', 't']) : new Set();
    try { return coords(U, evaluate(parse(tokenize(text), names), { x: X1(), t: X1() })); } catch (e) {
      if (!(e instanceof InputError)) throw e;
      return fail(`In “${esc(text)}” (${what}): ${/^(a|an) /.test(e.message) ? `this is ${e.message}` : e.message}.`.replace(/\.\.$/, '.'));
    }
  };
  const vs = defs.map((d, j) => read(definitions(d.arg.replace(/,/g, ';')).length > 1 && V.kind === 'R' ? `(${d.arg})` : d.arg, V, `vector ${j + 1}, which should be in \\(V = ${V.tex}\\)`));
  const ws = defs.map((d, j) => read(d.val, W, `the value of ${F} at vector ${j + 1}, which should be in \\(W = ${W.tex}\\)`));
  const n = V.dim, k = defs.length;
  const B = Array.from({ length: n }, (_, i) => vs.map(v => v[i]));        // columns: the vectors
  const inv = k === n ? matInverse(B) : null;
  if (!inv || !inv.invertible) {
    const why = k < n ? `${k} vector${k === 1 ? '' : 's'}, but \\(\\dim ${V.tex} = ${n}\\)` : k > n ? `${k} vectors, more than \\(\\dim ${V.tex} = ${n}\\)` : 'vectors that are linearly dependent';
    fail(`${F} is given on ${why}. A linear map is fixed by its values on a <b>basis</b>, so give ${F} at ${n} linearly independent vectors.`);
  }
  const Wm = Array.from({ length: W.dim }, (_, i) => ws.map(w => w[i]));
  const A = Wm.map(r => inv.inv[0].map((_, j) => r.reduce((s, x, t) => s.add(x.mul(inv.inv[t][j])), Q.ZERO)));
  const { tex, g } = formulaOf(F, V, W, A, X);
  const elTeX = (U, c) => (U.kind === 'R' ? (U.n === 1 ? c[0].toTeX() : `(${c.map(v => v.toTeX()).join(', ')})`) : texCoords(U, c, X));
  const make = c => (W.kind === 'R' ? vec(c) : W.kind === 'P' ? { t: 'p', c: trim(c) } : mat(rowsOf(W, c)));
  return {
    F, X, V, W, pattern: { kind: 'values' },
    tex,
    given: defs.map((d, j) => `${V.kind === 'R' ? `${F}${V.n === 1 ? `(${elTeX(V, vs[j])})` : elTeX(V, vs[j])}` : applyTeX(F, V, texCoords(V, vs[j], X))} = ${elTeX(W, ws[j])}`),
    values: { vs, ws, B, Binv: inv.inv, steps: inv.steps, Wm, A, general: g },
    apply: c => make(A.map(r => r.reduce((s, x, j) => s.add(x.mul(c[j])), Q.ZERO))),
  };
}

// ---------------------------------------------------------------- a linear map T : V → W
export function parseRule(text, V, W) {
  const src = String(text || '').trim();
  if (!src) fail('Type the rule for T, such as T(p) = p\' + x p.');
  const byValues = valuesRule(src, V, W);
  if (byValues) return byValues;
  let F = 'T', lhs = null, body = src;
  const eq = src.indexOf('=');
  if (eq >= 0) {
    if (src.indexOf('=', eq + 1) >= 0) fail('Use only one “=”.');
    const left = src.slice(0, eq).trim();
    const m = /^([A-Za-z])\s*\(([\s\S]*)\)$/.exec(left);
    if (!m) fail(`The left-hand side should look like T(${V.kind === 'R' ? 'x1, x2' : V.kind === 'P' ? 'p' : 'A'}), not “${esc(left)}”.`);
    F = m[1]; lhs = m[2]; body = src.slice(eq + 1);
  }
  if (!body.trim()) fail('The right-hand side of the rule is empty.');
  const pat = pattern(lhs, V);
  const T = tokenize(body);
  // the variable of the polynomials: x, or t if that is what the rule uses
  let X = null;
  if (V.kind === 'P' || W.kind === 'P') {
    // a letter counts when its whole word is made of known letters (so not the t of "det")
    const ok = l => pat.names.has(l) || l === 'x' || l === 't';
    const used = new Set(T.toks.filter(t => t.k === 'id' && [...t.word.replace(/[\d_{}]/g, '')].every(ok)).map(t => t.v));
    const free = ['x', 't'].filter(v => !pat.names.has(v));
    X = pat.X || (free.includes('t') && used.has('t') && !(free.includes('x') && used.has('x')) ? 't' : free[0]);
    if (!X) fail('Keep x (or t) for the variable of the polynomials, and use other letters for the names.');
  }
  const names = new Set([...pat.names.keys(), ...(X ? [X] : [])]);
  const main = [...pat.names].filter(([, v]) => v.kind === 'main').map(([k]) => k);
  const known = [...main, ...(X ? [X] : [])].map(n => `<b>${esc(n)}</b>`).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const apps = new Set(pat.kind === 'poly' ? [pat.name] : []);
  const ast = parse(T, names, apps, known);
  return {
    F, X, V, W, pattern: pat,
    tex: `${pat.kind === 'entries' ? `${F}\\left(${pat.tex}\\right)` : `${F}(${pat.tex})`} = ${texAST(ast, { X, apps, at: null })}`,
    apply: c => evaluate(ast, { ...pat.bind(c), ...(X ? { [X]: X1() } : {}) }),
  };
}

// T(v) as coordinates in the standard basis of W; why: a message when T(v) is not in W
export function image(rule, c, vTeX) {
  const { F, V, W, X } = rule;
  let val;
  try { val = rule.apply(c); } catch (e) { if (e instanceof InputError) fail(`${e.message} (This is in \\(${applyTeX(F, V, vTeX)}\\).)`); throw e; }
  try { return coords(W, val); } catch (e) {
    if (!(e instanceof InputError)) throw e;
    return fail(`\\(${applyTeX(F, V, vTeX)} = ${valueTeX(val, X || 'x')}\\) is ${e.message}, so it is not in \\(W = ${W.tex}\\).`);
  }
}

// null if T looks linear; otherwise a message showing where linearity fails. T is checked on the
// standard basis: T(0) = 0, T(e_i + e_j) = T(e_i) + T(e_j), and T(Σ c_j e_j) = Σ c_j T(e_j).
export function linearityProblem(rule) {
  const { F, V, W } = rule, X = rule.X || 'x', n = V.dim;
  const E = stdBasis(V, X);
  const T = c => image(rule, c, texCoords(V, c, X));
  const same = (a, b) => a.every((v, i) => v.sub(b[i]).isZero());
  const sum = (a, b) => a.map((v, i) => v.add(b[i]));
  const w = c => texCoords(W, c, X), v = c => texCoords(V, c, X);
  const TE = E.map(e => T(e.c));                // first, so that a value not in W is reported at a basis vector
  const z = T(zeros(n));
  if (!z.every(x => x.isZero())) return `<b>${F} is not linear</b>: \\(${F}(0) = ${w(z)}\\), but a linear map sends 0 to 0.`;
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
    const u = E[i].c, x = E[j].c, lhs = T(sum(u, x)), rhs = sum(TE[i], TE[j]);
    if (!same(lhs, rhs)) return `<b>${F} is not linear</b>: with \\(u = ${v(u)}\\) and \\(v = ${v(x)}\\), \\(${F}(u + v) = ${w(lhs)}\\), but \\(${F}(u) + ${F}(v) = ${w(rhs)}\\).`;
  }
  const k = [2, -3, 5, -1, 4, -6, 3, -2, 7].slice(0, n).map(Q.int);
  const u = k.reduce((s, kj, j) => s.map((x, i) => x.add(kj.mul(E[j].c[i]))), zeros(n));
  const lhs = T(u), rhs = k.reduce((s, kj, j) => s.map((x, i) => x.add(kj.mul(TE[j][i]))), zeros(W.dim));
  if (!same(lhs, rhs)) return `<b>${F} is not linear</b>: \\(${F}\\left(${v(u)}\\right) = ${w(lhs)}\\), which is not the same combination of \\(${E.map(e => `${F}(${e.name})`).join(', ')}\\).`;
  return null;
}

// ---------------------------------------------------------------- lists of vectors: a basis
// One vector per line, or several on a line separated by commas: (1, 2, 3) or 1 2 3 in ℝⁿ;
// 1 + x in ℙₙ; [1, 0; 0, 1] in M_{m×n}. Returns [{ c, tex, text }].
export function parseVectors(text, V, X = 'x', label = 'Vector') {
  const out = [];
  const lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean)
    .map(l => (l.startsWith('{') && l.endsWith('}') ? l.slice(1, -1).trim() : l)).filter(Boolean);
  const split = line => {            // at commas outside brackets
    const parts = [];
    let depth = 0, last = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
      else if (ch === ',' && depth === 0) { parts.push(line.slice(last, i)); last = i + 1; }
    }
    parts.push(line.slice(last));
    return parts.map(p => p.trim()).filter(Boolean);
  };
  const names = V.kind === 'P' ? new Set(['x', 't']) : new Set();
  const env = { x: X1(), t: X1() };
  lines.forEach(line => {
    let items = split(line);
    const bracketed = items.every(p => /^[([]/.test(p) && /[)\]]$/.test(p));
    if (V.kind === 'R' && !bracketed) items = [`[${line}]`];               // 1 2 3, or 1, 2, 3
    else if (V.kind === 'M' && !/[[\]]/.test(line)) items = [`[${line}]`];  // 1 2; 3 4
    items.forEach(item => {
      const k = out.length + 1;
      let c;
      try { c = coords(V, evaluate(parse(tokenize(item), names), env)); } catch (e) {
        if (!(e instanceof InputError)) throw e;
        fail(`${label} ${k} (“${esc(item)}”): ${/^(a|an) /.test(e.message) ? `this is ${e.message}` : e.message}.`.replace(/\.\.$/, '.'));
      }
      out.push({ c, tex: texCoords(V, c, X), text: item });
    });
  });
  return out;
}
