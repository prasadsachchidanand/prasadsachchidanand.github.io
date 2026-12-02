/*
 * Linear algebra calculator: echelon forms, rank, null space (Ax = 0) or Ax = b, inverse,
 * determinant, eigenvalues and eigenvectors, and diagonalization, with every step.
 * All arithmetic is exact (la-core.js); results are shown with MathJax and can be copied as LaTeX
 * or as Typst (typst.js converts the LaTeX); copy-part.js copies a selected part of an answer.
 */
import * as L from './la-core.js';
import { documentToTypst } from './typst.js';
import { MAP_OPS, MAP_TITLES, initMaps } from './maps.js';
import { VEC_OPS, VEC_TITLES, initVectors } from './vectors.js';
import { AR_OPS, AR_TITLES, initArith } from './arith.js';
import { opLU, opQR, opLeastSquares, opOrthDiag, opSVD } from './factor.js';
import { opAdjugate, opCramer, opElementary, opMinPoly, opJordan, opProps, opPowerN } from './more.js';
import { opRowOps, rowOpsAction } from './rowops.js';
import { initPartCopy } from './copy-part.js';
import { InputError } from './spaces.js';
import { esc, showSteps, NARROW, disp, stepsHTML, stepsTeX, block, details, boxedPivots, vecList, integerMultiple, cleared, lamTeX, factoredTeX, charPolySteps, cofactorDetSteps, typeset } from './show.js';

const $ = id => document.getElementById(id);
const MAX = 8, MAX_EIGEN = 6;
const EXAMPLES = {
  inv: '2 1 1\n1 3 2\n1 0 0',
  rank: '1 2 0 3\n2 4 1 7\n3 6 1 10',
  sing: '1 2 3\n4 5 6\n7 8 9',
  diag: '4 -1 6\n2 1 6\n2 -1 8',
  notdiag: '2 4 3\n-4 -6 -3\n3 3 1',
  complex: '0.5 -0.6\n0.75 1.1',
  system: '1 2 -1 | 4\n2 1 1 | 5\n1 -1 2 | 1',
  fractions: '1/2 1/3\n1/4 1/5',
  fib: '1 1\n1 0',
};

let parsed = null;          // { M, bar } of the box, or null
let tex = [];               // the LaTeX of the current answer, for "Copy LaTeX" (and "Copy Typst")
let hidePartCopy = () => {};   // hides the bar for copying a selected part (copy-part.js)

// ---------------------------------------------------------------- reading the matrix
function readMatrix() {
  const box = $('la-input').value;
  try {
    const { M, bar } = L.parseMatrix(box);
    if (M.length > MAX || M[0].length > MAX + 1) throw new Error(`Please use at most ${MAX} rows and ${MAX} columns.`);
    parsed = { M, bar };
    const m = M.length, n = bar >= 0 ? bar : M[0].length;
    $('la-size').textContent = bar >= 0 ? `[A | b] with A of size ${m} × ${n}` : `A is ${m} × ${n}${m === n ? ' (square)' : ''}`;
    $('la-size').dataset.kind = 'ok';
    $('la-preview').innerHTML = `\\[ ${bar >= 0 ? '[A \\mid b]' : 'A'} = ${L.texMatrix(M, bar)} \\]`;
    typeset($('la-preview'));
  } catch (e) {
    parsed = null;
    $('la-size').textContent = String(e.message || e);
    $('la-size').dataset.kind = 'error';
    $('la-preview').innerHTML = '';
  }
  $('la-solve').innerHTML = parsed && parsed.bar >= 0 ? '<i class="fas fa-equals"></i> Solve Ax = b' : '<i class="fas fa-equals"></i> Solve Ax = 0 (null space)';
  document.querySelectorAll('#la-panel-matrix [data-op]').forEach(b => { b.disabled = !parsed; });
}

const xName = j => `x_{${j + 1}}`;
const PARAMS = ['s', 't', 'u', 'v', 'w', 'r', 'p', 'q'];

// x = s v1 + t v2 (+ p)
function generalSolution(basis, free, particular) {
  const parts = [];
  if (particular && particular.some(v => !v.isZero())) parts.push(L.texVector(particular));
  basis.forEach((v, k) => parts.push(`${free.length <= PARAMS.length ? PARAMS[k] : xName(free[k])}\\,${L.texVector(v)}`));
  return parts.length ? parts.join(' + ') : L.texVector((particular || basis[0]).map(() => L.Q.ZERO));
}
const free = (n, pivots) => [...Array(n).keys()].filter(j => !pivots.some(p => p[1] === j));

// ---------------------------------------------------------------- the operations
function opEchelon(M, reduced) {
  const r = L.rowReduce(M, { reduced });
  const steps = reduced ? r.steps : r.steps.slice(0, r.forward);
  const name = reduced ? 'reduced row echelon form' : 'row echelon form';
  const R = reduced ? r.A : r.A;
  const pivCols = r.pivots.map(p => p[1] + 1).join(', ') || 'none';
  let html = block('Result', disp(`${reduced ? 'R' : 'U'} = ${L.texMatrix(boxedPivots(R, r.pivots))}`) +
    `<p>The pivots are boxed; they are in column${r.pivots.length === 1 ? '' : 's'} ${pivCols}.` +
    (reduced ? ' The reduced echelon form of a matrix is unique.' : ' An echelon form is not unique, but its pivot positions are.') + '</p>');
  if (showSteps()) html += block('Steps', details(`${steps.length} row operation${steps.length === 1 ? '' : 's'}`, disp(`A = ${L.texMatrix(M)}`) + stepsHTML(steps, M), true));
  tex = [`% The ${name} of A`, stepsTeX(steps, M)];
  return html;
}

function opRank(M) {
  const r = L.rowReduce(M, { reduced: true });
  const m = M.length, n = M[0].length, k = r.pivots.length;
  const cols = r.pivots.map(p => M.map(row => row[p[1]]));
  const rows = r.A.slice(0, k);
  let html = block('Result', disp(`\\operatorname{rank} A = ${k}, \\qquad \\dim \\operatorname{Nul} A = ${n} - ${k} = ${n - k}`) +
    `<p>The rank is the number of pivots in an echelon form. Rank–nullity: rank + nullity = ${n}, the number of columns.</p>` +
    (k ? `<p><b>Basis of the column space</b> (the pivot columns of A itself):</p>${disp(`\\left\\{ ${vecList(cols)} \\right\\}`)}` +
      `<p><b>Basis of the row space</b> (the nonzero rows of the reduced echelon form):</p>${disp(`\\left\\{ ${rows.map(rw => `\\begin{bmatrix}${rw.map(v => v.toTeX()).join(' & ')}\\end{bmatrix}`).join(',\\; ')} \\right\\}`)}` : '<p>A is the zero matrix.</p>'));
  if (showSteps()) html += block('Steps', details('Row reduce A', disp(`A = ${L.texMatrix(M)}`) + stepsHTML(r.steps, M) + disp(`R = ${L.texMatrix(boxedPivots(r.A, r.pivots))}`), false));
  tex = [`% rank A = ${k}, nullity = ${n - k}`, stepsTeX(r.steps, M)];
  return html;
}

function equationsTeX(R, pivots, n, withB) {
  const fr = free(n, pivots);
  return pivots.map(([r, c]) => {
    const terms = [];                         // { neg, body }
    if (withB && !R[r][n].isZero()) { const b = R[r][n]; terms.push({ neg: b.sign() < 0, body: (b.sign() < 0 ? b.neg() : b).toTeX() }); }
    fr.forEach(f => {
      const a = R[r][f].neg();
      if (a.isZero()) return;
      const neg = a.sign() < 0, abs = neg ? a.neg() : a;
      terms.push({ neg, body: `${abs.isOne() ? '' : abs.toTeX()}${xName(f)}` });
    });
    const rhs = terms.length ? terms.map((t, i) => (i === 0 ? (t.neg ? '-' : '') + t.body : `${t.neg ? '-' : '+'} ${t.body}`)).join(' ') : '0';
    return `${xName(c)} &= ${rhs}`;
  }).join(' \\\\ ');
}

function opSolve(M, bar) {
  if (bar >= 0) {
    const n = bar, s = L.solve(M, n);
    let html;
    if (!s.consistent) {
      html = block('Result', '<p>The system is <b>inconsistent</b> (no solution): the reduced echelon form has a row [0 … 0 | c] with c ≠ 0, which says 0 = c.</p>' + disp(L.texMatrix(s.R, bar)));
    } else {
      const fr = s.free;
      html = block('Result', `<p>The system is consistent${fr.length ? `; ${fr.map(xName).map(x => `\\(${x}\\)`).join(', ')} ${fr.length === 1 ? 'is a free variable' : 'are free variables'}, so there are infinitely many solutions` : ' and has exactly one solution'}.</p>` +
        (s.pivots.length ? disp(`\\begin{aligned} ${equationsTeX(s.R, s.pivots, n, true)} \\end{aligned}`) : '') +
        `<p>${fr.length ? 'General solution (one parameter for each free variable):' : 'Solution:'}</p>` +
        disp(`x = ${generalSolution(s.basis, fr, s.particular)}`));
    }
    if (showSteps()) html += block('Steps', details('Row reduce [A | b]', disp(`[A \\mid b] = ${L.texMatrix(M, bar)}`) + stepsHTML(s.steps, M, bar), true));
    tex = ['% Solve Ax = b', stepsTeX(s.steps, M, bar)];
    return html;
  }
  const n = M[0].length, ns = L.nullSpace(M);
  let html;
  if (!ns.basis.length) {
    html = block('Result', `<p>Every column has a pivot, so the only solution of \\(Ax = 0\\) is \\(x = 0\\): \\(\\operatorname{Nul} A = \\{0\\}\\) and the columns of A are linearly independent.</p>`);
  } else {
    const ints = ns.basis.map(integerMultiple);
    html = block('Result', `<p>The free variables are ${ns.free.map(xName).map(x => `\\(${x}\\)`).join(', ')}. From the reduced echelon form:</p>` +
      (ns.pivots.length ? disp(`\\begin{aligned} ${equationsTeX(ns.R, ns.pivots, n, false)} \\end{aligned}`) : '') +
      '<p>General solution:</p>' + disp(`x = ${generalSolution(ns.basis, ns.free, null)}`) +
      `<p><b>Basis of \\(\\operatorname{Nul} A\\)</b> (dimension ${ns.basis.length}):</p>` + disp(`\\left\\{ ${vecList(ns.basis)} \\right\\}`) +
      (ints.some(Boolean) ? `<p>Clearing fractions also gives a basis:</p>${disp(`\\left\\{ ${vecList(ns.basis.map((v, i) => ints[i] || v))} \\right\\}`)}` : ''));
  }
  if (showSteps()) html += block('Steps', details('Row reduce A', disp(`A = ${L.texMatrix(M)}`) + stepsHTML(ns.steps, M) + disp(`R = ${L.texMatrix(boxedPivots(ns.R, ns.pivots))}`), true));
  tex = ['% Solve Ax = 0', stepsTeX(ns.steps, M)];
  return html;
}

function needSquare(M, what) {
  if (M.length !== M[0].length) throw new Error(`${what} needs a square matrix; A is ${M.length} × ${M[0].length}.`);
}

function opInverse(M) {
  needSquare(M, 'The inverse');
  const n = M.length, r = L.inverse(M);
  const aug = M.map((row, i) => [...row, ...L.identity(n)[i]]);
  let html = r.invertible
    ? block('Result', disp(`A^{-1} = ${L.texMatrix(r.inv)}`) + `<p>Row reducing \\([A \\mid I]\\) turned the left half into \\(I\\); the right half is \\(A^{-1}\\).</p>`)
    : block('Result', `<p><b>A is not invertible</b>: its rank is ${r.rank} &lt; ${n}, so the left half of \\([A \\mid I]\\) cannot be reduced to \\(I\\) (equivalently, \\(\\det A = 0\\)).</p>`);
  if (showSteps()) html += block('Steps', details('Row reduce [A | I]', disp(`[A \\mid I] = ${L.texMatrix(aug, n)}`) + stepsHTML(r.steps, aug, n), true));
  tex = ['% Row reduce [A | I]', stepsTeX(r.steps, aug, n)];
  return html;
}

function opDet(M) {
  needSquare(M, 'The determinant');
  const n = M.length, r = L.determinant(M);
  const diag = r.U.map((row, i) => row[i]);
  const factors = diag.map(v => (v.toTeX().startsWith('-') || v.toTeX().includes('frac') ? `\\left(${v.toTeX()}\\right)` : v.toTeX())).join(' \\cdot ');
  const sign = r.swaps ? `(-1)^{${r.swaps}} \\cdot ` : '';
  let html = block('Result', disp(`\\det A = ${sign}${factors} = ${r.det.toTeX()}`) +
    `<p>Row replacements do not change the determinant and each row interchange changes its sign (${r.swaps} interchange${r.swaps === 1 ? '' : 's'} here). The echelon form is triangular, so its determinant is the product of its diagonal entries.${r.det.isZero() ? ' Since det A = 0, A is not invertible.' : ' Since det A ≠ 0, A is invertible.'}</p>`);
  const cof = n >= 2 && n <= MAX_EIGEN ? cofactorDetSteps(M) : null;      // the same determinant, by cofactor expansion
  if (showSteps()) {
    html += block('Steps', details('Reduce A to an echelon form, without scaling rows', disp(`A = ${L.texMatrix(M)}`) + stepsHTML(r.steps, M), true) +
      (cof ? details('Another way: cofactor expansion', cof.html, false) : ''));
  }
  tex = [`% det A = ${r.det}`, stepsTeX(r.steps, M)];
  if (cof) tex.push('% The same determinant by cofactor expansion', cof.tex);
  return html;
}


function opEigen(M, diagonalize) {
  needSquare(M, diagonalize ? 'Diagonalization' : 'Eigenvalues');
  if (M.length > MAX_EIGEN) throw new Error(`For eigenvalues, please use at most ${MAX_EIGEN} × ${MAX_EIGEN}.`);
  const ev = L.eigen(M), n = M.length;
  ev.values.forEach(v => { if (v.exact) v.shown = v.basis.map(cleared); });
  const sign = n % 2 ? -1 : 1;
  let html = '';
  const poly = disp(`\\det(A - \\lambda I) = ${L.texPoly(ev.p, sign)}${ev.factors.length > 1 || ev.factors.some(f => f.mult > 1) ? ` = ${factoredTeX(ev)}` : ''}`);
  const rows = ev.values.map(v => `<tr><td>\\(${v.exact ? '' : '\\approx '}${lamTeX(v)}\\)</td><td>${v.alg}</td><td>${v.geo == null ? '?' : v.geo}</td><td>${v.exact ? `\\(${vecList(v.shown)}\\)` : '<span class="tl-muted">only approximate</span>'}</td></tr>`).join('');
  const table = `<div class="la-table"><table><thead><tr><th>Eigenvalue \\(\\lambda\\)</th><th>Algebraic multiplicity</th><th>Geometric multiplicity</th><th>Basis of the eigenspace</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const notes = ['The eigenvectors are scaled to clear fractions; any nonzero multiple of an eigenvector is again an eigenvector.'];
  if (!ev.allExact) notes.push('Some eigenvalues are roots of a polynomial that does not factor over the rationals into factors of degree 1 or 2, so they are shown only approximately.');
  if (!ev.allReal) notes.push('Complex eigenvalues of a real matrix come in conjugate pairs, and so do their eigenvectors.');
  if (!diagonalize) {
    html += block('Characteristic polynomial', poly);
    html += block('Eigenvalues and eigenvectors', table + notes.map(t => `<p class="tl-muted">${esc(t)}</p>`).join(''));
  } else {
    html += block('Characteristic polynomial', poly + table);
  }
  // diagonalization
  let verdict, pdTeX = '';
  const bad = ev.values.find(v => v.geo != null && v.geo < v.alg);
  if (bad) verdict = `<p><b>A is not diagonalizable.</b> For \\(\\lambda = ${lamTeX(bad)}\\) the algebraic multiplicity is ${bad.alg} but the eigenspace has dimension only ${bad.geo}, so A does not have ${n} linearly independent eigenvectors.</p>`;
  else if (ev.diagonalizable === null) verdict = '<p>Some eigenvalues are repeated and known only approximately, so diagonalizability is not decided here.</p>';
  else {
    const over = ev.allReal ? '' : ' over \\(\\mathbb{C}\\), but not over \\(\\mathbb{R}\\) (some eigenvalues are not real)';
    verdict = `<p><b>A is diagonalizable${over}.</b> ${ev.values.every(v => v.alg === 1) ? `It has ${n} distinct eigenvalues.` : 'For every eigenvalue the eigenspace has dimension equal to its multiplicity.'}</p>`;
    if (ev.allExact) {
      const cols = [], lams = [];
      ev.values.forEach(v => v.shown.forEach(b => { cols.push(b); lams.push(v.value); }));
      const P = cols[0].map((_, i) => cols.map(c => c[i]));
      const D = lams.map((l, i) => lams.map((_, j) => (i === j ? l : L.Q.ZERO)));
      pdTeX = `\\[ A = PDP^{-1}, \\qquad P = ${L.texMatrix(P)}, \\quad D = ${L.texMatrix(D)} \\]`;
      verdict += disp(`A = PDP^{-1}, \\qquad P = ${L.texMatrix(P)}, \\quad D = ${L.texMatrix(D)}`) +
        '<p class="tl-muted">The columns of P are the eigenvectors above, in the same order as the eigenvalues on the diagonal of D.</p>';
    }
  }
  if (diagonalize || bad || ev.diagonalizable !== null) html += block(diagonalize ? 'Diagonalization' : 'Is A diagonalizable?', verdict);
  const cp = charPolySteps(M, ev);
  if (showSteps()) {
    const per = ev.values.filter(v => v.exact && v.steps).map(v => details(`\\(\\lambda = ${lamTeX(v)}\\): solve \\((A - \\lambda I)x = 0\\)`,
      disp(`A - (${lamTeX(v)})I = ${L.texMatrix(L.minusLambda(v.field ? L.toField(M, v.field) : M, v.value))}`) +
      stepsHTML(v.steps.steps, null) + `<p>Basis of the eigenspace:</p>` + disp(`\\left\\{ ${vecList(v.basis)} \\right\\}`), false));
    html += block('Steps', `<p>The eigenvalues are the roots of the characteristic polynomial \\(\\det(A - \\lambda I)\\).</p>` +
      details('The characteristic polynomial \\(\\det(A - \\lambda I)\\), by cofactor expansion', cp.html, true) +
      `<p>For each eigenvalue, the eigenvectors are the nonzero solutions of \\((A - \\lambda I)x = 0\\):</p>` + per.join(''));
  }
  tex = [`% det(A - \\lambda I) = ${L.texPoly(ev.p, sign)}`, `% eigenvalues: ${ev.values.map(lamTeX).join(', ')}`, '% The characteristic polynomial, by cofactor expansion', cp.tex];
  if (pdTeX) tex.push(pdTeX);
  return html;
}

// ---------------------------------------------------------------- run
const OPS = {
  ref: M => opEchelon(M, false),
  rref: M => opEchelon(M, true),
  rank: M => opRank(M),
  solve: (M, bar) => opSolve(M, bar),
  inverse: M => opInverse(M),
  det: M => opDet(M),
  eigen: M => opEigen(M, false),
  diag: M => opEigen(M, true),
};
// factor.js: they return { html, tex }
const MORE = { lu: opLU, qr: opQR, lsq: opLeastSquares, orth: opOrthDiag, svd: opSVD,
  adj: opAdjugate, cramer: opCramer, elem: opElementary, minpoly: opMinPoly, jordan: opJordan, props: opProps, rowops: opRowOps, powern: opPowerN };
Object.entries(MORE).forEach(([k, f]) => { OPS[k] = (M, bar) => { const r = f(M, bar); tex = r.tex; return r.html; }; });
const WITH_B = new Set(['solve', 'lsq', 'cramer', 'rowops']);           // these use the column after “|”
const TITLES = { ref: 'Row echelon form', rref: 'Reduced row echelon form', rank: 'Rank, column space and row space', solve: 'Solving the system', inverse: 'Inverse', det: 'Determinant', eigen: 'Eigenvalues and eigenvectors', diag: 'Diagonalization',
  lu: 'LU factorization', qr: 'QR factorization', lsq: 'Least-squares solution', orth: 'Orthogonal diagonalization', svd: 'Singular value decomposition',
  adj: 'Adjugate and inverse', cramer: 'Cramer’s rule', elem: 'A product of elementary matrices', minpoly: 'Characteristic and minimal polynomials', jordan: 'Jordan canonical form', props: 'Properties of A', rowops: 'Row operations by hand', powern: 'A formula for Aⁿ' };

// the tabs: Matrix, Arithmetic (arith.js), Vectors (vectors.js), Linear map and Coordinates (maps.js)
const TABS = ['matrix', 'arith', 'vectors', 'map', 'basis'];
const tabOf = op => (op.startsWith('vec-') ? 'vectors' : op.startsWith('map-') ? 'map' : op.startsWith('cob-') ? 'basis' : op.startsWith('ar-') ? 'arith' : 'matrix');
let tab = 'matrix';
const lastOp = {};          // the last operation on each tab, shown again on coming back to it

function run(op, scroll = true) {
  let html;
  try {
    if (MAP_OPS[op]) ({ html, tex } = MAP_OPS[op]());
    else if (VEC_OPS[op]) ({ html, tex } = VEC_OPS[op]());
    else if (AR_OPS[op]) ({ html, tex } = AR_OPS[op]());
    else {
      if (!parsed) return;
      const { M, bar } = parsed;
      const A = bar >= 0 && !WITH_B.has(op) ? M.map(r => r.slice(0, bar)) : M;
      html = OPS[op](A, WITH_B.has(op) ? bar : -1);
      if (bar >= 0 && !WITH_B.has(op)) html = '<p class="tl-muted">The column after “|” is ignored here; only A is used.</p>' + html;
    }
  } catch (e) {
    if (!(e instanceof InputError)) console.error(e);
    html = `<p class="tl-status" data-kind="error">${e instanceof InputError ? e.message : esc(e.message || e)}</p>`;
    tex = [];
  }
  lastOp[tabOf(op)] = op;
  document.querySelectorAll('[data-op]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.op === op)));
  $('la-title').textContent = TITLES[op] || MAP_TITLES[op] || VEC_TITLES[op] || AR_TITLES[op];
  hidePartCopy();
  $('la-output').innerHTML = html;
  $('la-result').hidden = false;
  $('la-copy').hidden = $('la-copy-typst').hidden = !tex.length;
  $('la-hint').hidden = !/\\[[(]/.test(html);      // nothing to pick out of an answer with no maths
  typeset($('la-output'));
  if (scroll) $('la-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}


const PAGE = 'https://prasadsachchidanand.github.io/miscellaneous/linear-algebra-calculator/';
function copyTeX(typst) {
  const text = typst
    ? `// Linear algebra calculator, ${PAGE}\n${documentToTypst(tex.join('\n'))}\n`
    : `% Linear algebra calculator, ${PAGE}\n% Needs \\usepackage{amsmath}\n${tex.join('\n')}\n`;
  const b = $(typst ? 'la-copy-typst' : 'la-copy');
  const done = () => { const old = b.innerHTML; b.innerHTML = '<i class="fas fa-check"></i> Copied'; setTimeout(() => { b.innerHTML = old; }, 1500); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, () => {});
}

function showTab(name, remember = true) {
  tab = name;
  TABS.forEach(t => {
    $(`la-tab-${t}`).setAttribute('aria-selected', String(t === name));
    $(`la-tab-${t}`).tabIndex = t === name ? 0 : -1;
    $(`la-panel-${t}`).hidden = t !== name;
  });
  if (remember) history.replaceState(null, '', name === 'matrix' ? location.pathname + location.search : `#${name}`);
  if (lastOp[name]) run(lastOp[name], false);
  else $('la-result').hidden = true;
}

function start() {
  let t;
  $('la-input').addEventListener('input', () => { clearTimeout(t); t = setTimeout(readMatrix, 250); });
  $('la-example').addEventListener('change', e => { if (EXAMPLES[e.target.value]) { $('la-input').value = EXAMPLES[e.target.value]; readMatrix(); } e.target.value = ''; });
  document.querySelectorAll('[data-op]').forEach(b => b.addEventListener('click', () => run(b.dataset.op)));
  $('la-copy').addEventListener('click', () => copyTeX(false));
  $('la-copy-typst').addEventListener('click', () => copyTeX(true));
  hidePartCopy = initPartCopy($('la-output'), $('la-result'));
  // "Show the steps": one box on each tab, ticked alike
  const boxes = document.querySelectorAll('.la-steps-box');
  boxes.forEach(b => b.addEventListener('change', () => { boxes.forEach(o => { o.checked = b.checked; }); if (lastOp[tab]) run(lastOp[tab]); }));
  // the eigenvalue steps are laid out for the width of the screen: lay them out again when it changes
  NARROW.addEventListener('change', () => { const op = lastOp[tab]; if (op && /^(eigen|diag|map-eigen|elem|det|cramer|ar-eval)$/.test(op)) run(op, false); });
  TABS.forEach((name, i) => {
    $(`la-tab-${name}`).addEventListener('click', () => showTab(name));
    $(`la-tab-${name}`).addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const next = TABS[(i + d + TABS.length) % TABS.length];
      showTab(next);
      $(`la-tab-${next}`).focus();
    });
  });
  // "Row operations by hand": its form and buttons are in the output; after each action, show it again
  const again = () => { run('rowops', false); const i = $('ro-input'); if (i) i.focus({ preventScroll: true }); };
  $('la-output').addEventListener('submit', e => { if (e.target.id !== 'ro-form') return; e.preventDefault(); rowOpsAction({ kind: 'apply', text: $('ro-input').value }); again(); });
  $('la-output').addEventListener('click', e => {
    const b = e.target.closest('[data-ro]');
    if (!b) return;
    rowOpsAction(b.dataset.ro === 'use' ? { kind: 'apply', text: b.dataset.text } : { kind: b.dataset.ro });
    again();
  });
  initMaps();
  initVectors();
  initArith();
  readMatrix();
  const h = location.hash.slice(1);
  showTab(TABS.includes(h) ? h : 'matrix', false);
}

start();
