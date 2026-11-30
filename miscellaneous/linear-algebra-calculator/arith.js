/*
 * The "Arithmetic" tab of the linear algebra calculator: matrices A, B and C, and an expression in
 * them such as AB - BA, (A + B)^2, A^T B, A^-1 B, A^2 - 4A + 3I or det(AB), worked out with every
 * step (each entry of a product as a sum of products). The expression is read by the formula reader
 * of spaces.js; the arithmetic is exact (la-core.js). Each operation returns { html, tex }.
 */
import * as L from './la-core.js';
import * as S from './spaces.js';
import { esc, showSteps, disp, stepsHTML, block, details, cofactorDetSteps, typeset, NARROW } from './show.js';

const $ = id => document.getElementById(id);
const R = String.raw;
const { Q } = L;
const fail = html => { throw new S.InputError(html); };
const mat = L.texMatrix;
const NAMES = ['A', 'B', 'C'];
const MAX = 8;
const WORK = 16;            // the entries of a sum or product are written out up to this many

const EXAMPLES = {
  commute: { label: 'AB and BA are different', A: '1 2\n3 4', B: '0 1\n1 0', C: '', e: 'AB - BA' },
  square: { label: '(A + B)² is not A² + 2AB + B²', A: '1 2\n3 4', B: '0 1\n1 0', C: '', e: '(A + B)^2 - (A^2 + 2AB + B^2)' },
  transpose: { label: '(AB)ᵀ = BᵀAᵀ', A: '1 2 0\n0 1 -1', B: '2 1\n1 0\n-1 3', C: '', e: '(AB)^T - B^T A^T' },
  solve: { label: 'Solve AX = B: X = A⁻¹B', A: '2 1\n5 3', B: '1 0 2\n4 1 -1', C: '', e: 'A^-1 B' },
  poly: { label: 'A polynomial in A: A² − 4A + 3I', A: '2 1\n1 2', B: '', C: '', e: 'A^2 - 4A + 3I' },
  gram: { label: 'AᵀA for a 3 × 2 matrix', A: '1 0\n1 1\n1 2', B: '', C: '', e: 'A^T A' },
  det: { label: 'det(AB) = det A · det B', A: '1 2\n3 4', B: '2 0\n1 5', C: '', e: 'det(AB) - det(A) det(B)' },
  three: { label: 'A(B + C) = AB + AC', A: '1 2\n0 1', B: '1 0\n2 1', C: '0 1\n1 0', e: 'A(B + C) - (AB + AC)' },
};

// ---------------------------------------------------------------- values
// a number { k: 's', q }, a matrix { k: 'm', M }, or c I with the size not known yet { k: 'I', c }
const num = q => ({ k: 's', q });
const matV = M => ({ k: 'm', M });
const size = M => R`${M.length} \times ${M[0].length}`;
const ident = (n, c = Q.ONE) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? c : Q.ZERO)));
const valTeX = v => (v.k === 's' ? v.q.toTeX() : v.k === 'm' ? mat(v.M) : v.c.isOne() ? 'I' : v.c.neg().isOne() ? '-I' : `${v.c.toTeX()}I`);
// a number inside a sum or product: 3, (-3), \frac{1}{2}
const fac = q => (q.sign() < 0 ? `(${q.toTeX()})` : q.toTeX());
const scaleM = (M, c) => M.map(r => r.map(v => v.mul(c)));

// ---------------------------------------------------------------- the expression as TeX
const atomic = n => ['name', 'paren', 'mat', 'tuple', 'fn'].includes(n.k) || (n.k === 'num' && n.v.isInt() && n.v.sign() >= 0);
function tx(n) {
  const base = a => (atomic(a) ? tx(a) : `(${tx(a)})`);
  switch (n.k) {
    case 'num': return n.v.toTeX();
    case 'name': return n.id;
    case 'paren': return `(${tx(n.a)})`;
    case 'neg': return `-${n.a.k === 'add' ? `(${tx(n.a)})` : tx(n.a)}`;
    case 'add': return `${tx(n.a)} ${n.op} ${n.b.k === 'neg' ? `(${tx(n.b)})` : tx(n.b)}`;
    case 'mul': {
      const a = n.a.k === 'add' ? `(${tx(n.a)})` : tx(n.a), b = n.b.k === 'add' || n.b.k === 'neg' ? `(${tx(n.b)})` : tx(n.b);
      return /[0-9}]$/.test(a) && /^[0-9]/.test(b) ? `${a} \\cdot ${b}` : `${a} ${b}`;
    }
    case 'div': return `\\frac{${n.a.k === 'paren' ? tx(n.a.a) : tx(n.a)}}{${n.b.k === 'paren' ? tx(n.b.a) : tx(n.b)}}`;
    case 'pow': return `${base(n.a)}^{${n.e}}`;
    case 'transpose': case 'prime': return `${base(n.a)}^{T}`;
    case 'fn': {
      const a = n.args[0];
      if (n.name === 'det') return `\\det(${tx(a)})`;
      if (n.name === 'inv') return `${base(a)}^{-1}`;
      if (n.name === 'transpose') return `${base(a)}^{T}`;
      return `\\operatorname{${n.name}}(${tx(a)})`;
    }
    case 'tuple': return R`\begin{bmatrix}${n.items.map(tx).join(R` \\ `)}\end{bmatrix}`;
    case 'mat': return R`\begin{bmatrix}${n.rows.map(r => r.map(tx).join(' & ')).join(R` \\ `)}\end{bmatrix}`;
    default: return '?';
  }
}

// ---------------------------------------------------------------- evaluation, with steps
// a step: { lhs, work (TeX or ''), res (TeX), more (HTML shown under it) }
function evaluate(root, mats) {
  const steps = [], seen = new Set();
  const step = (node, work, v, more = '', moreTeX = '') => {
    const lhs = tx(node);
    if (seen.has(lhs)) return;
    seen.add(lhs);
    steps.push({ lhs, work, res: valTeX(v), more, moreTeX });
  };
  const named = n => R`\(${tx(n)}\)`;
  function resolveI(v, n) { return v.k === 'I' ? matV(ident(n, v.c)) : v; }

  function add(node, a, b) {
    const minus = node.op === '-';
    if (a.k === 's' && b.k === 's') return num(minus ? a.q.sub(b.q) : a.q.add(b.q));
    if (a.k === 'I' && b.k === 'I') return { k: 'I', c: minus ? a.c.sub(b.c) : a.c.add(b.c) };
    if (a.k === 's' || b.k === 's') fail(`In ${named(node)}: a number and a matrix can’t be added. For a multiple of the identity, write it with I, such as 3I.`);
    if (a.k === 'I' || b.k === 'I') {
      const M = (a.k === 'm' ? a : b).M;
      if (M.length !== M[0].length) fail(`In ${named(node)}: I can only be added to a square matrix, and this one is \\(${size(M)}\\).`);
      a = resolveI(a, M.length); b = resolveI(b, M.length);
    }
    const A = a.M, B = b.M;
    if (A.length !== B.length || A[0].length !== B[0].length) fail(`In ${named(node)}: the matrices are \\(${size(A)}\\) and \\(${size(B)}\\). Only matrices of the same size can be added or subtracted.`);
    const res = A.map((r, i) => r.map((x, j) => (minus ? x.sub(B[i][j]) : x.add(B[i][j]))));
    const work = A.length * A[0].length <= WORK ? R`\begin{bmatrix}${A.map((r, i) => r.map((x, j) => `${x.toTeX()} ${node.op} ${fac(B[i][j])}`).join(' & ')).join(R` \\ `)}\end{bmatrix}` : '';
    return { v: matV(res), work };
  }
  function product(node, a, b) {
    if (a.k === 's' && b.k === 's') return { v: num(a.q.mul(b.q)) };
    if (a.k === 's' || b.k === 's') {
      const [c, x] = a.k === 's' ? [a.q, b] : [b.q, a];
      return { v: x.k === 'I' ? { k: 'I', c: x.c.mul(c) } : matV(scaleM(x.M, c)) };
    }
    if (a.k === 'I' && b.k === 'I') return { v: { k: 'I', c: a.c.mul(b.c) } };
    if (a.k === 'I') return { v: matV(scaleM(b.M, a.c)) };
    if (b.k === 'I') return { v: matV(scaleM(a.M, b.c)) };
    const A = a.M, B = b.M;
    if (A[0].length !== B.length) {
      fail(`In ${named(node)}: the first matrix is \\(${size(A)}\\) and the second is \\(${size(B)}\\). A product needs as many columns in the first as rows in the second (here ${A[0].length} and ${B.length}).`);
    }
    const P = A.map(r => B[0].map((_, j) => r.reduce((s, x, k) => s.add(x.mul(B[k][j])), Q.ZERO)));
    const small = B.length <= 4 && P.length * P[0].length <= WORK;
    const work = small ? R`\begin{bmatrix}${A.map(r => B[0].map((_, j) => r.map((x, k) => `${fac(x)} \\cdot ${fac(B[k][j])}`).join(' + ')).join(' & ')).join(R` \\ `)}\end{bmatrix}` : '';
    return { v: matV(P), work };
  }
  function square(node, v, what) {
    if (v.k === 'm' && v.M.length !== v.M[0].length) fail(`${what} needs a square matrix, but ${named(node)} is \\(${size(v.M)}\\).`);
  }
  function inverse(node, v) {          // node: what is inverted
    if (v.k === 's') { if (v.q.isZero()) fail(`In ${named(node)}: division by zero.`); return num(v.q.inv()); }
    if (v.k === 'I') { if (v.c.isZero()) fail('0I is not invertible.'); return { k: 'I', c: v.c.inv() }; }
    square(node, v, 'An inverse');
    const n = v.M.length, r = L.inverse(v.M), aug = v.M.map((row, i) => [...row, ...ident(n)[i]]);
    const how = details(R`Row reduce \([\,${tx(node)} \mid I\,]\)`, disp(mat(aug, n)) + stepsHTML(r.steps, aug, n), false);
    if (!r.invertible) fail(`\\(${tx(node)} = ${mat(v.M)}\\) is not invertible: its rank is ${r.rank} &lt; ${n} (equivalently, its determinant is 0).`);
    return { v: matV(r.inv), more: how };
  }

  function ev(node) {
    switch (node.k) {
      case 'num': return num(node.v);
      case 'name': {
        if (node.id === 'I') return { k: 'I', c: Q.ONE };
        if (!mats[node.id]) fail(`\\(${node.id}\\) is empty: type it in its box.`);
        return matV(mats[node.id]);
      }
      case 'paren': return ev(node.a);
      case 'neg': {
        const a = ev(node.a);
        return a.k === 's' ? num(a.q.neg()) : a.k === 'I' ? { k: 'I', c: a.c.neg() } : matV(scaleM(a.M, Q.ONE.neg()));
      }
      case 'add': {
        const a = ev(node.a), b = ev(node.b);
        const r = add(node, a, b);
        if (r.k) return r;                                   // numbers, or multiples of I
        step(node, r.work, r.v);
        return r.v;
      }
      case 'mul': {
        const a = ev(node.a), b = ev(node.b);
        const r = product(node, a, b);
        if (r.v.k === 'm' && (a.k !== 's' || node.a.k !== 'num' || r.work)) step(node, r.work || '', r.v);
        else if (r.v.k === 'm') step(node, '', r.v);
        return r.v;
      }
      case 'div': {
        const a = ev(node.a), b = ev(node.b);
        if (b.k !== 's') fail(`In ${named(node)}: you can divide only by a number. For a matrix, multiply by its inverse, as in A^-1 B.`);
        if (b.q.isZero()) fail(`In ${named(node)}: division by zero.`);
        const r = product(node, a, num(b.q.inv())).v;
        if (r.k === 'm') step(node, '', r);
        return r;
      }
      case 'pow': {
        const a = ev(node.a);
        let e = node.e;
        if (a.k === 's') { if (e < 0 && a.q.isZero()) fail('Division by zero.'); let r = Q.ONE; const b = e < 0 ? a.q.inv() : a.q; for (let k = 0; k < Math.abs(e); k++) r = r.mul(b); return num(r); }
        if (a.k === 'I') { let c = Q.ONE; const b = e < 0 ? a.c.inv() : a.c; for (let k = 0; k < Math.abs(e); k++) c = c.mul(b); return { k: 'I', c }; }
        square(node.a, a, 'A power');
        if (Math.abs(e) > 40) fail('That power is too large.');
        const n = a.M.length, B = tx(node.a), b = atomic(node.a) ? B : `(${B})`;
        let base = a, more = '';
        if (e < 0) {
          const r = inverse(node.a, a);
          base = r.v; more = r.more;
          const inv = { k: 'fn', name: 'inv', args: [node.a] };
          step(inv, '', base, more);
          e = -e;
          if (e === 1) return base;
        }
        if (e === 0) { step(node, '', matV(ident(n))); return matV(ident(n)); }
        const bb = node.e < 0 ? `${b}^{-1}` : b;
        let P = base.M;
        for (let k = 2; k <= e; k++) {
          P = L.matMul(P, base.M);
          if (k <= 5 || k === e) {
            const lhs = { k: 'pow', a: node.a, e: node.e < 0 ? -k : k };
            const work = k === 2 ? `${bb}\\,${bb}` : `${node.e < 0 ? `${b}^{-${k - 1}}` : `${b}^{${k - 1}}`}\\,${bb}`;
            step(lhs, work, matV(P));
          }
        }
        return matV(P);
      }
      case 'transpose': case 'prime': {
        const a = ev(node.a);
        if (a.k !== 'm') return a;
        const r = matV(L.transpose(a.M));
        step(node, '', r);
        return r;
      }
      case 'fn': {
        const x = node.args[0], a = ev(x);
        if (node.name === 'int') fail('int is for polynomials; it has no meaning here.');
        if (node.name === 'transpose') { if (a.k !== 'm') return a; const r = matV(L.transpose(a.M)); step(node, '', r); return r; }
        if (node.name === 'inv') { const r = inverse(x, a); if (r.k) return r; step(node, '', r.v, r.more); return r.v; }
        if (a.k === 's') return node.name === 'rank' ? num(a.q.isZero() ? Q.ZERO : Q.ONE) : node.name === 'adj' ? num(Q.ONE) : a;
        if (a.k === 'I') fail(`Write ${node.name}(I) with a size: I alone has none here.`);
        const M = a.M, n = M.length;
        if (node.name === 'rank') { const r = num(Q.int(L.rank(M).rank)); step(node, '', r); return r; }
        square(x, a, node.name === 'tr' ? 'The trace' : node.name === 'det' ? 'A determinant' : 'The adjugate');
        if (node.name === 'tr') { const r = num(M.reduce((s, row, i) => s.add(row[i]), Q.ZERO)); step(node, M.map((row, i) => fac(row[i])).join(' + '), r); return r; }
        if (node.name === 'adj') { const r = matV(L.adjugate(M)); step(node, '', r, '<p class="tl-muted">The transpose of the matrix of cofactors; “Adjugate” on the Matrix tab shows each cofactor.</p>'); return r; }
        const d = L.determinant(M).det, r = num(d);
        const name = atomic(x) && x.k === 'name' ? tx(x) : `(${tx(x)})`;
        const how = n >= 2 && n <= 4 ? cofactorDetSteps(M, name) : null;
        step(node, R`\begin{vmatrix}${M.map(row => row.map(v => v.toTeX()).join(' & ')).join(R` \\ `)}\end{vmatrix}`, r, how ? details('By cofactor expansion', how.html, false) : '');
        return r;
      }
      case 'tuple': return matV(node.items.map(it => { const v = ev(it); if (v.k !== 's') fail('The entries of ( , ) must be numbers.'); return [v.q]; }));
      case 'mat': {
        const rows = node.rows.map(r => r.map(e => { const v = ev(e); if (v.k !== 's') fail('The entries of [ ] must be numbers.'); return v.q; }));
        return matV(rows);
      }
      case 'app': return fail(`${named(node.f)} is a matrix, not a function.`);
      default: return fail('Something went wrong.');
    }
  }
  const v = ev(root);
  if (v.k === 'I') fail('The answer is a multiple of I, but its size is not known. Add or multiply it with a matrix, such as A - 2I.');
  return { v, steps };
}

// ---------------------------------------------------------------- reading the inputs
let st = { error: 'Not read yet.' };
function read() {
  try {
    const mats = {};
    NAMES.forEach(nm => {
      const text = $(`ar-${nm.toLowerCase()}`).value;
      if (!text.trim()) return;
      let p;
      try { p = L.parseMatrix(text); } catch (e) { fail(`${nm}: ${esc(e.message)}`); }
      if (p.bar >= 0) fail(`${nm}: leave out “|” here.`);
      if (p.M.length > MAX || p.M[0].length > MAX) fail(`${nm}: please use at most ${MAX} rows and ${MAX} columns.`);
      mats[nm] = p.M;
    });
    const src = $('ar-expr').value.trim();
    if (!src) fail('Type an expression, such as AB - BA.');
    const ast = S.parse(S.tokenize(src), new Set([...NAMES, 'I']), new Set(), '<b>A</b>, <b>B</b>, <b>C</b> and <b>I</b> (the identity)');
    st = { mats, ast, error: null };
    const given = NAMES.filter(nm => mats[nm]);
    $('ar-status').textContent = given.map(nm => `${nm} is ${mats[nm].length} × ${mats[nm][0].length}`).join(', ') || 'No matrices yet';
    $('ar-status').dataset.kind = 'ok';
    $('ar-preview').innerHTML = (given.length ? disp(given.map(nm => R`${nm} = ${mat(mats[nm])}`).join(R`, \quad `)) : '') + disp(tx(ast));
  } catch (e) {
    if (!(e instanceof S.InputError)) console.error(e);
    st = { error: e instanceof S.InputError ? e.message : esc(e.message || e) };
    $('ar-status').innerHTML = st.error;
    $('ar-status').dataset.kind = 'error';
    $('ar-preview').innerHTML = '';
  }
  $('ar-eval').disabled = !!st.error;
  typeset($('ar-status'));
  typeset($('ar-preview'));
}

// ---------------------------------------------------------------- the operation
function opEval() {
  if (st.error) fail(st.error);
  const { v, steps } = evaluate(st.ast, st.mats);
  const lhs = tx(st.ast);
  const shape = v.k === 'm' ? `<p class="tl-muted">A \\(${size(v.M)}\\) matrix${v.M.every(r => r.every(x => x.isZero())) ? ': the zero matrix' : ''}.</p>` : '';
  const narrow = NARROW.matches;          // a phone: each = on a row of its own
  const rows = (l, parts) => (narrow ? R`\begin{aligned} ${l.length > 24 ? R`&${l} \\ ` : l} ${parts.map(p => `&= ${p}`).join(R` \\ `)} \end{aligned}` : `${l} = ${parts.join(' = ')}`);
  let html = block('Result', disp(rows(lhs, [valTeX(v)])) + shape);
  const line = s => `${s.lhs} = ${s.work ? `${s.work} = ` : ''}${s.res}`;
  const shown = s => rows(s.lhs, s.work ? [s.work, s.res] : [s.res]);
  if (showSteps() && steps.length && !(steps.length === 1 && !steps[0].work && !steps[0].more)) {
    html += block('Steps', `<ol class="la-steps">${steps.map(s => `<li>${disp(shown(s))}${s.more || ''}</li>`).join('')}</ol>`);
  }
  return { html, tex: ['% ' + lhs.replace(/\s+/g, ' '), ...steps.map(s => R`\[ ${line(s)} \]`), ...(steps.length && steps[steps.length - 1].lhs === lhs ? [] : [R`\[ ${lhs} = ${valTeX(v)} \]`])] };
}

export const AR_OPS = { 'ar-eval': opEval };
export const AR_TITLES = { 'ar-eval': 'Matrix arithmetic' };

// ---------------------------------------------------------------- setting up the tab
function load(e) {
  $('ar-a').value = e.A || '';
  $('ar-b').value = e.B || '';
  $('ar-c').value = e.C || '';
  $('ar-expr').value = e.e;
}
export function initArith() {
  $('ar-example').insertAdjacentHTML('beforeend', Object.entries(EXAMPLES).map(([k, e]) => `<option value="${k}">${esc(e.label)}</option>`).join(''));
  load(EXAMPLES.commute);
  let t;
  const panel = $('la-panel-arith');
  panel.addEventListener('input', e => { if (e.target.matches('textarea, input[type="text"]')) { clearTimeout(t); t = setTimeout(read, 250); } });
  $('ar-example').addEventListener('change', e => { const x = EXAMPLES[e.target.value]; if (x) { load(x); read(); } e.target.value = ''; });
  // the quick expressions: fill in the box and work it out
  panel.querySelectorAll('[data-expr]').forEach(b => b.addEventListener('click', () => {
    $('ar-expr').value = b.dataset.expr;
    clearTimeout(t);
    read();
    if (!st.error) $('ar-eval').click();
  }));
  $('ar-expr').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(t); read(); if (!st.error) $('ar-eval').click(); } });
  read();
}
