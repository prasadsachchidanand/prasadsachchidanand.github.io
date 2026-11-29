/*
 * Showing results in the linear algebra calculator: displays, step lists, collapsible blocks, and
 * det(A − λI) by cofactor expansion. Used by calculator.js (matrices) and maps.js (linear maps and
 * change of basis).
 */
import * as L from './la-core.js';

export const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// "Show the steps": one box on each tab, always ticked alike
export const showSteps = () => { const b = document.querySelector('.la-steps-box'); return !b || b.checked; };
export const NARROW = window.matchMedia('(max-width: 640px)');    // a phone: the displays are laid out narrower

export const disp = t => `\\[ ${t} \\]`;
export function stepsHTML(steps, start, bar) {
  if (!steps.length) return '<p class="tl-muted">No row operations are needed.</p>';
  return `<ol class="la-steps">${steps.map(s => `<li>${disp(`\\xrightarrow{\\;${s.op}\\;} ${L.texMatrix(s.M, bar)}`)}</li>`).join('')}</ol>`;
}
export function stepsTeX(steps, start, bar) {
  const lines = [`${L.texMatrix(start, bar)}`];
  steps.forEach(s => lines.push(`&\\xrightarrow{${s.op}} ${L.texMatrix(s.M, bar)}`));
  return `\\begin{align*}\n  ${lines.map((l, i) => (i === 0 ? '&' + l : l)).join(' \\\\\n  ')}\n\\end{align*}`;
}
export function block(title, html) { return `<section class="la-block"><h3>${esc(title)}</h3>${html}</section>`; }
export function details(summary, html, open) { return `<details class="la-details"${open ? ' open' : ''}><summary>${summary}</summary>${html}</details>`; }   // summary: HTML
export const boxedPivots = (M, pivots) => M.map((r, i) => r.map((v, j) => (pivots.some(([pr, pc]) => pr === i && pc === j) ? { toTeX: () => `\\boxed{${v.toTeX()}}` } : v)));
export const vecList = vs => vs.map(v => L.texVector(v)).join(',\\; ');

// clear denominators of a vector (any nonzero multiple of a basis vector is fine)
export function integerMultiple(v) {
  if (!v.every(x => x instanceof L.Q)) return null;
  const lcm = v.reduce((l, x) => { const g = (a, b) => (b ? g(b, a % b) : a); return (l * x.d) / g(l, x.d); }, 1n);
  return lcm === 1n ? null : v.map(x => x.mul(new L.Q(lcm)));
}
// eigenvectors with the fractions cleared (any nonzero multiple of an eigenvector is one too)
export function cleared(v) {
  const g = (a, b) => (b ? g(b, a % b) : (a < 0n ? -a : a));
  const dens = [];
  v.forEach(x => { if (x instanceof L.Q) dens.push(x.d); else { dens.push(x.x.d, x.y.d); } });
  const lcm = dens.reduce((l, d) => (l * d) / g(l, d), 1n);
  let w = v.map(x => x.mul(x instanceof L.Q ? new L.Q(lcm) : new L.QS(new L.Q(lcm), L.Q.ZERO, x.d)));
  if (w.every(x => x instanceof L.Q)) {
    const k = w.reduce((a, x) => g(a, x.n), 0n);
    if (k > 1n) w = w.map(x => x.div(new L.Q(k)));
  }
  return w;
}

// eigenvalue as TeX, exact or approximate
export const lamTeX = v => (v.exact ? v.value.toTeX() : L.texApprox(v.approx).replace('\\approx ', ''));
export function factoredTeX(ev) {
  const n = ev.n, parts = [];
  ev.factors.forEach(f => {
    let base;
    if (f.kind === 'linear') {
      const r = f.root;
      base = r.isZero() ? '\\lambda' : `(\\lambda ${r.sign() < 0 ? '+' : '-'} ${(r.sign() < 0 ? r.neg() : r).toTeX()})`;
    } else base = `(${L.texPoly(f.kind === 'quadratic' ? [f.c, f.b, L.Q.ONE] : f.poly)})`;
    parts.push(f.mult > 1 ? `${base}^{${f.mult}}` : base);
  });
  return (n % 2 ? '-' : '') + parts.join('');
}

// ---------------------------------------------------------------- det(A − λI) by cofactor expansion, with steps
// The steps are a list of parts, shown as HTML and copied as LaTeX:
// { p: text } | { note: text } | { m: rows of an aligned display } | { summary, open, parts }.
// Texts use only \( \) for maths, so the same string is valid HTML and LaTeX.
const LAM = '\\lambda';
const SHOWN = 40;           // at most this many determinants of size ≥ 3 are expanded on the page
const isConst = p => p.length === 1;
function monos(p) {         // the terms of a polynomial, highest power first
  const out = [];
  for (let k = p.length - 1; k >= 0; k--) {
    if (p[k].isZero()) continue;
    const neg = p[k].sign() < 0, a = neg ? p[k].neg() : p[k];
    out.push({ neg, body: (k > 0 && a.isOne() ? '' : a.toTeX()) + (k === 0 ? '' : k === 1 ? LAM : `${LAM}^{${k}}`) });
  }
  return out;
}
const joinMonos = (ms, lead) => (ms.length ? ms.map((t, i) => (i === 0 && !lead ? (t.neg ? '-' : '') : (t.neg ? '- ' : '+ ')) + t.body).join(' ') : '0');
const polyTeX = p => joinMonos(monos(p));
// an entry of A − λI, constant term first: 4 - \lambda, -\lambda, \frac{1}{2}
function entryTeX(p) {
  if (isConst(p)) return p[0].toTeX();
  const [c, a] = p, neg = a.sign() < 0, abs = neg ? a.neg() : a;
  const l = (abs.isOne() ? '' : abs.toTeX()) + LAM;
  return c.isZero() ? (neg ? '-' : '') + l : `${c.toTeX()} ${neg ? '-' : '+'} ${l}`;
}
const paren = t => (t.startsWith('-') || / [+-] /.test(t) ? (t.includes('\\frac') ? `\\left(${t}\\right)` : `(${t})`) : t);
// a product, constants first: 2(8 - \lambda), (1 - \lambda)(8 - \lambda), 6 \cdot (-1)
function mulTeX(fs) {       // fs: [{ tex, c }], c: is it a constant
  let xs = [...fs.filter(f => f.c), ...fs.filter(f => !f.c)];
  if (xs.some(f => !f.c)) xs = xs.filter(f => f.tex !== '1');        // 1(8 - \lambda) is (8 - \lambda); 1 \cdot 1 stays
  return xs.reduce((s, f, i) => (i === 0 ? f.tex : s + (xs[i - 1].c && f.c ? ' \\cdot ' : '') + f.tex), '');
}
const entryF = p => ({ tex: paren(entryTeX(p)), c: isConst(p) });
const valueF = p => (isConst(p) ? { tex: paren(polyTeX(p)), c: true } : { tex: `(${polyTeX(p)})`, c: false });
const vmat = B => `\\begin{vmatrix}${B.map(r => r.map(entryTeX).join(' & ')).join(' \\\\ ')}\\end{vmatrix}`;
// ad - bc, leaving out a product with a zero factor
function twoTeX(B) {
  const ad = L.zeroP(B[0][0]) || L.zeroP(B[1][1]) ? '' : mulTeX([entryF(B[0][0]), entryF(B[1][1])]);
  const bc = L.zeroP(B[0][1]) || L.zeroP(B[1][0]) ? '' : mulTeX([entryF(B[0][1]), entryF(B[1][0])]);
  return ad && bc ? `${ad} - ${bc}` : ad || (bc ? `-${bc}` : '0');
}
// (−1)^{i+j} b_ij as written: (4 - \lambda), - (-1), + 6, - (an entry 1 is left out)
function coefTeX(t, first) {
  const sgn = t.sign < 0 ? '- ' : first ? '' : '+ ';
  return sgn + (isConst(t.entry) && t.entry[0].isOne() ? '' : paren(entryTeX(t.entry)));
}
// the same term with the minor's value put in, sign and constant entry combined: 6(2\lambda - 4)
function valueTermTeX(t, first) {
  const fs = [valueF(t.sub.value)];
  let neg = t.sign < 0;
  if (isConst(t.entry)) {
    const c = t.entry[0].mul(L.Q.int(t.sign));
    neg = c.sign() < 0;
    fs.unshift({ tex: (neg ? c.neg() : c).toTeX(), c: true });
  } else fs.unshift(entryF(t.entry));
  return (neg ? '- ' : first ? '' : '+ ') + mulTeX(fs);
}
// an aligned display: lhs = line 1 = line 2 = …, each line a list of pieces (the terms)
const rows = (lhs, lines, long) => ({ lhs, lines: lines.filter(Boolean), long });
// Its rows. A line gets one row per piece when long (or when the line itself is marked long).
// narrow (a phone): the left-hand side on a row of its own, every row starting at the left, and
// one row per piece always.
function rowsTeX({ lhs, lines, long }, narrow) {
  const out = [];
  let last = null;
  lines.forEach(ps => {
    const one = ps.join(' ');
    if (one === last) return;
    last = one;
    if ((long || ps.long || narrow) && ps.length > 1) ps.forEach((p, i) => out.push(i === 0 ? `&= ${p}` : `&\\quad {} ${p}`));
    else out.push(`&= ${one}`);
  });
  if (lhs && narrow) out.unshift(`&${lhs}`);
  else if (lhs) out[0] = `${lhs} ${out[0]}`;
  return out.join(' \\\\\n');
}
function lineText(node) {
  const { row, index, zeros } = node.line;
  const signs = Array.from({ length: node.k }, (_, t) => ((index + t) % 2 ? '-' : '+')).join(', ');
  const where = `${row ? 'row' : 'column'} ${index + 1}`;
  return (zeros ? `Expand along ${where}, which has ${zeros} zero entr${zeros === 1 ? 'y' : 'ies'} (no row or column has more); the terms with a zero entry drop out.`
    : 'No row or column has a zero entry, so expand along row 1.') + ` The signs \\((-1)^{i+j}\\) along ${where} are \\(${signs}\\).`;
}
// how deep the expansion is shown: all of it, unless that is more than SHOWN determinants
function shownDepth(tree) {
  const count = [];
  (function walk(node, d) { if (node.k < 3) return; count[d] = (count[d] || 0) + 1; (node.terms || []).forEach(t => walk(t.sub, d + 1)); })(tree, 0);
  let total = 0, depth = 0;
  for (let d = 0; d < count.length; d++) { total += count[d]; if (total > SHOWN) break; depth = d; }
  return depth;
}
// lhs: the left-hand side; top: how the whole matrix is written (A − λI, or A) when this is it
// rather than a minor, else ''; tail: rows added at the end (the factored form)
function derive(node, lhs, top, depth, maxDepth, tail = []) {
  const parts = [], vm = top ? [vmat(node.B)] : null, value = [polyTeX(node.value)];
  if (node.kind === 'one') return [{ m: rows(lhs, [[entryTeX(node.B[0][0])], ...tail]) }];
  if (node.kind === 'two') {
    if (top) parts.push({ p: 'For a \\(2 \\times 2\\) matrix, \\(\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = ad - bc\\).' });
    parts.push({ m: rows(lhs, [vm, [twoTeX(node.B)], value, ...tail]) });
    return parts;
  }
  if (node.kind === 'triangular') {
    const what = node.upper && node.lower ? 'diagonal' : node.upper ? 'upper triangular' : 'lower triangular';
    parts.push({ p: `${top ? `\\(${top}\\)` : 'This matrix'} is ${what}, so its determinant is the product of its diagonal entries.` });
    parts.push({ m: rows(lhs, [vm, [mulTeX(node.B.map((r, i) => entryF(r[i])))], value, ...tail]) });
    return parts;
  }
  if (!node.terms.length) {
    parts.push({ p: `${node.line.row ? 'Row' : 'Column'} ${node.line.index + 1} is zero, so the determinant is 0.` });
    parts.push({ m: rows(lhs, [vm, ['0'], ...tail]) });
    return parts;
  }
  const long = node.k >= 4;
  const expansion = node.terms.map((t, n) => coefTeX(t, n === 0) + vmat(t.sub.B));
  const values = node.terms.map((t, n) => valueTermTeX(t, n === 0));
  const products = node.terms.filter(t => !L.zeroP(t.value)).map((t, n) => joinMonos(monos(t.value), n > 0));
  parts.push({ p: lineText(node) });
  if (node.k === 3) {      // the 2 × 2 minors are worked out in the same display
    const brackets = node.terms.map((t, n) => `${coefTeX(t, n === 0)}\\left[${twoTeX(t.sub.B)}\\right]`);
    brackets.long = brackets.length > 2;     // the widest row: one term per row
    parts.push({ m: rows(lhs, [vm, expansion, brackets, values, products.length ? products : ['0'], value, ...tail]) });
    return parts;
  }
  parts.push({ m: rows(lhs, [vm, expansion], long) });
  const size = `\\(${node.k - 1} \\times ${node.k - 1}\\)`;
  if (depth < maxDepth) {
    parts.push({ p: `The ${size} determinants, each expanded by cofactors in the same way:` });
    node.terms.forEach(t => parts.push({
      summary: `Entry \\((${t.i + 1}, ${t.j + 1})\\): delete row ${t.i + 1} and column ${t.j + 1}`,
      open: depth === 0,
      parts: derive(t.sub, vmat(t.sub.B), '', depth + 1, maxDepth),
    }));
  } else {
    parts.push({ p: `The ${size} determinants:` });
    node.terms.forEach(t => parts.push({ m: rows(vmat(t.sub.B), [[polyTeX(t.sub.value)]]) }));
    parts.push({ note: 'They are expanded by cofactors in the same way; that would be too many steps to show here.' });
  }
  parts.push({ p: 'Putting in their values:' });
  parts.push({ m: rows(top ? lhs : '', [values, products.length ? products : ['0'], value, ...tail], long) });
  return parts;
}
const partsHTML = (ps, narrow) => ps.map(x => (x.m != null ? disp(`\\begin{aligned} ${rowsTeX(x.m, narrow)} \\end{aligned}`)
  : x.summary ? details(x.summary, partsHTML(x.parts, narrow), x.open)
  : `<p${x.note ? ' class="tl-muted"' : ''}>${x.p || x.note}</p>`)).join('');
const partsTeX = ps => ps.map(x => (x.m != null ? `\\begin{align*}\n${rowsTeX(x.m, false)}\n\\end{align*}`
  : x.summary ? `\\medskip\\noindent ${x.summary}\n\n${partsTeX(x.parts)}`
  : `${x.p || x.note}\n`)).join('\n');

const COFACTOR = 'Cofactor expansion along row \\(i\\): \\(\\det B = \\sum_{j} (-1)^{i+j}\\, b_{ij} \\det B_{ij}\\), where \\(B_{ij}\\) is \\(B\\) with row \\(i\\) and column \\(j\\) deleted; down a column it is the same with the roles of \\(i\\) and \\(j\\) exchanged. A row or column with many zeros saves work.';

// det A of a matrix of numbers, by cofactor expansion
export function cofactorDetSteps(M, name = 'A') {
  const tree = L.cofactorTree(M.map(r => r.map(v => [v])));
  const parts = M.length >= 3 ? [{ p: COFACTOR }] : [];
  parts.push(...derive(tree, `\\det ${name}`, name, 0, shownDepth(tree)));
  return { html: partsHTML(parts, NARROW.matches), tex: partsTeX(parts), value: tree.value[0] };
}

// name: how the matrix is written (A, or [T]_B for the matrix of a linear map)
export function charPolySteps(M, ev, name = 'A') {
  const n = M.length, tree = L.cofactorTree(L.charMatrix(M));
  const factored = ev.factors.length > 1 || ev.factors.some(f => f.mult > 1);
  const parts = [];
  if (n >= 3) parts.push({ p: COFACTOR });
  parts.push(...derive(tree, `\\det(${name} - \\lambda I)`, `${name} - \\lambda I`, 0, shownDepth(tree), factored ? [[factoredTeX(ev)]] : []));
  const mult = k => (k === 2 ? ' (a double root)' : k === 3 ? ' (a triple root)' : k > 3 ? ` (a root of multiplicity ${k})` : '');
  const roots = ev.values.map(v => `\\(\\lambda ${v.exact ? '=' : '\\approx'} ${lamTeX(v)}\\)${mult(v.alg)}`);
  parts.push({ p: `The eigenvalues are the roots of this polynomial: ${roots.length > 1 ? `${roots.slice(0, -1).join(', ')} and ${roots[roots.length - 1]}` : roots[0]}.` });
  return { html: partsHTML(parts, NARROW.matches), tex: partsTeX(parts), value: tree.value };
}

export function typeset(el) {
  const mj = window.MathJax;
  if (mj && mj.startup && mj.startup.promise && mj.typesetPromise) mj.startup.promise.then(() => mj.typesetPromise([el])).catch(() => {});
}
