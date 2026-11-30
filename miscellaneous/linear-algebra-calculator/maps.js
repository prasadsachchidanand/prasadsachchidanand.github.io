/*
 * The "Linear map" and "Change of basis" tabs of the linear algebra calculator.
 *  - Linear map: T : V → W between ℝⁿ, ℙₙ and M_{m×n}, given by a formula. Its matrix relative to
 *    bases B of V and C of W, its kernel and range, its eigenvalues and eigenvectors, its inverse.
 *  - Change of basis: the change-of-coordinates matrix from B to C, and the coordinates of a vector.
 * Spaces and formulas are read by spaces.js; each operation returns { html, tex } (tex: the lines
 * copied by "Copy LaTeX").
 */
import * as L from './la-core.js';
import * as S from './spaces.js';
import { esc, showSteps, disp, stepsHTML, stepsTeX, block, details, cleared, lamTeX, factoredTeX, charPolySteps, typeset } from './show.js';

const $ = id => document.getElementById(id);
const R = String.raw;
const fail = html => { throw new S.InputError(html); };
const MAX_CHARPOLY_STEPS = 6;        // det([T] − λI) is expanded on the page up to this size

// ---------------------------------------------------------------- examples
const MAP_EXAMPLES = {
  deriv: { label: 'Differentiation on ℙ₃', V: ['P', 3], W: 'same', rule: "T(p) = p'" },
  derivOnto: { label: 'Differentiation ℙ₃ → ℙ₂', V: ['P', 3], W: ['P', 2], rule: "T(p) = p'" },
  xderiv: { label: 'T(p) = x p′ on ℙ₃', V: ['P', 3], W: 'same', rule: "T(p) = x p'" },
  evaluate: { label: 'Values at 0, 1, 2: ℙ₂ → ℝ³', V: ['P', 2], W: ['R', 3], rule: 'T(p) = (p(0), p(1), p(2))' },
  integral: { label: 'Integral over [0, 1]: ℙ₂ → ℝ', V: ['P', 2], W: ['R', 1], rule: 'T(p) = int(p, 0, 1)' },
  transpose: { label: 'Transpose on M₂ₓ₂', V: ['M', 2, 2], W: 'same', rule: 'T(A) = A^T' },
  commutator: { label: 'T(A) = AB − BA on M₂ₓ₂', V: ['M', 2, 2], W: 'same', rule: 'T(A) = A [1, 1; 0, 1] - [1, 1; 0, 1] A' },
  symmetric: { label: 'ℙ₂ → M₂ₓ₂, coefficients named', V: ['P', 2], W: ['M', 2, 2], rule: 'T(a + bx + cx^2) = [a, b; b, c]' },
  eigenbasis: { label: 'ℝ² in a basis of eigenvectors', V: ['R', 2], W: 'same', rule: 'T(x) = [7, 2; -4, 1] x', B: '(1, -1)\n(1, -2)' },
  rotation: { label: 'Rotation of ℝ² by 90°', V: ['R', 2], W: 'same', rule: 'T(x1, x2) = (-x2, x1)' },
  compose: { label: 'Composition S∘T: ℝ³ → ℝ² → ℝ²', V: ['R', 3], W: ['R', 2], rule: 'T(x1, x2, x3) = (x1 + x2, x2 - x3)', S: 'S(y1, y2) = (y1 - y2, 2y1)' },
  composeP: { label: 'Composition on ℙ₂: S(p) = p′ after T(p) = x p', V: ['P', 2], W: ['P', 3], rule: 'T(p) = x p', S: "S(p) = p'", U: ['P', 2] },
  onBasis: { label: 'T given on a basis of ℝ²: find T(x, y)', V: ['R', 2], W: 'same', rule: 'T(1, 1) = (2, 3); T(1, -1) = (0, 1)' },
  onBasisP: { label: 'T given on a basis of ℙ₂, into ℝ²', V: ['P', 2], W: ['R', 2], rule: 'T(1) = (1, 0); T(1 + x) = (1, 1); T(1 + x + x^2) = (0, 2)' },
  twoBases: { label: 'ℝ³ → ℝ², a basis on each side', V: ['R', 3], W: ['R', 2], rule: 'T(x1, x2, x3) = (x1 - 2x2, x2 + x3)', B: '(1, 0, 1)\n(1, 1, 0)\n(0, 1, 1)', C: '(1, 1)\n(1, -1)' },
};
const COB_EXAMPLES = {
  r2: { label: 'Two bases of ℝ²', V: ['R', 2], B: '(-9, 1)\n(-5, -1)', C: '(1, -4)\n(3, -5)', x: '(1, 3)' },
  r3: { label: 'ℝ³: a basis and the standard basis', V: ['R', 3], B: '(1, 0, 1)\n(1, 1, 0)\n(0, 1, 1)', C: 'std', x: '(2, 3, 5)' },
  p2: { label: 'ℙ₂: the standard basis and powers of 1 + x', V: ['P', 2], B: 'std', C: '1\n1 + x\n(1 + x)^2', x: '3 - 2x + x^2' },
  m22: { label: 'M₂ₓ₂: the standard basis and another', V: ['M', 2, 2], B: 'std', C: '[1, 0; 0, 1]\n[1, 0; 0, -1]\n[0, 1; 1, 0]\n[0, 1; -1, 0]', x: '[1, 2; 3, 4]' },
};

// ---------------------------------------------------------------- small TeX helpers
const cal = l => R`\mathcal{${l}}`;
const vname = (l, j) => R`\mathbf{${l.toLowerCase()}}_{${j + 1}}`;
const setTeX = vs => R`\left\{ ${vs.map(v => v.tex).join(R`,\; `)} \right\}`;
const colsOf = (vecs, dim) => Array.from({ length: dim }, (_, i) => vecs.map(v => v.c[i]));
// c1 v1 + c2 v2 + …, leaving out zeros; names: TeX of the v's
function lincomb(cs, names) {
  const ts = [];
  cs.forEach((c, j) => {
    if (c.isZero()) return;
    const n = names[j];
    if (c.isOne()) ts.push(n);
    else if (c.neg().isOne()) ts.push(`-${n}`);
    else if (c.isSum()) ts.push(R`\left(${c.toTeX()}\right)${n}`);
    else ts.push(`${c.toTeX()}${n}`);
  });
  return ts.length ? ts.map((t, i) => (i === 0 ? t : t.startsWith('-') ? `- ${t.slice(1)}` : `+ ${t}`)).join(' ') : '0';
}
// Σ x_j b_j, as coordinates in the standard basis (x: fractions or exact numbers with a root)
function combine(Bs, x, dim) {
  const q = x.find(v => v instanceof L.QS);
  const Fd = q ? L.QS.field(q.d) : L.QF;
  const lift = v => (q && !(v instanceof L.QS) ? Fd.of(v) : v);
  const out = Array.from({ length: dim }, () => Fd.zero());
  Bs.vecs.forEach((b, j) => b.c.forEach((v, i) => { out[i] = out[i].add(lift(x[j]).mul(lift(v))); }));
  return out;
}
// coordinate vectors relative to B, and the vectors of V they stand for (aligned display)
function asVectors(B, xs, V, X) {
  return R`\begin{aligned} ${xs.map(x => {
    const v = S.texCoords(V, combine(B, x, V.dim), X);
    // {} first: a row starting with [ would be read as an optional argument of aligned or \\
    return B.std ? R`{}[\mathbf{v}]_{\mathcal{B}} = ${L.texVector(x)} \;&\Rightarrow\; \mathbf{v} = ${v}` : R`${lincomb(x, B.vecs.map((_, j) => vname('b', j)))} &= ${v}`;
  }).join(R` \\ `)} \end{aligned}`;
}
// v_1 … v_k in a matrix of columns (sep: the space between) or a list (sep: ', '); dots only for k > 3
function seqTeX(f, k, sep = R`\;`) {
  const xs = k <= 3 ? Array.from({ length: k }, (_, j) => f(j + 1)) : [f(1), sep === ', ' ? R`\dots` : R`\cdots`, f(k)];
  return xs.join(sep === ', ' ? ', ' : ` ${sep} `);
}
const num = n => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] || String(n);

// ---------------------------------------------------------------- reading the inputs
const KINDS = [['R', 'ℝⁿ'], ['P', 'ℙₙ, polynomials of degree ≤ n'], ['M', 'Mₘₓₙ, m × n matrices']];
export function pickerHTML(id, same) {
  return `<select id="${id}-kind" aria-label="The space">${same ? `<option value="same">the same as ${typeof same === 'string' ? same : 'V'}</option>` : ''}` +
    KINDS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('') + '</select>' +
    `<span class="la-dims"><label id="${id}-a-box"><span id="${id}-a-label">n =</span> <input type="number" id="${id}-a" min="0" max="9" value="3" aria-label="n"></label>` +
    `<label id="${id}-b-box">× <input type="number" id="${id}-b" min="1" max="9" value="2" aria-label="n"></label></span>`;
}
export function setSpace(id, s) {                  // s: 'same' or [kind, a, b]
  if (s === 'same') { $(`${id}-kind`).value = 'same'; return; }
  $(`${id}-kind`).value = s[0];
  $(`${id}-a`).value = s[1];
  if (s[2] != null) $(`${id}-b`).value = s[2];
}
// the space chosen in a picker (and show the right size boxes)
export function readSpace(id) {
  const kind = $(`${id}-kind`).value;
  const same = kind === 'same';
  $(`${id}-a-box`).hidden = same;
  $(`${id}-b-box`).hidden = same || kind !== 'M';
  $(`${id}-a-label`).textContent = kind === 'M' ? '' : 'n =';
  $(`${id}-a`).setAttribute('aria-label', kind === 'M' ? 'm (rows)' : 'n');
  $(`${id}-b`).setAttribute('aria-label', 'n (columns)');
  if (same) return null;
  const a = Number($(`${id}-a`).value), b = Number($(`${id}-b`).value);
  if (kind === 'R' && !(Number.isInteger(a) && a >= 1 && a <= 9)) fail(R`For \(\mathbb{R}^n\), take n from 1 to 9.`);
  if (kind === 'P' && !(Number.isInteger(a) && a >= 0 && a <= 8)) fail(R`For \(\mathbb{P}_n\), take n from 0 to 8.`);
  if (kind === 'M' && !(Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b >= 1 && a * b <= 9)) fail(R`For \(M_{m \times n}\), take m and n with \(mn \le 9\).`);
  return S.makeSpace(kind, a, b);
}
function readBasis(kind, text, V, X, letter) {
  if (kind !== 'own') return { std: true, vecs: S.stdBasis(V, X), k: V.dim, full: true, letter, V };
  const B = cal(letter);
  const vecs = S.parseVectors(text, V, X, 'Vector');
  if (!vecs.length) fail(R`Type the vectors of \(${B}\), one per line.`);
  if (vecs.length > V.dim) fail(R`\(${B}\) has ${vecs.length} vectors, but \(\dim ${V.tex} = ${V.dim}\), so they are linearly dependent and \(${B}\) is not a basis.`);
  const ns = L.nullSpace(colsOf(vecs, V.dim));
  if (ns.basis.length) {
    const rel = cleared(ns.basis[0]);
    fail(R`The vectors of \(${B}\) are linearly dependent, so \(${B}\) is not a basis: \(${lincomb(rel, vecs.map((_, j) => vname(letter, j)))} = \mathbf{0}\).`);
  }
  return { std: false, vecs, k: vecs.length, full: vecs.length === V.dim, letter, V };
}
// an example of what to type in a box for a basis of V
export function basisPlaceholder(V) {
  if (V.kind === 'R') return [0, 1].map(s => `(${Array.from({ length: V.n }, (_, i) => ((i + s) % 2 ? 0 : 1)).join(', ')})`).join('\n');
  if (V.kind === 'P') return ['1', '1 + x', '1 + x + x^2', '1 + x + x^2 + x^3'].slice(0, V.n + 1).join('\n');
  const m = (i0, j0) => `[${Array.from({ length: V.m }, (_, i) => Array.from({ length: V.n }, (_, j) => (i === i0 && j === j0 ? 1 : 0)).join(', ')).join('; ')}]`;
  return [m(0, 0), V.m * V.n > 1 ? m(V.n > 1 ? 0 : 1, V.n > 1 ? 1 : 0) : null].filter(Boolean).join('\n');
}
// polynomials in x, or in t when the text uses t and not x
export const varOf = text => (/(^|[^A-Za-z])t([^A-Za-z]|$)/.test(text) && !/(^|[^A-Za-z])x([^A-Za-z]|$)/.test(text) ? 't' : 'x');
const ruleHelp = V => (V.kind === 'P'
  ? "Write T(p) = … using p(2), p', p'', p(x + 1), x p, int(p) (the integral from 0 to x), int(p, 0, 1); or name the coefficients: T(a + bx + cx^2) = …."
  : V.kind === 'M' ? 'Write T(A) = … using A^T, tr(A), an entry such as a12, a product such as [1, 2; 3, 4] A; or name the entries: T([a, b; c, d]) = ….'
    : 'Write T(x1, x2, …) = (…, …) with a name for each coordinate, or T(x) = [1, 2; 3, 4] x.') +
  ' Multiply with a space or *; write a matrix as [1, 2; 3, 4].' +
  (V.kind === 'R' ? ' Or give T on a basis, separated by ;: T(1, 1) = (2, 3); T(1, -1) = (0, 1).' : V.kind === 'P' ? ' Or give T on a basis, separated by ;: T(1) = …; T(1 + x) = …; ….' : ' Or give T on a basis, separated by ;: T([1, 0; 0, 0]) = …; ….');

// ---------------------------------------------------------------- the state of the two tabs
let mapState = { error: 'Not read yet.' }, cobState = { error: 'Not read yet.' };
function need(st) { if (st.error) fail(st.error); return st; }

function readMap() {
  let V = null, W = null, pv = null;
  try {
    V = readSpace('lm-v');
    W = readSpace('lm-w') || V;
    const same = S.sameSpace(V, W);
    const cSel = $('lm-c-kind');
    cSel.querySelector('option[value="same"]').disabled = !same;
    if (!same && cSel.value === 'same') cSel.value = 'std';
    $('lm-b').hidden = $('lm-b-kind').value !== 'own';
    $('lm-c').hidden = cSel.value !== 'own';
    $('lm-help').textContent = ruleHelp(V);
    $('lm-b').placeholder = basisPlaceholder(V);
    $('lm-c').placeholder = basisPlaceholder(W);
    const rule = S.parseRule($('lm-rule').value, V, W);
    pv = { V, W, rule };
    const X = rule.X || varOf($('lm-b').value + $('lm-c').value);
    const B = readBasis($('lm-b-kind').value, $('lm-b').value, V, X, 'B');
    const C = cSel.value === 'same' ? B : readBasis($('lm-c-kind').value, $('lm-c').value, W, X, 'C');
    Object.assign(pv, { B, C });
    const problem = S.linearityProblem(rule);
    if (problem) fail(problem);
    mapState = { V, W, rule, X, B, C, error: null };
    readSecond(mapState, pv);
  } catch (e) {
    if (!(e instanceof S.InputError)) console.error(e);
    mapState = { error: e instanceof S.InputError ? e.message : esc(e.message || e) };
  }
  showMapPreview(mapState, pv);
  document.querySelectorAll('#la-panel-map [data-op]').forEach(b => { b.disabled = !!mapState.error; });
  if (!mapState.error) $('lm-eigen').disabled = !S.sameSpace(mapState.V, mapState.W);
  $('lm-compose').disabled = !!mapState.error || !mapState.S;
}
// the second map S : W → U (optional), for S∘T; a problem with it only turns off "Composition"
function readSecond(st, pv) {
  const Uraw = readSpace('lm-u');
  if (!$('lm-s').value.trim()) return;
  const U = Uraw || st.W;
  try {
    const Sr = S.parseRule($('lm-s').value, st.W, U);
    const p = S.linearityProblem(Sr);
    if (p) fail(p);
    Object.assign(st, { S: Sr, U });
  } catch (e) {
    if (!(e instanceof S.InputError)) console.error(e);
    const m = e instanceof S.InputError ? e.message : esc(e.message || e);
    // the messages about the left-hand side speak of T and V; here they are S and W
    st.sError = `The second map \\(S : W \\to U\\): ${m.replace(/(^|[^A-Za-z])T\(/g, '$1S(').replace(/V = /g, 'W = ')}`;
  }
  pv.S = st.S; pv.U = U;
}
function basisLine(Bs, V, same) {
  if (same) return R`\mathcal{C} = \mathcal{B}`;
  return R`${cal(Bs.letter)} = ${setTeX(Bs.vecs)}${Bs.std ? R`\quad \text{(the standard basis)}` : ''}`;
}
// pv: what could be read (the spaces and the rule; the bases), shown even when something is wrong
function showMapPreview(st, pv) {
  const status = $('lm-status');
  if (st.error) {
    status.innerHTML = st.error;
    status.dataset.kind = 'error';
  } else {
    status.innerHTML = st.sError || (`dim V = ${st.V.dim}, dim W = ${st.W.dim}` + (st.S ? `, dim U = ${st.U.dim}` : '') + (st.B.full ? '' : `; \\(${cal('B')}\\) spans a subspace of dimension ${st.B.k}`));
    status.dataset.kind = st.sError ? 'error' : 'ok';
  }
  let html = '';
  if (pv) {
    const { V, W, rule, B, C } = pv;
    html = disp(R`${rule.F} : ${V.tex} \to ${W.tex}`) + (rule.given ? disp(rule.given.join(R`, \quad `)) + '<p class="tl-muted" style="margin: 0;">so, by linearity,</p>' : '') + disp(rule.tex);
    if (B) html += disp(basisLine(B, V)) + disp(basisLine(C, W, C === B));
    if (pv.S) html += disp(R`${pv.S.F} : ${W.tex} \to ${pv.U.tex}`) + disp(pv.S.tex);
  }
  $('lm-preview').innerHTML = html;
  typeset(status);
  typeset($('lm-preview'));
}

function readCob() {
  try {
    const V = readSpace('cb-v');
    $('cb-b').hidden = $('cb-b-kind').value !== 'own';
    $('cb-c').hidden = $('cb-c-kind').value !== 'own';
    $('cb-b').placeholder = basisPlaceholder(V);
    $('cb-c').placeholder = basisPlaceholder(V);
    const X = varOf($('cb-b').value + $('cb-c').value + $('cb-x').value);
    const B = readBasis($('cb-b-kind').value, $('cb-b').value, V, X, 'B');
    const C = readBasis($('cb-c-kind').value, $('cb-c').value, V, X, 'C');
    if (B.k !== C.k) fail(R`\(\mathcal{B}\) has ${B.k} vectors and \(\mathcal{C}\) has ${C.k}; two bases of the same space have the same number of vectors.`);
    let x = null;
    if ($('cb-x').value.trim()) {
      const xs = S.parseVectors($('cb-x').value, V, X, 'The vector x');
      if (xs.length !== 1) fail('Type one vector x.');
      x = xs[0];
    }
    cobState = { V, X, B, C, x, error: null };
    $('cb-status').innerHTML = `dim V = ${V.dim}` + (B.full ? '' : `; \\(${cal('B')}\\) and \\(${cal('C')}\\) span a subspace of dimension ${B.k}`);
    $('cb-status').dataset.kind = 'ok';
    $('cb-preview').innerHTML = disp(R`V = ${V.tex}`) + disp(basisLine(B, V)) + disp(basisLine(C, V)) + (x ? disp(R`\mathbf{x} = ${x.tex}`) : '');
  } catch (e) {
    if (!(e instanceof S.InputError)) console.error(e);
    cobState = { error: e instanceof S.InputError ? e.message : esc(e.message || e) };
    $('cb-status').innerHTML = cobState.error;
    $('cb-status').dataset.kind = 'error';
    $('cb-preview').innerHTML = '';
  }
  document.querySelectorAll('#la-panel-basis [data-op]').forEach(b => { b.disabled = !!cobState.error; });
  if (!cobState.error) $('cb-coords').disabled = !cobState.x;
  typeset($('cb-status'));
  typeset($('cb-preview'));
}

// ---------------------------------------------------------------- the matrix of T
// [T]_{C←B}: the columns are the C-coordinates of T(b_1), …, T(b_n). why: the end of the message
// when some T(b_j) is not in Span C.
function matrixOf(st, C, why = R`, so it has no coordinates relative to \(${cal(C.letter)}\)`) {
  const { rule, V, W, B, X } = st;
  const imgs = B.vecs.map(b => S.image(rule, b.c, b.tex));
  const n = B.k, k = C.k;
  if (C.std) return { M: Array.from({ length: W.dim }, (_, i) => imgs.map(y => y[i])), imgs, aug: null, red: null };
  const aug = Array.from({ length: W.dim }, (_, i) => [...C.vecs.map(c => c.c[i]), ...imgs.map(y => y[i])]);
  const red = L.rowReduce(aug, { reduced: true, cols: k });
  for (let j = 0; j < n; j++) {
    if (red.A.slice(k).some(r => !r[k + j].isZero())) {
      fail(R`\(${S.applyTeX(rule.F, V, argTeX(st, j))} = ${S.texCoords(W, imgs[j], X)}\) is not in the span of \(${cal(C.letter)}\)${why}.`);
    }
  }
  return { M: red.A.slice(0, k).map(r => r.slice(k)), imgs, aug, red };
}
const argTeX = (st, j) => { const b = st.B.vecs[j]; return st.B.std && st.V.kind !== 'P' && st.V.kind !== 'M' ? b.name : b.tex; };
const matName = (st, C) => (C === st.B ? R`[${st.rule.F}]_{\mathcal{B}}` : R`[${st.rule.F}]_{\mathcal{B}}^{${cal(C.letter)}}`);

function basisWords(Bs) {
  const V = Bs.V;
  return R`\(${cal(Bs.letter)} = ${setTeX(Bs.vecs)}\)` + (Bs.std ? R`, the standard basis of \(${V.tex}\)` : Bs.full ? '' : R`, a basis of a subspace of \(${V.tex}\) of dimension ${Bs.k}`);
}
function basesSentence(st, C) {
  return C === st.B ? `Here ${basisWords(st.B)}, on both sides.` : `Here ${basisWords(st.B)}, and ${basisWords(C)}.`;
}

// the images T(b_j) and how their coordinates are found, as HTML and LaTeX
function matrixSteps(st, mm, C) {
  const { rule: { F }, V, W, X } = st;
  const c = cal(C.letter), k = C.k, n = st.B.k;
  const coordsShown = C.std && W.kind !== 'R';
  const lines = st.B.vecs.map((b, j) => {
    const lhs = S.applyTeX(F, V, argTeX(st, j));
    const img = S.texCoords(W, mm.imgs[j], X);
    return coordsShown ? R`${lhs} &= ${img}, &\quad [${lhs}]_{${c}} &= ${L.texVector(mm.M.map(r => r[j]))}` : R`${lhs} &= ${img}`;
  });
  let html = `<p>Apply \\(${F}\\) to each vector of \\(\\mathcal{B}\\)` +
    (coordsShown ? `, and read off the coordinate vector of the image (its ${W.kind === 'P' ? 'coefficients' : 'entries, row by row'}), since \\(${c}\\) is the standard basis of \\(${W.tex}\\):` : ':') + '</p>' +
    disp(R`\begin{aligned} ${lines.join(coordsShown ? R` \\[1.2ex] ` : R` \\ `)} \end{aligned}`);    // room between tall columns
  const tex = [R`\begin{align*}` + '\n' + lines.join(' \\\\\n') + '\n' + R`\end{align*}`];
  if (C.std && W.kind === 'R') html += `<p>Since \\(${c}\\) is the standard basis of \\(${W.tex}\\), each image is its own coordinate vector.</p>`;
  if (!C.std) {
    const cs = c === '\\mathcal{B}' ? 'b' : 'c';
    html += `<p>To write the images in terms of \\(${c}\\), row reduce the matrix whose columns are the coordinate vectors (in the standard basis of \\(W\\)) of \\(${seqTeX(j => R`\mathbf{${cs}}_{${j}}`, k, ', ')}\\), followed by those of \\(${seqTeX(j => R`${F}(\mathbf{b}_{${j}})`, n, ', ')}\\). The left part becomes \\(I\\), and the right part is the matrix:</p>` +
      disp(L.texMatrix(mm.aug, k)) + stepsHTML(mm.red.steps, mm.aug, k);
    tex.push(stepsTeX(mm.red.steps, mm.aug, k));
  }
  return { html, tex };
}

// T given by its values T(v_1), …, T(v_n) on a basis: its formula, from A = [T(v_1) ⋯ T(v_n)] [v_1 ⋯ v_n]⁻¹
function formulaBlock(st) {
  const { rule: { F, values: x, tex }, V, W } = st, n = V.dim;
  const how = [V, W].filter((U, i) => U.kind !== 'R' && (i === 0 || !S.sameSpace(U, V))).map(U => (U.kind === 'P' ? 'a polynomial by its coefficients' : 'a matrix by its entries, row by row'));
  const coordsWord = how.length ? ` (with ${how.join(', and ')})` : '';
  const vs = seqTeX(j => R`\mathbf{v}_{${j}}`, n), Tv = seqTeX(j => R`${F}(\mathbf{v}_{${j}})`, n);
  const aug = x.B.map((r, i) => [...r, ...L.identity(n)[i]]);
  const html = block(`The formula of ${F}`,
    R`<p>${F} is given on the vectors \(${seqTeX(j => R`\mathbf{v}_{${j}}`, n, ', ')}\), which are a basis. Every vector is a combination of them, and \(${F}(c_1\mathbf{v}_1 + \dots + c_n\mathbf{v}_n) = c_1${F}(\mathbf{v}_1) + \dots + c_n${F}(\mathbf{v}_n)\). In matrices${coordsWord}: \(${F}\) sends the columns of \([\, ${vs} \,]\) to those of \([\, ${Tv} \,]\), so the matrix of \(${F}\) relative to the standard bases is</p>` +
    disp(R`A = \left[\, ${Tv} \,\right] \left[\, ${vs} \,\right]^{-1} = ${L.texMatrix(x.Wm)}${L.texMatrix(x.Binv)} = ${L.texMatrix(x.A)}`) +
    '<p>and so</p>' + disp(tex) +
    (showSteps() ? details(R`The inverse of \([\, ${vs} \,]\): row reduce \([\, ${vs} \mid I \,]\)`, disp(L.texMatrix(aug, n)) + stepsHTML(x.steps, aug, n), false) : ''));
  return { html, tex: ['% The formula of T from its values on a basis: A = [T(v_1) ... T(v_n)] [v_1 ... v_n]^{-1}',
    R`\[ A = ${L.texMatrix(x.Wm)}${L.texMatrix(x.Binv)} = ${L.texMatrix(x.A)} \]`, R`\[ ${tex} \]`] };
}

function opMatrix() {
  const st = need(mapState), C = st.C, mm = matrixOf(st, C), name = matName(st, C);
  const { rule: { F }, V, W, B } = st;
  const dom = B.full ? 'V' : R`\operatorname{Span}\mathcal{B}`;
  let html = block('Result', disp(R`${name} = ${L.texMatrix(mm.M)}`) +
    `<p>${basesSentence(st, C)}</p><p>Column \\(j\\) is \\([${F}(\\mathbf{b}_j)]_{${cal(C.letter)}}\\), the coordinate vector of \\(${F}(\\mathbf{b}_j)\\) relative to \\(${cal(C.letter)}\\). So for every \\(\\mathbf{v}\\) in \\(${dom}\\), \\([${F}(\\mathbf{v})]_{${cal(C.letter)}} = ${name}\\,[\\mathbf{v}]_{\\mathcal{B}}\\).</p>`);
  const tex = ['% The matrix of T'];
  if (C === B && !B.std && B.full) {
    const A = matrixOf({ ...st, B: readBasis('std', '', V, st.X, 'E') }, readBasis('std', '', W, st.X, 'E')).M, P = colsOf(B.vecs, V.dim);
    html += block('The standard matrix', `<p>If \\(A\\) is the matrix of \\(${F}\\) relative to the standard basis, and the columns of \\(P\\) are the coordinate vectors of the vectors of \\(\\mathcal{B}\\), then \\(${name} = P^{-1}AP\\), with</p>` + disp(R`A = ${L.texMatrix(A)}, \qquad P = ${L.texMatrix(P)}.`));
  }
  if (st.rule.values) {
    const f = formulaBlock(st);
    html += f.html;
    tex.push(...f.tex);
  }
  const s = matrixSteps(st, mm, C);
  if (showSteps()) html += block('Steps', s.html);
  tex.push(...s.tex, R`\[ ${name} = ${L.texMatrix(mm.M)} \]`);
  return { html, tex };
}

// ---------------------------------------------------------------- kernel and range
function opKernel() {
  const st = need(mapState), { rule: { F }, V, W, B, C, X } = st;
  const mm = matrixOf(st, C), M = mm.M, name = matName(st, C);
  const ns = L.nullSpace(M), n = B.k, r = ns.pivots.length, k = C.k;
  const kerB = ns.basis.map(cleared);                                    // coordinates relative to B
  const ker = kerB.map(x => cleared(combine(B, x, V.dim)));              // the vectors of V
  const pivots = ns.pivots.map(p => p[1]);
  const range = pivots.map(j => mm.imgs[j]);
  const rangeNice = range.map(cleared);
  const changed = rangeNice.some((y, i) => y.some((v, t) => !v.sub(range[i][t]).isZero()));
  const dom = B.full ? 'V' : R`\operatorname{Span}\mathcal{B}`, cod = C.full ? 'W' : R`\operatorname{Span}${cal(C.letter)}`;
  const kerTeX = ker.length ? R`\ker ${F} = \operatorname{Span} \left\{ ${ker.map(c => S.texCoords(V, c, X)).join(R`,\; `)} \right\}` : R`\ker ${F} = \{ \mathbf{0} \}`;
  const list = ys => R`\left\{ ${ys.map(c => S.texCoords(W, c, X)).join(R`,\; `)} \right\}`;
  const rangeTeX = r ? R`\operatorname{Range} ${F} = \operatorname{Span} ${list(range)}${changed ? R` = \operatorname{Span} ${list(rangeNice)}` : ''}${r === W.dim ? ' = W' : ''}` : R`\operatorname{Range} ${F} = \{ \mathbf{0} \}`;
  const oneToOne = n - r === 0
    ? R`<b>${F} is one-to-one</b>, since \(\ker ${F} = \{\mathbf{0}\}\).`
    : R`<b>${F} is not one-to-one</b>: its kernel is not \(\{\mathbf{0}\}\); for example \(${S.applyTeX(F, V, S.texCoords(V, ker[0], X))} = \mathbf{0}\).`;
  const onto = r === k
    ? R`<b>${F} is onto</b> \(${cod}\), since \(\dim \operatorname{Range} ${F} = ${r} = \dim ${cod}\).`
    : R`<b>${F} is not onto</b> \(${cod}\): \(\dim \operatorname{Range} ${F} = ${r} < ${k} = \dim ${cod}\).`;
  let html = block('Result',
    disp(kerTeX) + `<p>\\(\\dim \\ker ${F} = ${n - r}\\) (the nullity of ${F}).</p>` +
    disp(rangeTeX) + `<p>\\(\\dim \\operatorname{Range} ${F} = ${r}\\) (the rank of ${F})${changed ? '; the second list is the first with each vector rescaled' : ''}.</p>` +
    `<p>Rank–nullity: \\(\\dim \\ker ${F} + \\dim \\operatorname{Range} ${F} = ${n - r} + ${r} = ${n} = \\dim ${dom}\\).</p>` +
    `<p>${oneToOne}</p><p>${onto}</p>` + (n - r === 0 && r === k ? `<p>So ${F} is an <b>isomorphism</b>: it is invertible.</p>` : ''));
  if (showSteps()) {
    const m = matrixSteps(st, mm, C);
    const R0 = ns.R;
    let how = `<p>With \\(M = ${name}\\): \\(\\mathbf{v}\\) is in \\(\\ker ${F}\\) exactly when \\([\\mathbf{v}]_{\\mathcal{B}}\\) is in \\(\\operatorname{Nul} M\\), and the pivot columns of \\(M\\) are the coordinate vectors of a basis of \\(\\operatorname{Range} ${F}\\).</p>` +
      disp(R`M = ${L.texMatrix(M)}`) + stepsHTML(ns.steps, M) + disp(R`\sim ${L.texMatrix(R0)}`) +
      `<p>The pivots are in column${pivots.length === 1 ? '' : 's'} ${pivots.map(j => j + 1).join(', ') || '(none)'}, so ${r ? `\\(${pivots.map(j => R`${F}(\mathbf{b}_{${j + 1}})`).join(', ')}\\) ${r === 1 ? 'is a basis' : 'are a basis'} of \\(\\operatorname{Range} ${F}\\)` : `the range is \\(\\{\\mathbf{0}\\}\\)`}.</p>`;
    if (ker.length) {
      how += `<p>A basis of \\(\\operatorname{Nul} M\\), from the free variables${kerB.some((x, i) => x.some((v, t) => !v.sub(ns.basis[i][t]).isZero())) ? ' (with fractions cleared)' : ''}:</p>` +
        disp(R`\left\{ ${kerB.map(L.texVector).join(R`,\; `)} \right\}`);
      if (!B.std || V.kind !== 'R') {
        how += `<p>These are coordinate vectors relative to \\(\\mathcal{B}\\); the vectors of \\(V\\) they stand for are</p>` +
          disp(asVectors(B, kerB, V, X));
      }
    }
    html += block('Steps', details(`The matrix \\(${name}\\)`, m.html, false) + details('Its null space and pivot columns', how, true));
  }
  const tex = ['% Kernel and range of T', R`\[ ${name} = ${L.texMatrix(M)} \]`, stepsTeX(ns.steps, M), R`\[ ${kerTeX} \]`, R`\[ ${rangeTeX} \]`];
  return { html, tex };
}

// ---------------------------------------------------------------- eigenvalues and eigenvectors
function opEigen() {
  const st = need(mapState), { rule: { F }, V, W, B, C, X } = st;
  if (!S.sameSpace(V, W)) fail(R`Eigenvalues need a map from a space to itself, \(${F} : V \to V\); here \(${F} : ${V.tex} \to ${W.tex}\).`);
  const mm = matrixOf(st, B, R`. So \(${F}\) does not map \(\operatorname{Span}\mathcal{B}\) to itself, and it has no eigenvalues there`);
  const M = mm.M, n = M.length, name = matName(st, B);
  const ev = L.eigen(M);
  ev.values.forEach(v => {
    if (!v.exact) return;
    v.shownB = v.basis.map(cleared);
    v.inV = v.shownB.map(x => cleared(combine(B, x, V.dim)));
  });
  const vTeX = c => S.texCoords(V, c, X);
  const sign = n % 2 ? -1 : 1;
  const factored = ev.factors.length > 1 || ev.factors.some(f => f.mult > 1);
  const poly = R`\det(${name} - \lambda I) = ${L.texPoly(ev.p, sign)}${factored ? ` = ${factoredTeX(ev)}` : ''}`;
  const rows = ev.values.map(v => `<tr><td>\\(${v.exact ? '' : '\\approx '}${lamTeX(v)}\\)</td><td>${v.alg}</td><td>${v.geo == null ? '?' : v.geo}</td><td>${v.exact ? `\\(${v.inV.map(vTeX).join(',\\; ')}\\)` : '<span class="tl-muted">only approximate</span>'}</td></tr>`).join('');
  const table = `<div class="la-table"><table><thead><tr><th>Eigenvalue \\(\\lambda\\)</th><th>Algebraic multiplicity</th><th>Geometric multiplicity</th><th>Basis of the eigenspace</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const notes = ['The eigenvectors are scaled to clear fractions; any nonzero multiple of an eigenvector is again an eigenvector.'];
  if (!ev.allExact) notes.push('Some eigenvalues are roots of a polynomial that does not factor over the rationals into factors of degree 1 or 2, so they are shown only approximately.');
  if (!ev.allReal) notes.push(`Some eigenvalues are not real. Over the real numbers they are not eigenvalues of ${F}; over the complex numbers they are, with the eigenvectors shown, and they come in conjugate pairs.`);
  let html = block(`The matrix of ${F}`, disp(R`${name} = ${L.texMatrix(M)}`) +
    `<p>${basisWords(B)}. The eigenvalues of \\(${F}\\) are the eigenvalues of \\(${name}\\) (every basis gives the same characteristic polynomial), and \\(\\mathbf{v}\\) is an eigenvector of \\(${F}\\) exactly when \\([\\mathbf{v}]_{\\mathcal{B}}\\) is an eigenvector of \\(${name}\\).${C !== B ? ` Here the same basis \\(\\mathcal{B}\\) is used on both sides.` : ''}</p>`);
  html += block('Characteristic polynomial', disp(poly));
  html += block('Eigenvalues and eigenvectors', table + notes.map(t => `<p class="tl-muted">${esc(t)}</p>`).join(''));
  const bad = ev.values.find(v => v.geo != null && v.geo < v.alg);
  const dom = B.full ? 'V' : R`\operatorname{Span}\mathcal{B}`;
  let verdict, dTeX = '';
  if (bad) verdict = `<p><b>${F} is not diagonalizable.</b> For \\(\\lambda = ${lamTeX(bad)}\\) the algebraic multiplicity is ${bad.alg} but the eigenspace has dimension only ${bad.geo}, so \\(${dom}\\) has no basis of eigenvectors of ${F}.</p>`;
  else if (ev.diagonalizable === null) verdict = '<p>Some eigenvalues are repeated and known only approximately, so diagonalizability is not decided here.</p>';
  else {
    const over = ev.allReal ? '' : ' over the complex numbers, but not over the real numbers (some eigenvalues are not real)';
    verdict = `<p><b>${F} is diagonalizable${over}.</b> ${ev.values.every(v => v.alg === 1) ? `It has ${num(n)} distinct eigenvalues.` : 'For every eigenvalue the eigenspace has dimension equal to its multiplicity.'}</p>`;
    if (ev.allExact) {
      const vecs = [], lams = [];
      ev.values.forEach(v => v.inV.forEach(c => { vecs.push(vTeX(c)); lams.push(v.value); }));
      const D = lams.map((l, i) => lams.map((_, j) => (i === j ? l : L.Q.ZERO)));
      dTeX = R`\mathcal{D} = \left\{ ${vecs.join(R`,\; `)} \right\}, \qquad [${F}]_{\mathcal{D}} = ${L.texMatrix(D)}`;
      verdict += `<p>Relative to the basis \\(\\mathcal{D}\\) of eigenvectors, the matrix of ${F} is diagonal, with the eigenvalues on the diagonal in the same order:</p>` + disp(dTeX);
    }
  }
  html += block(`Is ${F} diagonalizable?`, verdict);
  const cp = n <= MAX_CHARPOLY_STEPS ? charPolySteps(M, ev, name) : null;
  if (showSteps()) {
    const per = ev.values.filter(v => v.exact && v.steps).map(v => {
      let body = disp(R`${name} - (${lamTeX(v)})I = ${L.texMatrix(L.minusLambda(v.field ? L.toField(M, v.field) : M, v.value))}`) +
        stepsHTML(v.steps.steps, null) + `<p>A basis of the null space:</p>` + disp(R`\left\{ ${v.basis.map(L.texVector).join(R`,\; `)} \right\}`);
      if (!B.std || V.kind !== 'R') {
        body += `<p>As vectors of \\(V\\) (the coordinates are relative to \\(\\mathcal{B}\\)${v.basis.some((x, i) => x.some((y, t) => !y.sub(v.shownB[i][t]).isZero())) ? ', and fractions are cleared' : ''}):</p>` +
          disp(asVectors(B, v.shownB, V, X));
      }
      return details(`\\(\\lambda = ${lamTeX(v)}\\): solve \\((${name} - \\lambda I)\\mathbf{x} = \\mathbf{0}\\)`, body, false);
    });
    html += block('Steps', details(`The matrix \\(${name}\\)`, matrixSteps(st, mm, B).html, false) +
      (cp ? details(`The characteristic polynomial \\(\\det(${name} - \\lambda I)\\), by cofactor expansion`, cp.html, true)
        : `<p class="tl-muted">The characteristic polynomial of a ${n} × ${n} matrix is computed without showing the cofactor expansion; that would be too many steps.</p>`) +
      `<p>For each eigenvalue, the eigenvectors are the nonzero solutions of \\((${name} - \\lambda I)\\mathbf{x} = \\mathbf{0}\\):</p>` + per.join(''));
  }
  const tex = [`% The matrix of T`, R`\[ ${name} = ${L.texMatrix(M)} \]`, `% ${poly.replace(/\\left|\\right/g, '')}`, `% eigenvalues: ${ev.values.map(lamTeX).join(', ')}`];
  if (cp) tex.push('% The characteristic polynomial, by cofactor expansion', cp.tex);
  else tex.push(R`\[ ${poly} \]`);
  ev.values.filter(v => v.exact).forEach(v => tex.push(R`\[ \lambda = ${lamTeX(v)}: \quad \left\{ ${v.inV.map(vTeX).join(R`,\; `)} \right\} \]`));
  if (dTeX) tex.push(R`\[ ${dTeX} \]`);
  return { html, tex };
}

// ---------------------------------------------------------------- the inverse
// TeX of the element of V whose coordinates are the linear forms N·w (names: TeX of the w's)
function formulaTeX(V, N, names, X) {
  const forms = N.map(row => ({ tex: lincomb(row, names), terms: row.filter(v => !v.isZero()).length }));
  if (V.kind === 'R') return V.n === 1 ? forms[0].tex : R`\begin{bmatrix}${forms.map(f => f.tex).join(R` \\ `)}\end{bmatrix}`;
  if (V.kind === 'M') return R`\begin{bmatrix}${Array.from({ length: V.m }, (_, i) => forms.slice(i * V.n, (i + 1) * V.n).map(f => f.tex).join(' & ')).join(R` \\ `)}\end{bmatrix}`;
  const ts = [];
  forms.forEach((f, k) => {
    if (!f.terms) return;
    const pow = k === 0 ? '' : k === 1 ? X : `${X}^{${k}}`;
    if (k === 0) ts.push(f.tex);
    else if (f.terms > 1) ts.push(R`\left(${f.tex}\right)${pow}`);
    else ts.push(`${f.tex}${pow}`);
  });
  return ts.length ? ts.map((t, i) => (i === 0 ? t : t.startsWith('-') ? `- ${t.slice(1)}` : `+ ${t}`)).join(' ') : '0';
}
// a general element of W, with names for its coordinates; polys: the answer is a polynomial in X,
// so the names avoid x
function generalElement(W, X, polys) {
  let names;
  if (W.kind === 'R' && !polys) names = W.n <= 3 ? ['x', 'y', 'z'].slice(0, W.n) : Array.from({ length: W.n }, (_, i) => `x_{${i + 1}}`);
  else if (W.kind === 'R') names = W.n <= 4 ? ['a', 'b', 'c', 'd'].slice(0, W.n) : Array.from({ length: W.n }, (_, i) => `a_{${i + 1}}`);
  else if (W.kind === 'P') names = W.n <= 3 ? ['a', 'b', 'c', 'd'].slice(0, W.n + 1) : Array.from({ length: W.n + 1 }, (_, i) => `a_{${i}}`);
  else names = W.m * W.n <= 4 ? ['a', 'b', 'c', 'd'].slice(0, W.m * W.n) : Array.from({ length: W.m * W.n }, (_, i) => `a_{${Math.floor(i / W.n) + 1}${i % W.n + 1}}`);
  const tex = W.kind === 'R' ? (W.n === 1 ? names[0] : names.join(', ')) : formulaTeX(W, names.map((_, i) => names.map((__, j) => (i === j ? L.Q.ONE : L.Q.ZERO))), names, X);
  return { names, tex: W.kind === 'M' ? R`\left(${tex}\right)` : `(${tex})` };
}
function opInverse() {
  const st = need(mapState), { rule: { F }, V, W, B, C, X } = st;
  if (B.k !== C.k) fail(R`\(${F}\) can be invertible only if \(\dim V = \dim W\); here they are ${B.k} and ${C.k}.`);
  const mm = matrixOf(st, C), M = mm.M, name = matName(st, C), n = M.length;
  const inv = L.inverse(M);
  const aug = M.map((row, i) => [...row, ...L.identity(n)[i]]);
  const invName = C === B ? R`[${F}^{-1}]_{\mathcal{B}}` : R`[${F}^{-1}]_{${cal(C.letter)}}^{\mathcal{B}}`;
  let html;
  const tex = ['% The inverse of T', R`\[ ${name} = ${L.texMatrix(M)} \]`, stepsTeX(inv.steps, aug, n)];
  if (!inv.invertible) {
    html = block('Result', `<p><b>${F} is not invertible.</b> Its matrix \\(${name}\\) has rank ${inv.rank} &lt; ${n}, so \\(\\ker ${F} \\neq \\{\\mathbf{0}\\}\\): ${F} is neither one-to-one nor onto. “Kernel and range” shows the kernel.</p>` + disp(R`${name} = ${L.texMatrix(M)}`));
  } else {
    html = block('Result', disp(R`${invName} = \left(${name}\right)^{-1} = ${L.texMatrix(inv.inv)}`) +
      `<p>${basesSentence(st, C)} The inverse of the matrix of ${F} is the matrix of \\(${F}^{-1}\\), with the roles of the bases exchanged.</p>`);
    if (B.full && C.full) {
      // the standard matrix of T⁻¹: P_B · M⁻¹ · P_C⁻¹ (P: the vectors of a basis as columns)
      const PB = colsOf(B.vecs, V.dim), PCinv = L.inverse(colsOf(C.vecs, W.dim)).inv;
      const N = L.matMul(L.matMul(PB, inv.inv), PCinv);
      const g = generalElement(W, X, V.kind === 'P');
      const formula = R`${F}^{-1}${g.tex} = ${formulaTeX(V, N, g.names, X)}`;
      html += block('A formula', disp(formula) + `<p>Check: \\(${F}(${F}^{-1}(\\mathbf{w})) = \\mathbf{w}\\) for every \\(\\mathbf{w}\\) in \\(W\\).</p>`);
      tex.push(R`\[ ${invName} = ${L.texMatrix(inv.inv)} \]`, R`\[ ${formula} \]`);
    } else tex.push(R`\[ ${invName} = ${L.texMatrix(inv.inv)} \]`);
  }
  if (showSteps()) {
    html += block('Steps', details(`The matrix \\(${name}\\)`, matrixSteps(st, mm, C).html, false) +
      details(R`Row reduce \([M \mid I]\), with \(M = ${name}\)`, disp(R`[M \mid I] = ${L.texMatrix(aug, n)}`) + stepsHTML(inv.steps, aug, n), true));
  }
  return { html, tex };
}

// ---------------------------------------------------------------- change of basis
const Pname = (to, from) => R`[I]_{${cal(from)}}^{${cal(to)}}`;      // [I]_B^C: B-coordinates to C-coordinates
function coordsIn(Bs, c, what) {        // [x]_B by row reducing [b_1 … b_k | x]
  const aug = Array.from({ length: c.length }, (_, i) => [...Bs.vecs.map(b => b.c[i]), c[i]]);
  const red = L.rowReduce(aug, { reduced: true, cols: Bs.k });
  if (red.A.slice(Bs.k).some(r => !r[Bs.k].isZero())) fail(R`${what} is not in the span of \(${cal(Bs.letter)}\), so it has no coordinates relative to \(${cal(Bs.letter)}\).`);
  return { x: red.A.slice(0, Bs.k).map(r => r[Bs.k]), aug, red };
}
function changeMatrix(st) {               // P_{C←B}: row reduce [C | B]
  const { V, B, C } = st, k = B.k;
  const aug = Array.from({ length: V.dim }, (_, i) => [...C.vecs.map(c => c.c[i]), ...B.vecs.map(b => b.c[i])]);
  const red = L.rowReduce(aug, { reduced: true, cols: k });
  for (let j = 0; j < k; j++) {
    if (red.A.slice(k).some(r => !r[k + j].isZero())) fail(R`\(\mathbf{b}_{${j + 1}} = ${B.vecs[j].tex}\) is not in the span of \(\mathcal{C}\), so \(\mathcal{B}\) and \(\mathcal{C}\) are not bases of the same subspace.`);
  }
  return { P: red.A.slice(0, k).map(r => r.slice(k)), aug, red };
}
function opChange() {
  const st = need(cobState), { V, B, C } = st, k = B.k;
  const ch = changeMatrix(st), P = ch.P;
  const back = L.inverse(P);
  const cols = R`\left[\, ${seqTeX(j => R`{}[\mathbf{b}_{${j}}]_{\mathcal{C}}`, k)} \,\right]`;
  let html = block('Result', disp(R`${Pname('C', 'B')} = ${cols} = ${L.texMatrix(P)}`) +
    `<p>Its columns are the coordinate vectors of the vectors of \\(\\mathcal{B}\\) relative to \\(\\mathcal{C}\\), and for every \\(\\mathbf{x}\\) in ${B.full ? '\\(V\\)' : 'the subspace'}, \\([\\mathbf{x}]_{\\mathcal{C}} = ${Pname('C', 'B')}\\,[\\mathbf{x}]_{\\mathcal{B}}\\). In the other direction:</p>` +
    disp(R`${Pname('B', 'C')} = \left(${Pname('C', 'B')}\right)^{-1} = ${L.texMatrix(back.inv)}`) +
    `<p>Here ${basisWords(B)}, and ${basisWords(C)}.</p>` +
    (C.std ? `<p>Since \\(\\mathcal{C}\\) is the standard basis, the columns of \\(${Pname('C', 'B')}\\) are just the coordinate vectors of the vectors of \\(\\mathcal{B}\\).</p>` : ''));
  if (showSteps()) {
    const bInv = back.steps ? details(R`The inverse: row reduce \([P \mid I]\)`, disp(L.texMatrix(P.map((r, i) => [...r, ...L.identity(k)[i]]), k)) + stepsHTML(back.steps, P.map((r, i) => [...r, ...L.identity(k)[i]]), k), false) : '';
    html += block('Steps', details(R`Row reduce \([\, ${seqTeX(j => R`\mathbf{c}_{${j}}`, k)} \mid ${seqTeX(j => R`\mathbf{b}_{${j}}`, k)} \,]\) to \([\, I \mid ${Pname('C', 'B')} \,]\)`,
      `<p>The columns are the coordinate vectors of the vectors of \\(\\mathcal{C}\\), then those of \\(\\mathcal{B}\\), relative to the standard basis of \\(${V.tex}\\).</p>` +
      disp(L.texMatrix(ch.aug, k)) + stepsHTML(ch.red.steps, ch.aug, k), true) + bInv);
  }
  const tex = ['% The change-of-coordinates matrix from B to C: row reduce [C | B]', stepsTeX(ch.red.steps, ch.aug, k),
    R`\[ ${Pname('C', 'B')} = ${L.texMatrix(P)}, \qquad ${Pname('B', 'C')} = ${L.texMatrix(back.inv)} \]`];
  return { html, tex };
}
function opCoords() {
  const st = need(cobState), { B, C, x } = st;
  if (!x) fail('Type a vector x first.');
  const what = R`\(\mathbf{x} = ${x.tex}\)`;
  const inB = coordsIn(B, x.c, what), inC = coordsIn(C, x.c, what);
  const P = changeMatrix(st).P;
  const check = L.matMul(P, inB.x.map(v => [v])).map(r => r[0]);
  const ok = check.every((v, i) => v.sub(inC.x[i]).isZero());
  // x as a combination of the vectors of each basis that is not the standard one
  const says = [[B, inB.x], [C, inC.x]].filter(([Bs]) => !Bs.std).map(([Bs, xs]) => R`\(\mathbf{x} = ${lincomb(xs, Bs.vecs.map((_, j) => vname(Bs.letter, j)))}\)`);
  let html = block('Result',
    disp(R`[\mathbf{x}]_{\mathcal{B}} = ${L.texVector(inB.x)}, \qquad [\mathbf{x}]_{\mathcal{C}} = ${L.texVector(inC.x)}`) +
    `<p>${says.length ? `That is, ${says.join(' and ')}, where` : 'Here'} ${basisWords(B)}, and ${basisWords(C)}.</p>` +
    `<p>Check with the change-of-coordinates matrix: \\(${Pname('C', 'B')}\\,[\\mathbf{x}]_{\\mathcal{B}} = ${L.texMatrix(P)}${L.texVector(inB.x)} = ${L.texVector(check)}\\)${ok ? R` \(= [\mathbf{x}]_{\mathcal{C}}\)` : ''}.</p>`);
  if (showSteps()) {
    const one = (Bs, r) => (Bs.std ? `<p>\\(${cal(Bs.letter)}\\) is the standard basis, so the coordinates can be read off from \\(\\mathbf{x}\\).</p>` : disp(L.texMatrix(r.aug, Bs.k)) + stepsHTML(r.red.steps, r.aug, Bs.k));
    html += block('Steps', details(R`\([\mathbf{x}]_{\mathcal{B}}\): row reduce \([\, ${seqTeX(j => R`\mathbf{b}_{${j}}`, B.k)} \mid \mathbf{x} \,]\)`, one(B, inB), true) +
      details(R`\([\mathbf{x}]_{\mathcal{C}}\): row reduce \([\, ${seqTeX(j => R`\mathbf{c}_{${j}}`, C.k)} \mid \mathbf{x} \,]\)`, one(C, inC), true));
  }
  const tex = ['% Coordinates of x relative to B and to C', stepsTeX(inB.red.steps, inB.aug, B.k), stepsTeX(inC.red.steps, inC.aug, C.k),
    R`\[ [\mathbf{x}]_{\mathcal{B}} = ${L.texVector(inB.x)}, \qquad [\mathbf{x}]_{\mathcal{C}} = ${L.texVector(inC.x)} \]`];
  return { html, tex };
}

// ---------------------------------------------------------------- S∘T
function opCompose() {
  const st = need(mapState);
  if (!st.S) fail(st.sError || 'Type a second map S : W → U first.');
  const { rule: T, S: Sr, V, W, U, B, C, X } = st;
  const D = readBasis('std', '', U, X, 'D');
  const cC = cal(C.letter);
  const mT = matrixOf(st, C), stS = { rule: Sr, V: W, W: U, B: C, X: Sr.X || X }, mS = matrixOf(stS, D);
  const prod = L.matMul(mS.M, mT.M);
  const ST = { F: R`(${Sr.F} \circ ${T.F})`, X, V, W: U, apply: c => Sr.apply(S.coords(W, T.apply(c))) };
  const direct = matrixOf({ ...st, rule: ST, W: U }, D).M;
  const ok = direct.every((r, i) => r.every((v, j) => v.sub(prod[i][j]).isZero()));
  const Astd = matrixOf({ ...st, rule: ST, W: U, B: readBasis('std', '', V, X, 'E') }, D).M;
  const formula = S.formulaOf(R`(${Sr.F} \circ ${T.F})`, V, U, Astd, X).tex;
  const nT = C === B ? R`[${T.F}]_{\mathcal{B}}` : R`[${T.F}]_{\mathcal{B}}^{${cC}}`;
  const nS = R`[${Sr.F}]_{${cC}}^{\mathcal{D}}`, nST = R`[${Sr.F} \circ ${T.F}]_{\mathcal{B}}^{\mathcal{D}}`;
  let html = block('Result',
    disp(R`${nST} = ${nS}\,${nT} = ${L.texMatrix(mS.M)}${L.texMatrix(mT.M)} = ${L.texMatrix(prod)}`) +
    `<p>The matrix of a composition is the product of the matrices, in the same order: \\(${Sr.F} \\circ ${T.F}\\) means “first \\(${T.F}\\), then \\(${Sr.F}\\)”. Here ${C === B ? `${basisWords(B)}, for both V and W` : `${basisWords(B)}; ${basisWords(C)}`}; and \\(\\mathcal{D}\\) is the standard basis of \\(U = ${U.tex}\\).${ok ? ` Check: applying \\(${Sr.F} \\circ ${T.F}\\) to the vectors of \\(\\mathcal{B}\\) directly gives the same matrix.` : ''}</p>` +
    `<p>The formula:</p>` + disp(formula) +
    (S.sameSpace(V, U) && S.sameSpace(V, W) ? `<p class="tl-muted">In general \\(${Sr.F} \\circ ${T.F} \\neq ${T.F} \\circ ${Sr.F}\\), as matrix products do not commute.</p>` : ''));
  if (showSteps()) {
    const sT = matrixSteps(st, mT, C), sS = matrixSteps(stS, mS, D);
    const fixS = h => (C.letter === 'B' ? h : h.replace(/\\mathcal\{B\}/g, cC).replace(/\\mathbf\{b\}/g, R`\mathbf{c}`));
    html += block('Steps', details(R`The matrix of \(${T.F}\): \(${nT}\)`, sT.html + disp(R`${nT} = ${L.texMatrix(mT.M)}`), false) +
      details(R`The matrix of \(${Sr.F}\): \(${nS}\)`, fixS(sS.html) + disp(R`${nS} = ${L.texMatrix(mS.M)}`), false));
  }
  return { html, tex: ['% The matrix of S o T is the product of the matrices', R`\[ ${nST} = ${nS}\,${nT} = ${L.texMatrix(mS.M)}${L.texMatrix(mT.M)} = ${L.texMatrix(prod)} \]`, R`\[ ${formula} \]`] };
}

// ---------------------------------------------------------------- the dual basis of B
// f_i(x) = the i-th coordinate of x relative to B; with P = [b_1 ⋯ b_n], the coefficients of f_i
// (on the standard coordinates of x) are row i of P⁻¹
function opDual() {
  const st = need(cobState), { V, B, X } = st, n = V.dim;
  if (!B.full) fail(R`A dual basis needs a basis of all of \(V\); \(\mathcal{B}\) has ${B.k} vectors and \(\dim V = ${n}\).`);
  const P = colsOf(B.vecs, n), r = L.inverse(P), Pinv = r.inv;
  const fs = Pinv.map((row, i) => S.formulaOf(`f_{${i + 1}}`, V, S.makeSpace('R', 1), [row], X).tex);
  const names = seqTeX(j => `f_{${j}}`, n, ', ');
  const aug = P.map((row, i) => [...row, ...L.identity(n)[i]]);
  let html = block('Result',
    `<p>The dual basis \\(\\mathcal{B}^* = \\{${names}\\}\\) of \\(V^*\\) is given by \\(f_i(\\mathbf{b}_j) = 1\\) if \\(i = j\\) and \\(0\\) if \\(i \\neq j\\). So \\(f_i(\\mathbf{x})\\) is the \\(i\\)-th coordinate of \\(\\mathbf{x}\\) relative to \\(\\mathcal{B}\\): \\(\\mathbf{x} = f_1(\\mathbf{x})\\mathbf{b}_1 + \\dots + f_n(\\mathbf{x})\\mathbf{b}_n\\).</p>` +
    disp(R`\begin{aligned} ${fs.map(f => f.replace(' = ', ' &= ')).join(R` \\[0.6ex] `)} \end{aligned}`) +
    `<p>Here ${basisWords(B)}.${B.std ? ' For the standard basis, the dual basis picks out the coordinates.' : ''}</p>`);
  if (showSteps()) {
    const vals = Pinv.map((row, i) => B.vecs.map(b => row.reduce((s2, c, k) => s2.add(c.mul(b.c[k])), L.Q.ZERO)));
    html += block('Steps', `<p>Write each \\(f_i\\) by its values on the standard coordinates of \\(\\mathbf{x}\\): \\(f_i(\\mathbf{x}) = \\mathbf{r}_i \\cdot [\\mathbf{x}]\\), with \\(\\mathbf{r}_i\\) a row of numbers. The conditions \\(f_i(\\mathbf{b}_j) = \\delta_{ij}\\) say that the matrix with rows \\(\\mathbf{r}_i\\), times \\(P = [\\, ${seqTeX(j => R`\mathbf{b}_{${j}}`, n)} \\,]\\), is \\(I\\). So the rows \\(\\mathbf{r}_i\\) are the rows of \\(P^{-1}\\):</p>` +
      disp(R`P = ${L.texMatrix(P)}, \qquad P^{-1} = ${L.texMatrix(Pinv)}`) +
      details(R`\(P^{-1}\): row reduce \([P \mid I]\)`, disp(L.texMatrix(aug, n)) + stepsHTML(r.steps, aug, n), false) +
      `<p>Check: the values \\(f_i(\\mathbf{b}_j)\\) (row \\(i\\), column \\(j\\)) are</p>` + disp(L.texMatrix(vals)));
  }
  const tex = ['% The dual basis of B: the rows of P^{-1}', stepsTeX(r.steps, aug, n), R`\begin{align*}` + '\n' + fs.map(f => f.replace(' = ', ' &= ')).join(' \\\\\n') + '\n' + R`\end{align*}`];
  return { html, tex };
}

export const MAP_OPS = { 'map-matrix': opMatrix, 'map-kernel': opKernel, 'map-eigen': opEigen, 'map-inverse': opInverse, 'map-compose': opCompose, 'cob-matrix': opChange, 'cob-coords': opCoords, 'cob-dual': opDual };
export const MAP_TITLES = { 'map-matrix': 'The matrix of T', 'map-kernel': 'Kernel and range of T', 'map-eigen': 'Eigenvalues and eigenvectors of T', 'map-inverse': 'The inverse of T', 'map-compose': 'Composition S∘T', 'cob-matrix': 'Change-of-coordinates matrix', 'cob-coords': 'Coordinates of x', 'cob-dual': 'The dual basis' };

// ---------------------------------------------------------------- setting up the two tabs
function loadMapExample(e) {
  setSpace('lm-v', e.V);
  setSpace('lm-w', e.W);
  $('lm-rule').value = e.rule;
  $('lm-b-kind').value = e.B ? 'own' : 'std';
  $('lm-b').value = e.B || '';
  $('lm-c-kind').value = e.C ? 'own' : e.W === 'same' ? 'same' : 'std';
  $('lm-c').value = e.C || '';
  setSpace('lm-u', e.U || 'same');
  $('lm-s').value = e.S || '';
}
function loadCobExample(e) {
  setSpace('cb-v', e.V);
  $('cb-b-kind').value = e.B === 'std' ? 'std' : 'own';
  $('cb-b').value = e.B === 'std' ? '' : e.B;
  $('cb-c-kind').value = e.C === 'std' ? 'std' : 'own';
  $('cb-c').value = e.C === 'std' ? '' : e.C;
  $('cb-x').value = e.x || '';
}
export function initMaps() {
  document.querySelectorAll('[data-space]').forEach(el => { el.innerHTML = pickerHTML(el.dataset.space, el.hasAttribute('data-same') && (el.dataset.same || 'V')); });   // all tabs
  const fill = (sel, ex) => { sel.insertAdjacentHTML('beforeend', Object.entries(ex).map(([k, e]) => `<option value="${k}">${esc(e.label)}</option>`).join('')); };
  fill($('lm-example'), MAP_EXAMPLES);
  fill($('cb-example'), COB_EXAMPLES);
  loadMapExample(MAP_EXAMPLES.deriv);
  loadCobExample(COB_EXAMPLES.r2);
  const debounce = f => { let t; return () => { clearTimeout(t); t = setTimeout(f, 250); }; };
  const later = { map: debounce(readMap), cob: debounce(readCob) };
  const now = { map: readMap, cob: readCob };
  $('la-panel-map').addEventListener('input', e => (e.target.matches('textarea, input[type="text"]') ? later.map() : now.map()));
  $('la-panel-map').addEventListener('change', e => { if (e.target.id !== 'lm-example' && !e.target.classList.contains('la-steps-box')) now.map(); });
  $('la-panel-basis').addEventListener('input', e => (e.target.matches('textarea, input[type="text"]') ? later.cob() : now.cob()));
  $('la-panel-basis').addEventListener('change', e => { if (e.target.id !== 'cb-example' && !e.target.classList.contains('la-steps-box')) now.cob(); });
  $('lm-example').addEventListener('change', e => { const x = MAP_EXAMPLES[e.target.value]; if (x) { loadMapExample(x); now.map(); } e.target.value = ''; });
  $('cb-example').addEventListener('change', e => { const x = COB_EXAMPLES[e.target.value]; if (x) { loadCobExample(x); now.cob(); } e.target.value = ''; });
  readMap();
  readCob();
}
