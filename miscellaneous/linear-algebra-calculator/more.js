/*
 * More for the matrix of the Matrix tab: the adjugate (and A⁻¹ = adj A / det A), Cramer's rule,
 * A as a product of elementary matrices, the characteristic and minimal polynomials with the
 * Cayley–Hamilton theorem, the Jordan canonical form, and a list of properties of A (trace,
 * symmetric and skew-symmetric parts, orthogonal, nilpotent, definite, …).
 * All exact (la-core.js). Each operation returns { html, tex }.
 */
import * as L from './la-core.js';
import { InputError } from './spaces.js';
import { showSteps, disp, stepsHTML, stepsTeX, block, details, cleared, cofactorDetSteps, NARROW } from './show.js';

const R = String.raw;
const { Q } = L;
const fail = html => { throw new InputError(html); };
const mat = L.texMatrix, vec = L.texVector;
const MAX_SMALL = 6;

const square = (M, what, max = MAX_SMALL) => {
  if (M.length !== M[0].length) fail(`${what} needs a square matrix; \\(A\\) is \\(${M.length} \\times ${M[0].length}\\).`);
  if (M.length > max) fail(`${what} is worked out here for matrices up to \\(${max} \\times ${max}\\).`);
};
const sameM = (A, B) => A.length === B.length && A.every((r, i) => r.every((v, j) => v.sub(B[i][j]).isZero()));
const isZeroM = A => A.every(r => r.every(v => v.isZero()));
const addM = (A, B) => A.map((r, i) => r.map((v, j) => v.add(B[i][j])));
const scaleM = (A, c) => A.map(r => r.map(v => v.mul(c)));
const minor = (M, i, j) => M.filter((_, r) => r !== i).map(r => r.filter((_, c) => c !== j));
const det = M => (M.length ? L.determinant(M).det : Q.ONE);
const I = n => L.identity(n);
// a number as a factor: 3, (-3), \left(\frac{1}{2}\right)
const fac = q => (q.toTeX().includes('frac') ? R`\left(${q.toTeX()}\right)` : q.sign() < 0 ? `(${q.toTeX()})` : q.toTeX());
const vm = M => R`\begin{vmatrix}${M.map(r => r.map(v => v.toTeX()).join(' & ')).join(R` \\ `)}\end{vmatrix}`;
const say = (xs, and = 'and') => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ${and} ${xs[xs.length - 1]}` : xs[0] || '');

// ---------------------------------------------------------------- adjugate
// the cofactors C_ij = (−1)^{i+j} det A_ij, with how each 2 × 2 minor is worked out
function cofactors(M) {
  const n = M.length;
  return M.map((row, i) => row.map((_, j) => {
    const sub = minor(M, i, j), m = det(sub), sign = (i + j) % 2 ? -1 : 1;
    let work = '';
    if (sub.length === 2) work = R`${fac(sub[0][0])} \cdot ${fac(sub[1][1])} - ${fac(sub[0][1])} \cdot ${fac(sub[1][0])}`;
    return { i, j, sub, m, sign, c: sign < 0 ? m.neg() : m, work, n };
  }));
}
function cofactorRow(x) {
  const { i, j, sub, m, sign, c } = x;
  const name = R`C_{${i + 1}${j + 1}}`;
  if (!sub.length) return R`${name} &= 1`;
  const s = sign < 0 ? '-' : '+';
  if (sub.length === 1) {
    const a = `${s}${fac(m)}`;
    return a === `+${c.toTeX()}` ? R`${name} &= ${c.toTeX()}` : R`${name} &= ${a} = ${c.toTeX()}`;
  }
  const val = sub.length === 1 ? sub[0][0].toTeX() : vm(sub);
  const parts = [R`${name} &= ${s}${val}`];
  if (x.work) parts.push(R`${s}\left(${x.work}\right)`);
  if (!m.isZero()) parts.push(R`${s}${fac(m)}`);
  parts.push(c.toTeX());
  // drop repeats: +3 = 3
  return parts.filter((p, k) => k === 0 || p !== parts[k - 1]).join(' = ').replace(/= \+(\d+) = \1$/, '= $1');
}
export function opAdjugate(M) {
  square(M, 'The adjugate');
  const n = M.length;
  const C = cofactors(M), Cm = C.map(r => r.map(x => x.c));
  const adj = L.transpose(Cm);
  const d = M[0].reduce((s, a, j) => s.add(a.mul(Cm[0][j])), Q.ZERO);
  const ok = sameM(L.matMul(M, adj), scaleM(I(n), d));
  const expand = M[0].map((a, j) => R`${fac(a)} \cdot ${fac(Cm[0][j])}`).join(' + ');
  let html = block('Result',
    disp(R`\operatorname{adj} A = C^{T} = ${mat(adj)}`) +
    `<p>Here \\(C = [C_{ij}]\\) is the matrix of cofactors, \\(C_{ij} = (-1)^{i+j} \\det A_{ij}\\), where \\(A_{ij}\\) is \\(A\\) with row \\(i\\) and column \\(j\\) deleted; the adjugate (classical adjoint) is its transpose.</p>` +
    disp(R`C = ${mat(Cm)}`) +
    `<p>Expanding along row 1 with these cofactors:</p>` + disp(R`\det A = ${n <= 3 ? M[0].map((_, j) => R`a_{1${j + 1}}C_{1${j + 1}}`).join(' + ') : R`a_{11}C_{11} + \dots + a_{1${n}}C_{1${n}}`} = ${n > 1 ? `${expand} = ` : ''}${d.toTeX()}`) +
    (d.isZero()
      ? `<p>Since \\(\\det A = 0\\), <b>A is not invertible</b>; still \\(A \\operatorname{adj} A = (\\det A) I = 0\\).</p>`
      : `<p>Since \\(\\det A \\neq 0\\), A is invertible and \\(A^{-1} = \\dfrac{1}{\\det A} \\operatorname{adj} A\\):</p>` +
        disp(R`A^{-1} = \frac{1}{${d.toTeX()}} ${mat(adj)} = ${mat(scaleM(adj, d.inv()))}`)) +
    (ok ? `<p class="tl-muted">Check: \\(A \\operatorname{adj} A = (\\det A) I\\).</p>` : ''));
  const rows = C.map(r => r.map(cofactorRow));
  if (showSteps()) {
    html += block('Steps', (n === 2 ? `<p>For a \\(2 \\times 2\\) matrix, \\(\\operatorname{adj}\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix} = \\begin{bmatrix} d & -b \\\\ -c & a \\end{bmatrix}\\): swap the diagonal entries and change the signs of the others.</p>` : '') +
      `<p>The signs \\((-1)^{i+j}\\) make a checkerboard, starting with \\(+\\) in the top left corner.${n > 3 ? ' Each minor is a determinant of size ' + (n - 1) + ', found by row reduction.' : ''}</p>` +
      rows.map((r, i) => details(`Row ${i + 1} of \\(C\\)`, disp(R`\begin{aligned} ${r.join(R` \\[0.6ex] `)} \end{aligned}`), n <= 3)).join(''));
  }
  const tex = ['% The cofactors C_ij = (-1)^{i+j} det A_ij', ...rows.map(r => R`\begin{align*}` + '\n' + r.join(' \\\\\n') + '\n' + R`\end{align*}`),
    R`\[ \operatorname{adj} A = C^{T} = ${mat(adj)} \]`];
  if (!d.isZero()) tex.push(R`\[ A^{-1} = \frac{1}{\det A} \operatorname{adj} A = \frac{1}{${d.toTeX()}} ${mat(adj)} = ${mat(scaleM(adj, d.inv()))} \]`);
  return { html, tex };
}

// ---------------------------------------------------------------- Cramer's rule
export function opCramer(M, bar) {
  if (bar < 0) fail('Cramer’s rule needs a right-hand side: put | before the last column, as in [A | b].');
  if (M[0].length !== bar + 1) fail('For Cramer’s rule, put exactly one column after “|”.');
  const A = M.map(r => r.slice(0, bar)), b = M.map(r => r[bar]), n = A.length;
  square(A, 'Cramer’s rule');
  const d = det(A);
  const Ai = A[0].map((_, i) => A.map((r, k) => r.map((v, j) => (j === i ? b[k] : v))));
  const name = i => R`A_{${i + 1}}(\mathbf{b})`;
  if (d.isZero()) {
    return { html: block('Result', `<p>\\(\\det A = 0\\), so Cramer’s rule does not apply: \\(A\\) is not invertible, and the system has either no solution or infinitely many. Use “Solve Ax = b” to find out which.</p>`), tex: [] };
  }
  const ds = Ai.map(det), x = ds.map(v => v.div(d));
  const lines = ds.map((v, i) => R`x_{${i + 1}} &= \frac{\det ${name(i)}}{\det A} = \frac{${v.toTeX()}}{${d.toTeX()}} = ${x[i].toTeX()}`);
  let html = block('Result', disp(R`\mathbf{x} = ${vec(x)}`) +
    `<p>Cramer’s rule: since \\(\\det A = ${d.toTeX()} \\neq 0\\), the system has exactly one solution, and \\(x_i = \\det A_i(\\mathbf{b}) / \\det A\\), where \\(A_i(\\mathbf{b})\\) is \\(A\\) with column \\(i\\) replaced by \\(\\mathbf{b}\\).</p>` +
    disp(R`\begin{aligned} ${lines.join(R` \\[0.8ex] `)} \end{aligned}`));
  if (showSteps()) {
    const one = (B, nm) => {
      const c = n >= 2 ? cofactorDetSteps(B, nm) : null;
      return disp(R`${nm} = ${mat(B)}`) + (c ? c.html : '');
    };
    html += block('Steps', details(R`\(\det A\)`, one(A, 'A'), n <= 3) + Ai.map((B, i) => details(R`\(\det ${name(i)}\): column ${i + 1} replaced by \(\mathbf{b}\)`, one(B, name(i)), n <= 3)).join(''));
  }
  const tex = ['% Cramer\'s rule', R`\[ \det A = ${d.toTeX()}, \qquad ${Ai.map((B, i) => R`\det ${mat(B)} = ${ds[i].toTeX()}`).join(R`, \quad `)} \]`,
    R`\begin{align*}` + '\n' + lines.join(' \\\\\n') + '\n' + R`\end{align*}`];
  return { html, tex };
}

// ---------------------------------------------------------------- elementary matrices
// Gauss–Jordan elimination, keeping each row operation: swap, scale or add a multiple of a row
function gaussJordan(M) {
  const A = M.map(r => r.slice()), m = A.length, n = A[0].length, ops = [];
  const isUnit = v => v.isOne() || v.neg().isOne();
  let r = 0;
  for (let c = 0; c < n && r < m; c++) {
    let p = -1;
    for (let i = r; i < m; i++) { if (A[i][c].isZero()) continue; if (p < 0) p = i; if (isUnit(A[i][c])) { p = i; break; } }
    if (p < 0) continue;
    if (p !== r) { [A[p], A[r]] = [A[r], A[p]]; ops.push({ type: 'swap', i: r, j: p, M: A.map(x => x.slice()) }); }
    if (!A[r][c].isOne()) {
      const s = A[r][c].inv();
      A[r] = A[r].map(v => v.mul(s));
      ops.push({ type: 'scale', i: r, c: s, M: A.map(x => x.slice()) });
    }
    for (let i = 0; i < m; i++) {
      if (i === r || A[i][c].isZero()) continue;
      const f = A[i][c].neg();
      A[i] = A[i].map((v, j) => v.add(f.mul(A[r][j])));
      ops.push({ type: 'add', i, r, c: f, M: A.map(x => x.slice()) });
    }
    r++;
  }
  return { R: A, ops, rank: r };
}
const coefT = c => (c.isOne() ? '' : c.neg().isOne() ? '-' : c.toTeX().includes('frac') || c.sign() < 0 ? `${c.toTeX()}\\,` : c.toTeX());
function opTeX(o) {
  if (o.type === 'swap') return R`R_{${o.i + 1}} \leftrightarrow R_{${o.j + 1}}`;
  if (o.type === 'scale') return R`R_{${o.i + 1}} \to ${coefT(o.c)}R_{${o.i + 1}}`;
  const neg = o.c.sign() < 0, a = neg ? o.c.neg() : o.c;
  return R`R_{${o.i + 1}} \to R_{${o.i + 1}} ${neg ? '-' : '+'} ${coefT(a)}R_{${o.r + 1}}`;
}
function elementary(o, m, inverse) {
  const E = I(m);
  if (o.type === 'swap') { [E[o.i], E[o.j]] = [E[o.j], E[o.i]]; return E; }
  if (o.type === 'scale') { E[o.i][o.i] = inverse ? o.c.inv() : o.c; return E; }
  E[o.i][o.r] = inverse ? o.c.neg() : o.c;
  return E;
}
function invWords(o) {
  if (o.type === 'swap') return 'swap the same rows back';
  if (o.type === 'scale') return R`multiply row ${o.i + 1} by \(${o.c.inv().toTeX()}\)`;
  const neg = o.c.sign() < 0;
  return R`${neg ? 'add' : 'subtract'} \(${(neg ? o.c.neg() : o.c).toTeX()}\) times row ${o.r + 1} ${neg ? 'to' : 'from'} row ${o.i + 1}`;
}
// a long product in rows of a few factors each
function productRows(lhs, factors, per = 3) {
  const out = [];
  for (let k = 0; k < factors.length; k += per) out.push((k === 0 ? `${lhs} &= ` : '&\\quad ') + factors.slice(k, k + per).join(' '));
  return R`\begin{aligned} ${out.join(R` \\[0.6ex] `)} \end{aligned}`;
}
export function opElementary(M) {
  const m = M.length, n = M[0].length;
  if (m > MAX_SMALL || n > MAX_SMALL) fail(`For elementary matrices, please use at most \\(${MAX_SMALL} \\times ${MAX_SMALL}\\).`);
  const g = gaussJordan(M), k = g.ops.length;
  const invertible = m === n && g.rank === n;
  const E = g.ops.map(o => elementary(o, m, false)), Einv = g.ops.map(o => elementary(o, m, true));
  const Ek = j => `E_{${j}}`, Ei = j => `E_{${j}}^{-1}`;
  const names = (f, rev) => { const xs = Array.from({ length: k }, (_, j) => f(j + 1)); return (rev ? xs.reverse() : xs).join(' '); };
  const prodCheck = Einv.reduce((P, X) => L.matMul(P, X), I(m));
  const ok = sameM(invertible ? prodCheck : L.matMul(prodCheck, g.R), M);
  let html;
  if (!k) {
    html = block('Result', `<p>No row operations are needed: \\(A\\) is already in reduced echelon form${invertible ? ', so \\(A = I\\), which is itself an elementary matrix (of any kind, with the scaling by 1)' : ''}.</p>`);
    return { html, tex: [] };
  }
  const word = invertible
    ? `<p>The ${k === 1 ? 'row operation below reduces' : `${k} row operations below reduce`} \\(A\\) to \\(I\\). Doing a row operation is the same as multiplying on the left by the elementary matrix \\(E\\) obtained by doing that operation to \\(I\\), so</p>` +
      disp(R`\begin{gathered} ${names(Ek, true)}\, A = I, \\ \text{hence}\quad A = ${names(Ei, false)}, \\ \text{and}\quad A^{-1} = ${names(Ek, true)}. \end{gathered}`) +
      `<p><b>A is a product of elementary matrices</b> (as every invertible matrix is):</p>`
    : `<p>\\(A\\) is not invertible${m !== n ? ' (it is not square)' : ` (its rank is ${g.rank} &lt; ${n})`}, so it is <b>not</b> a product of elementary matrices. The ${k === 1 ? 'row operation below reduces' : `${k} row operations below reduce`} it to its reduced echelon form \\(R\\), so</p>` +
      disp(R`\begin{gathered} ${names(Ek, true)}\, A = R, \\ \text{hence}\quad A = ${names(Ei, false)}\, R: \end{gathered}`);
  const factors = [...Einv.map(X => mat(X)), ...(invertible ? [] : [mat(g.R)])];
  html = block('Result', word + disp(productRows('A', factors, NARROW.matches ? 2 : 3)) + (ok ? '<p class="tl-muted">Check: the product is \\(A\\).</p>' : ''));
  const rows = g.ops.map((o, j) => `<tr><td>${j + 1}</td><td>\\(${opTeX(o)}\\)</td><td>\\(${Ek(j + 1)} = ${mat(E[j])}\\)</td><td>\\(${Ei(j + 1)} = ${mat(Einv[j])}\\)<br><span class="tl-muted">${invWords(g.ops[j])}</span></td></tr>`).join('');
  html += block('The elementary matrices', `<div class="la-table"><table><thead><tr><th>Step</th><th>Row operation</th><th>Elementary matrix</th><th>Its inverse (undoes it)</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  if (showSteps()) html += block('Steps', details(`Row reduce \\(A\\) to ${invertible ? '\\(I\\)' : '\\(R\\)'}`, disp(R`A = ${mat(M)}`) + stepsHTML(g.ops.map(o => ({ op: opTeX(o), M: o.M })), M), true));
  const tex = ['% Row reduce A, keeping each row operation', stepsTeX(g.ops.map(o => ({ op: opTeX(o), M: o.M })), M),
    `\\[ ${productRows('A', factors, 3).replace(/\\\\\[0.6ex\]/g, '\\\\')} \\]`];
  return { html, tex };
}

// ---------------------------------------------------------------- polynomials of a matrix
const matPow = (A, k) => { let P = I(A.length); for (let j = 0; j < k; j++) P = L.matMul(P, A); return P; };
// p(A) for p with coefficients low → high (Horner)
const polyAt = (p, A) => p.reduceRight((S, c) => addM(L.matMul(S, A), scaleM(I(A.length), c)), A.map(r => r.map(() => Q.ZERO)));
// a polynomial in λ, or in A (the constant term times I): A^{2} - 5A + 6I
function polyTeX(p, x = '\\lambda', unit = '') {
  const terms = [];
  for (let k = p.length - 1; k >= 0; k--) {
    const c = p[k];
    if (c.isZero()) continue;
    const neg = c.sign() < 0, a = neg ? c.neg() : c;
    const pow = k === 0 ? unit : k === 1 ? x : `${x}^{${k}}`;
    const coef = a.isOne() && pow ? '' : a.toTeX();
    terms.push({ neg, body: coef + pow });
  }
  if (!terms.length) return '0';
  return terms.map((t, i) => (i === 0 ? (t.neg ? '-' : '') + t.body : `${t.neg ? '-' : '+'} ${t.body}`)).join(' ');
}
// a factor of χ: (λ − 2), λ, (λ² + 1); in A: (A − 2I), A, (A² + I)
function factorTeX(f, x, unit) {
  if (f.kind === 'linear') {
    const r = f.root;
    if (r.isZero()) return x;
    return `(${x} ${r.sign() < 0 ? '+' : '-'} ${(r.sign() < 0 ? r.neg() : r).toTeX()}${unit})`;
  }
  return `(${polyTeX(f.kind === 'quadratic' ? [f.c, f.b, Q.ONE] : f.poly, x, unit)})`;
}
const factorPoly = f => (f.kind === 'linear' ? [f.root.neg(), Q.ONE] : f.kind === 'quadratic' ? [f.c, f.b, Q.ONE] : f.poly);
const powTeX = (b, e) => (e === 1 ? b : `${b}^{${e}}`);
function productTeX(fs, es, x, unit) {
  const t = fs.map((f, i) => (es[i] ? powTeX(factorTeX(f, x, unit), es[i]) : '')).join('');
  const one = es.filter(Boolean).length === 1 && es.find(Boolean) === 1;
  return one && t.startsWith('(') && t.endsWith(')') ? t.slice(1, -1) : t;      // λ² + 1, not (λ² + 1)
}
const mulP = L.mulP;

export function opMinPoly(M) {
  square(M, 'The minimal polynomial', 8);
  const n = M.length;
  const chi = L.charPoly(M);                                  // det(λI − A), monic
  const fs = L.factorCharPoly(chi);
  const factoredChi = productTeX(fs, fs.map(f => f.mult), '\\lambda', '');
  const showFactored = fs.length > 1 || fs.some(f => f.mult > 1);
  // candidates Π f_i^{e_i}, 1 ≤ e_i ≤ mult_i, by degree
  let cands = [[]];
  fs.forEach(f => { const next = []; cands.forEach(c => { for (let e = 1; e <= f.mult; e++) next.push([...c, e]); }); cands = next; });
  const degOf = es => es.reduce((s, e, i) => s + e * (factorPoly(fs[i]).length - 1), 0);
  cands.sort((a, b) => degOf(a) - degOf(b) || b.reduce((s, e) => s * 10 + e, 0) - a.reduce((s, e) => s * 10 + e, 0));
  const tried = [];
  let mini = null;
  for (const es of cands) {
    let P = [Q.ONE];
    es.forEach((e, i) => { for (let j = 0; j < e; j++) P = mulP(P, factorPoly(fs[i])); });
    const val = polyAt(P, M);
    tried.push({ es, P, val, zero: isZeroM(val) });
    if (isZeroM(val)) { mini = tried[tried.length - 1]; break; }
  }
  const m = mini.P, dm = m.length - 1;
  const mFact = productTeX(fs, mini.es, '\\lambda', '');
  const repeated = mini.es.some(e => e > 1);
  const realRoots = fs.every(f => f.kind === 'linear' || (f.kind === 'quadratic' && f.d > 0n));
  const exactRoots = fs.every(f => f.kind !== 'other');
  const diagWords = repeated
    ? `It has a repeated root, so <b>A is not diagonalizable</b> (a matrix is diagonalizable exactly when its minimal polynomial has no repeated roots).`
    : `It has no repeated roots, so <b>A is diagonalizable</b>${realRoots ? '' : (exactRoots ? ' over \\(\\mathbb{C}\\) (not over \\(\\mathbb{R}\\): some roots are not real)' : ' over \\(\\mathbb{C}\\)')}: a matrix is diagonalizable exactly when its minimal polynomial has no repeated roots.`;
  // Cayley–Hamilton: χ(A) = A^n + c_{n−1}A^{n−1} + … + c_0 I = 0
  const pows = Array.from({ length: n + 1 }, (_, k) => matPow(M, k));
  const chiA = polyTeX(chi, 'A', 'I');
  const c0 = chi[0];
  let invHTML = '', invTeX = '';
  if (!c0.isZero()) {
    // A(A^{n−1} + c_{n−1}A^{n−2} + … + c_1 I) = −c_0 I
    const q = chi.slice(1);                                    // A^{n-1} + … + c_1 I
    const Ainv = scaleM(polyAt(q, M), c0.inv().neg());
    const f = c0.inv().neg();
    invTeX = R`A^{-1} = ${f.isOne() ? '' : f.neg().isOne() ? '-' : `${f.toTeX()}`}\left(${polyTeX(q, 'A', 'I')}\right) = ${mat(Ainv)}`;
    invHTML = `<p>Since the constant term \\(${c0.toTeX()} = (-1)^{${n}}\\det A\\) is not 0, \\(A\\) is invertible, and multiplying \\(\\chi_A(A) = 0\\) by \\(A^{-1}\\) gives \\(A^{-1}\\) as a polynomial in \\(A\\):</p>` + disp(invTeX);
  } else invHTML = '<p>The constant term of \\(\\chi_A\\) is 0, so \\(\\det A = 0\\) and \\(A\\) is not invertible.</p>';
  let html = block('Characteristic polynomial', disp(R`\chi_A(\lambda) = \det(\lambda I - A) = ${polyTeX(chi)}${showFactored ? ` = ${factoredChi}` : ''}`) +
    `<p class="tl-muted">\\(\\det(A - \\lambda I) = (-1)^{${n}}\\chi_A(\\lambda)\\)${n % 2 ? ' has the opposite sign' : ' is the same polynomial'}; both have the eigenvalues as roots.</p>`);
  html += block('Minimal polynomial', disp(R`m_A(\lambda) = ${mFact}${mFact.replace(/[()]/g, '') !== polyTeX(m) && dm > 1 ? ` = ${polyTeX(m)}` : ''}`) +
    `<p>The monic polynomial of least degree with \\(m_A(A) = 0\\). It divides \\(\\chi_A\\) and has the same roots. ${diagWords}</p>`);
  html += block('Cayley–Hamilton theorem', `<p>Every square matrix satisfies its characteristic polynomial:</p>` + disp(R`\chi_A(A) = ${chiA} = 0.`) + invHTML);
  if (showSteps()) {
    const cp = '<p>\\(\\chi_A(\\lambda) = \\det(\\lambda I - A)\\); see “Eigenvalues and eigenvectors” for it worked out by cofactor expansion.</p>';
    const rows = tried.map(t => `<li>${disp(R`${productTeX(fs, t.es, 'A', 'I')} = ${mat(t.val)}${t.zero ? R` \quad\checkmark` : R` \neq 0`}`)}</li>`).join('');
    const pw = pows.slice(2).map((P, k) => R`A^{${k + 2}} = ${mat(P)}`);
    const sum = chi.map((c, k) => ({ c, k })).reverse().filter(t => !t.c.isZero()).map((t, j) => {
      const neg = t.c.sign() < 0, a = neg ? t.c.neg() : t.c;
      return `${neg ? '-' : j ? '+' : ''} ${a.isOne() ? '' : a.toTeX()}${mat(pows[t.k])}`;
    }).join(' ');
    html += block('Steps', cp +
      details('Finding the minimal polynomial', `<p>The minimal polynomial is a product of the irreducible factors of \\(\\chi_A(\\lambda) = ${factoredChi}\\), each to a power between 1 and its power in \\(\\chi_A\\). Try these products in order of degree; the first that gives 0 at \\(A\\) is \\(m_A\\):</p><ol class="la-steps">${rows}</ol>`, true) +
      details('Checking \\(\\chi_A(A) = 0\\)', (pw.length ? disp(pw.join(R`, \quad `)) : '') + disp(R`\chi_A(A) = ${sum} = ${mat(polyAt(chi, M))}`), false));
  }
  const tex = [R`\[ \chi_A(\lambda) = \det(\lambda I - A) = ${polyTeX(chi)}${showFactored ? ` = ${factoredChi}` : ''} \]`, R`\[ m_A(\lambda) = ${mFact} \]`,
    ...tried.map(t => R`\[ ${productTeX(fs, t.es, 'A', 'I')} = ${mat(t.val)} \]`), R`\[ \chi_A(A) = ${chiA} = 0 \]`];
  if (invTeX) tex.push(R`\[ ${invTeX} \]`);
  return { html, tex };
}

// ---------------------------------------------------------------- Jordan canonical form
const zeroLike = v => v.sub(v);
const oneLike = v => (v instanceof L.QS ? new L.QS(Q.ONE, Q.ZERO, v.d) : Q.ONE);
const apply = (N, v) => N.map(r => r.reduce((s, a, j) => s.add(a.mul(v[j])), zeroLike(r[0])));
function chainsFor(A, ev) {
  const n = A.length, F = ev.field || L.QF;
  const N = L.minusLambda(ev.field ? L.toField(A, F) : A, ev.value);
  const powers = [I(n).map(r => r.map(v => F.of(v)))], ranks = [n], kers = [[]];
  while (ranks[ranks.length - 1] > n - ev.alg && powers.length <= n) {
    const P = L.matMul(powers[powers.length - 1], N);
    powers.push(P);
    ranks.push(L.rowReduce(P, { reduced: false, F }).pivots.length);
    kers.push(L.nullSpace(P, F).basis);
  }
  const s = powers.length - 1;                     // the index: the largest block size
  const chains = [];                               // { top, len, vecs: [N^{len−1} top, …, N top, top] }
  for (let k = s; k >= 1; k--) {
    const existing = chains.map(c => c.vecs[k - 1]);          // these chains' vectors at level k
    const cols = [...kers[k - 1], ...existing, ...kers[k]];
    const red = L.rowReduce(cols[0].map((_, i) => cols.map(c => c[i])), { reduced: false, F });
    const start = kers[k - 1].length + existing.length;
    red.pivots.map(p => p[1]).filter(j => j >= start).forEach(j => {
      const vecs = [kers[k][j - start - 0]];
      for (let t = 1; t < k; t++) vecs.unshift(apply(N, vecs[0]));
      // the chain is listed from the eigenvector up: [N^{k−1}v, …, Nv, v], but kept by level below
      const byLevel = vecs.slice();                         // byLevel[t] is at level t + 1
      chains.push({ len: k, vecs: byLevel, top: kers[k][j - start] });
    });
  }
  // clear fractions in each chain (one factor for the whole chain)
  chains.forEach(c => {
    const flat = cleared(c.vecs.flat());
    c.vecs = c.vecs.map((_, t) => flat.slice(t * n, (t + 1) * n));
  });
  return { N, ranks, s, chains, F };
}
export function opJordan(M) {
  square(M, 'The Jordan form');
  const n = M.length, ev = L.eigen(M);
  const exact = ev.values.filter(v => v.exact);
  const inexact = ev.values.filter(v => !v.exact);
  if (inexact.some(v => v.alg > 1)) fail('Some eigenvalues are repeated roots of a factor that does not factor over the rationals into degree 1 or 2, so they are known only approximately and the Jordan form is not worked out here.');
  const info = exact.map(v => ({ v, ...chainsFor(M, v) }));
  const lam = v => (v.exact ? v.value.toTeX() : L.texApprox(v.approx).replace('\\approx ', ''));
  // J and P
  const blocks = [];
  info.forEach(x => x.chains.slice().sort((a, b) => b.len - a.len).forEach(c => blocks.push({ value: x.v.value, len: c.len, vecs: c.vecs, tex: lam(x.v) })));
  inexact.forEach(v => blocks.push({ len: 1, approx: true, tex: lam(v) }));
  const Jt = Array.from({ length: n }, () => Array(n).fill('0'));
  const cols = [];
  let at = 0;
  blocks.forEach(b => {
    for (let t = 0; t < b.len; t++) { Jt[at + t][at + t] = b.tex; if (t) Jt[at + t - 1][at + t] = '1'; }
    if (!b.approx) b.vecs.forEach(v => cols.push(v));
    at += b.len;
  });
  const Jtex = R`\begin{bmatrix}${Jt.map(r => r.join(' & ')).join(R` \\ `)}\end{bmatrix}`;
  const P = inexact.length ? null : Array.from({ length: n }, (_, i) => cols.map(c => c[i]));
  const ok = info.every(x => x.chains.every(c => c.vecs.every((v, t) => {
    const Av = apply(x.v.field ? L.toField(M, x.v.field) : M, v);
    const want = v.map((y, i) => x.v.value.mul(y).add(t ? c.vecs[t - 1][i] : zeroLike(y)));
    return Av.every((y, i) => y.sub(want[i]).isZero());
  })));
  const allOne = blocks.every(b => b.len === 1);
  const sizes = info.map(x => `<tr><td>\\(${lam(x.v)}\\)</td><td>${x.v.alg}</td><td>${x.v.geo}</td><td>${x.ranks.map((r, k) => k ? `\\(${r}\\)` : '').filter(Boolean).join(', ')}</td><td>${x.chains.map(c => c.len).sort((a, b) => b - a).join(', ')}</td></tr>`).join('');
  let html = block('Result', disp(R`J = ${Jtex}`) +
    (P ? `<p>\\(A = PJP^{-1}\\), with</p>` + disp(R`P = ${mat(P)}`) : '<p class="tl-muted">Some eigenvalues are known only approximately, so \\(P\\) is not worked out.</p>') +
    `<p>${allOne ? '<b>Every Jordan block is \\(1 \\times 1\\)</b>, so \\(J\\) is diagonal: A is diagonalizable.' : '<b>A is not diagonalizable</b>: some Jordan block is larger than \\(1 \\times 1\\).'} ` +
    `Each block has one eigenvalue on its diagonal and 1s just above it. The columns of \\(P\\) come in chains: for a block of size \\(k\\) with eigenvalue \\(\\lambda\\), the columns are \\(\\mathbf{v}_1, \\dots, \\mathbf{v}_k\\) with \\((A - \\lambda I)\\mathbf{v}_1 = \\mathbf{0}\\) and \\((A - \\lambda I)\\mathbf{v}_{j} = \\mathbf{v}_{j-1}\\).${ok && P ? ' Check: \\(AP = PJ\\).' : ''}</p>` +
    (ev.allReal ? '' : '<p class="tl-muted">Some eigenvalues are not real, so this is the Jordan form over \\(\\mathbb{C}\\).</p>') +
    `<div class="la-table"><table><thead><tr><th>Eigenvalue \\(\\lambda\\)</th><th>Algebraic multiplicity</th><th>Geometric multiplicity (number of blocks)</th><th>\\(\\operatorname{rank}(A - \\lambda I)^k\\), \\(k = 1, 2, \\dots\\)</th><th>Block sizes</th></tr></thead><tbody>${sizes}${inexact.map(v => `<tr><td>\\(\\approx ${lam(v)}\\)</td><td>1</td><td>1</td><td>—</td><td>1</td></tr>`).join('')}</tbody></table></div>`);
  if (showSteps()) {
    const per = info.map(x => {
      const l = lam(x.v), r = x.ranks;
      const counts = r.slice(1).map((_, k) => R`\(r_{${k}} - r_{${k + 1}} = ${r[k]} - ${r[k + 1]} = ${r[k] - r[k + 1]}\) for \(k = ${k + 1}\)`);
      const chains = x.chains.slice().sort((a, b) => b.len - a.len).map(c => {
        const lines = c.vecs.map((v, t) => R`\mathbf{v}_{${t + 1}} &= ${t === c.len - 1 ? '' : R`(A - \lambda I)\mathbf{v}_{${t + 2}} = `}${vec(v)}`).reverse();
        return `<p>A chain of length ${c.len}: ${c.len > 1 ? `\\(\\mathbf{v}_{${c.len}}\\) is in \\(\\ker(A - \\lambda I)^{${c.len}}\\) but not in \\(\\ker(A - \\lambda I)^{${c.len - 1}}\\)${x.chains.length > 1 ? ' (nor in the span of that and the chains already found)' : ''}` : 'an eigenvector'}${c.len > 1 ? ', and each vector below it is \\((A - \\lambda I)\\) times the one above' : ''}:</p>` +
          disp(R`\begin{aligned} ${lines.join(R` \\[0.6ex] `)} \end{aligned}`);
      }).join('');
      if (x.v.alg === 1) {
        return details(`\\(\\lambda = ${l}\\)`, `<p>A simple eigenvalue (algebraic multiplicity 1) has one block, of size 1; its column of \\(P\\) is an eigenvector, a solution of \\((A - \\lambda I)\\mathbf{v} = \\mathbf{0}\\):</p>` +
          disp(R`A - (${l})I = ${mat(x.N)}`) + disp(R`\mathbf{v}_1 = ${vec(x.chains[0].vecs[0])}`), false);
      }
      return details(`\\(\\lambda = ${l}\\)`,
        disp(R`A - (${l})I = ${mat(x.N)}`) +
        `<p>With \\(r_k = \\operatorname{rank}(A - \\lambda I)^k\\) (and \\(r_0 = ${n}\\)): ${r.slice(1).map((v, k) => `\\(r_{${k + 1}} = ${v}\\)`).join(', ')}. The ranks stop going down at \\(r_{${x.s}} = ${n} - ${x.v.alg}\\) (the size of \\(A\\) minus the algebraic multiplicity), so the largest block has size ${x.s}.</p>` +
        `<p>The number of blocks of size at least \\(k\\) is \\(r_{k-1} - r_k\\): ${counts.join('; ')}.</p>` + chains, true);
    }).join('');
    html += block('Steps', `<p>For each eigenvalue \\(\\lambda\\), the sizes of its Jordan blocks are found from the ranks of the powers of \\(A - \\lambda I\\), and a chain of vectors is found for each block.</p>` + per);
  }
  const tex = ['% Jordan canonical form', R`\[ J = ${Jtex} \]`];
  if (P) tex.push(R`\[ A = PJP^{-1}, \qquad P = ${mat(P)} \]`);
  return { html, tex };
}

// ---------------------------------------------------------------- properties
export function opProps(M) {
  const m = M.length, n = M[0].length, sq = m === n;
  const T = L.transpose(M);
  const rk = L.rowReduce(M, { reduced: false }).pivots.length;
  const rows = [];
  const yes = (b, why = '') => `${b ? '<b>Yes</b>' : 'No'}${why ? ` <span class="tl-muted">${why}</span>` : ''}`;
  rows.push(['Size', `\\(${m} \\times ${n}\\)${sq ? ' (square)' : ''}`]);
  rows.push(['Rank, nullity', `${rk}, ${n - rk} <span class="tl-muted">(rank + nullity = ${n}, the number of columns)</span>`]);
  rows.push(['Transpose', `\\(A^{T} = ${mat(T)}\\)`]);
  let parts = '', definite = '';
  if (sq) {
    const tr = M.reduce((s, r, i) => s.add(r[i]), Q.ZERO), d = det(M);
    rows.push(['Trace', `\\(\\operatorname{tr} A = ${M.map((r, i) => fac(r[i])).join(' + ')} = ${tr.toTeX()}\\) <span class="tl-muted">(the sum of the eigenvalues)</span>`]);
    rows.push(['Determinant', `\\(\\det A = ${d.toTeX()}\\) <span class="tl-muted">(the product of the eigenvalues)</span>`]);
    rows.push(['Invertible', yes(!d.isZero(), d.isZero() ? 'det A = 0' : 'det A ≠ 0')]);
    const sym = sameM(M, T), skew = sameM(M, scaleM(T, Q.ONE.neg()));
    rows.push(['Symmetric \\((A^T = A)\\)', yes(sym)]);
    rows.push(['Skew-symmetric \\((A^T = -A)\\)', yes(skew)]);
    const A2 = L.matMul(M, M);
    const AtA = L.matMul(T, M), AAt = L.matMul(M, T);
    rows.push(['Orthogonal \\((A^TA = I)\\)', yes(sameM(AtA, I(n)))]);
    rows.push(['Normal \\((AA^T = A^TA)\\)', yes(sameM(AtA, AAt))]);
    const upper = M.every((r, i) => r.every((v, j) => j >= i || v.isZero())), lower = M.every((r, i) => r.every((v, j) => j <= i || v.isZero()));
    rows.push(['Triangular', upper && lower ? '<b>Diagonal</b>' : upper ? '<b>Upper triangular</b>' : lower ? '<b>Lower triangular</b>' : 'No']);
    rows.push(['Idempotent \\((A^2 = A)\\)', yes(sameM(A2, M))]);
    rows.push(['Involutory \\((A^2 = I)\\)', yes(sameM(A2, I(n)))]);
    let P = M, k = 1;
    while (k <= n && !isZeroM(P)) { P = L.matMul(P, M); k++; }
    rows.push(['Nilpotent \\((A^k = 0)\\)', k <= n ? `<b>Yes</b>, of index ${k} <span class="tl-muted">(\\(A^{${k}} = 0\\) but \\(A^{${k - 1}} \\neq 0\\))</span>` : `No <span class="tl-muted">(\\(A^{${n}} \\neq 0\\); a nilpotent \\(${n} \\times ${n}\\) matrix has \\(A^{${n}} = 0\\))</span>`]);
    const half = Q.ONE.div(Q.int(2));
    const S = scaleM(addM(M, T), half), K = scaleM(addM(M, scaleM(T, Q.ONE.neg())), half);
    parts = block('Symmetric and skew-symmetric parts', `<p>Every square matrix is, in exactly one way, a symmetric matrix plus a skew-symmetric one:</p>` +
      disp(R`A = \tfrac{1}{2}(A + A^{T}) + \tfrac{1}{2}(A - A^{T}) = ${mat(S)} + ${mat(K)}`));
    if (sym) {
      const minors = Array.from({ length: n }, (_, k) => det(M.slice(0, k + 1).map(r => r.slice(0, k + 1))));
      const pos = minors.every(x => x.sign() > 0), neg = minors.every((x, k) => x.sign() * (k % 2 ? 1 : -1) > 0);
      const verdict = pos ? 'all positive, so <b>A is positive definite</b> (Sylvester’s criterion).'
        : neg ? 'alternating in sign, starting negative, so <b>A is negative definite</b>.'
        : minors.some(x => x.isZero()) ? 'not all nonzero, so this test does not decide; “Symmetric: A = PDPᵀ, quadratic form” classifies \\(A\\) by its eigenvalues.'
        : 'all nonzero, but neither all positive nor alternating in sign starting negative, so <b>A is indefinite</b>.';
      definite = block('Definiteness', `<p>\\(A\\) is symmetric. Its leading principal minors are</p>` +
        disp(minors.map((x, k) => R`D_{${k + 1}} = ${k ? vm(M.slice(0, k + 1).map(r => r.slice(0, k + 1))) + ' = ' : ''}${x.toTeX()}`).join(R`, \quad `)) + `<p>They are ${verdict}</p>`);
    }
  }
  const html = block('Properties', `<div class="la-table"><table><tbody>${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</tbody></table></div>`) + parts + definite;
  return { html, tex: [R`\[ A^{T} = ${mat(T)} \]`] };
}

// ---------------------------------------------------------------- Aⁿ in closed form
// Aⁿ = P Jⁿ P⁻¹, and the j-th superdiagonal of Jₖ(λ)ⁿ is C(n, j) λ^{n−j}. So
// Aⁿ = Σ C(n, j) λ^{n−j} M_{λ,j}, with M_{λ,j} = Σ over the blocks of λ of (column a of P)(row a + j of P⁻¹).
// Exact when the eigenvalues are rational, or all in one field Q(√d).
const bigGcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
// a matrix as (1/d) times a matrix with integer parts, when that is simpler
function factorOut(Mx) {
  const dens = [], nums = [];
  Mx.forEach(r => r.forEach(v => { (v instanceof L.QS ? [v.x, v.y] : [v]).forEach(q => { dens.push(q.d); if (!q.isZero()) nums.push(q.n); }); }));
  const d = dens.reduce((l, x) => (l * x) / bigGcd(l, x), 1n);
  if (d === 1n) return { f: null, N: Mx };
  const k = new Q(d), N = Mx.map(r => r.map(v => v.mul(v instanceof L.QS ? new L.QS(k, Q.ZERO, v.d) : k)));
  return { f: new Q(1n, d), N };
}
const scaledTeX = Mx => { const { f, N } = factorOut(Mx); return (f ? R`\frac{1}{${f.d}}` : '') + mat(N); };
function lamPow(lam, e) {         // λ^{e}, e a TeX exponent such as n or n-1
  if (lam.isOne()) return '';
  const t = lam.toTeX();
  return `${/^(\d+|i)$/.test(t) ? t : /^-(\d+|i)$/.test(t) ? `(${t})` : R`\left(${t}\right)`}^{${e}}`;
}
const binomTeX = j => (j === 0 ? '' : j === 1 ? 'n' : R`\binom{n}{${j}}`);
function fnTeX(lam, j) {
  const b = binomTeX(j), p = lamPow(lam, j === 0 ? 'n' : `n-${j}`);
  return (b && /^[\d(]/.test(p) ? R`${b} \cdot ${p}` : `${b}${p}`) || '1';
}
const binomQ = (n, j) => { let r = Q.ONE; for (let t = 0; t < j; t++) r = r.mul(Q.int(n - t)).div(Q.int(t + 1)); return r; };
export function opPowerN(M) {
  square(M, 'A formula for Aⁿ');
  const n = M.length, ev = L.eigen(M);
  if (!ev.allExact) fail('Some eigenvalues are roots of a polynomial that does not factor over the rationals into factors of degree 1 or 2, so they are known only approximately and a formula for \\(A^n\\) is not worked out here. For a particular power, use the Arithmetic tab, such as A^10.');
  const ds = [...new Set(ev.values.filter(v => v.field).map(v => v.field.d))];
  if (ds.length > 1) fail('The eigenvalues involve two different square roots, so a formula for \\(A^n\\) is not worked out here. For a particular power, use the Arithmetic tab, such as A^10.');
  const F = ds.length ? L.QS.field(ds[0]) : L.QF;
  const lift = v => (v instanceof Q && F.name === 'QS' ? F.of(v) : v);
  const info = ev.values.map(v => ({ v, ...chainsFor(M, v) }));
  const cols = [], meta = [];
  info.forEach((x, e) => x.chains.slice().sort((a, b) => b.len - a.len).forEach(c => c.vecs.forEach((v, t) => { cols.push(v.map(lift)); meta.push({ e, t, len: c.len }); })));
  const P = cols[0].map((_, i) => cols.map(c => c[i]));
  const aug = P.map((r, i) => [...r, ...L.identity(n, F)[i]]);
  const Pinv = L.rowReduce(aug, { reduced: true, cols: n, F }).A.map(r => r.slice(n));
  const terms = new Map();                    // `${e}:${j}` → { e, j, M }
  meta.forEach((m, a) => {
    for (let j = 0; m.t + j < m.len; j++) {
      const b = a + j, key = `${m.e}:${j}`;
      if (!terms.has(key)) terms.set(key, { e: m.e, j, M: Array.from({ length: n }, () => Array.from({ length: n }, () => F.zero())) });
      const T = terms.get(key).M;
      for (let i = 0; i < n; i++) for (let l = 0; l < n; l++) T[i][l] = T[i][l].add(P[i][a].mul(Pinv[b][l]));
    }
  });
  const lamOf = e => lift(info[e].v.value);
  const zeroE = info.findIndex(x => x.v.value.isZero());
  const from = zeroE >= 0 ? Math.max(1, ...info[zeroE].chains.map(c => c.len)) : 0;     // valid for n ≥ from
  const list = [...terms.values()].filter(t => !lamOf(t.e).isZero() && t.M.some(r => r.some(v => !v.isZero())));
  // check: the formula at n = from … from + 3 against the powers of A
  const value = k => {
    const S = Array.from({ length: n }, () => Array.from({ length: n }, () => F.zero()));
    list.forEach(t => {
      if (k < t.j) return;
      let c = F.of(binomQ(k, t.j));
      for (let q = 0; q < k - t.j; q++) c = c.mul(lamOf(t.e));
      t.M.forEach((r, i) => r.forEach((v, l) => { S[i][l] = S[i][l].add(c.mul(v)); }));
    });
    return S;
  };
  const ok = [0, 1, 2, 3].map(q => from + q).every(k => sameM(value(k).map(r => r.map(v => v)), matPow(M, k).map(r => r.map(lift))));
  const pieces = list.map(t => R`${fnTeX(lamOf(t.e), t.j) === '1' ? '' : `${fnTeX(lamOf(t.e), t.j)}\\,`}${scaledTeX(t.M)}`);
  const sum = pieces.length ? R`\begin{aligned} A^{n} &= ${pieces.map((p, i) => (i ? R`&\quad + ${p}` : p)).join(R` \\[0.8ex] `)} \end{aligned}` : 'A^{n} = 0';
  // entry by entry, when that is short
  const entry = (i, l) => {
    const ts = list.map(t => ({ c: t.M[i][l], f: fnTeX(lamOf(t.e), t.j) })).filter(t => !t.c.isZero());
    if (!ts.length) return '0';
    return ts.map((t, k) => {
      const ct = t.c.toTeX(), neg = !t.c.isSum() && ct.startsWith('-');
      const a = neg ? ct.slice(1) : ct;
      const body = t.f === '1' ? a : a === '1' ? t.f : t.c.isSum() ? R`\left(${a}\right)${t.f}` : `${a}${t.f}`;
      return `${k ? (neg ? ' - ' : ' + ') : neg ? '-' : ''}${body}`;
    }).join('');
  };
  const short = n <= 3 && list.length <= 3;
  const entries = short ? R`A^{n} = \begin{bmatrix}${M.map((_, i) => M.map((__, l) => entry(i, l)).join(' & ')).join(R` \\[1ex] `)}\end{bmatrix}` : '';
  const valid = from ? `for \\(n \\ge ${from}\\)` : 'for every \\(n \\ge 0\\)';
  const diag = meta.every(m => m.len === 1);
  let html = block('Result', disp(sum) + (entries ? '<p>Entry by entry:</p>' + disp(entries) : '') +
    `<p>This holds ${valid}${from ? ` (\\(${from}\\) is the size of the largest Jordan block for the eigenvalue 0; from that power on, the eigenvalue 0 contributes nothing)` : ''}.${ok ? ` Check: it gives \\(A^{${from}}, \\dots, A^{${from + 3}}\\) correctly.` : ''}</p>` +
    (ev.allReal ? '' : '<p class="tl-muted">The eigenvalues are complex; the imaginary parts cancel in every entry.</p>'));
  if (showSteps()) {
    const Jt = Array.from({ length: n }, () => Array(n).fill('0'));
    let at = 0;
    info.forEach(x => x.chains.slice().sort((a, b) => b.len - a.len).forEach(c => { for (let t = 0; t < c.len; t++) { Jt[at + t][at + t] = x.v.value.toTeX(); if (t) Jt[at + t - 1][at + t] = '1'; } at += c.len; }));
    const Jtex = R`\begin{bmatrix}${Jt.map(r => r.join(' & ')).join(R` \\ `)}\end{bmatrix}`;
    html += block('Steps', `<p>${diag ? '\\(A\\) is diagonalizable: \\(A = PDP^{-1}\\) with \\(D\\) diagonal, so \\(A^n = PD^nP^{-1}\\), and \\(D^n\\) has the \\(n\\)-th powers of the eigenvalues on its diagonal.' : '\\(A = PJP^{-1}\\) with \\(J\\) its Jordan form (see “Jordan canonical form”), so \\(A^n = PJ^nP^{-1}\\). For a Jordan block of size \\(k\\), \\(J_k(\\lambda)^n\\) has \\(\\binom{n}{j}\\lambda^{n-j}\\) on its \\(j\\)-th superdiagonal; for example \\(\\begin{bmatrix} \\lambda & 1 \\\\ 0 & \\lambda \\end{bmatrix}^n = \\begin{bmatrix} \\lambda^n & n\\lambda^{n-1} \\\\ 0 & \\lambda^n \\end{bmatrix}\\).'}</p>` +
      disp(R`${diag ? 'D' : 'J'} = ${Jtex}, \qquad P = ${mat(P)}`) + disp(R`P^{-1} = ${scaledTeX(Pinv)}`) +
      `<p>Multiplying out, each power of an eigenvalue multiplies a fixed matrix: a column of \\(P\\) times a row of \\(P^{-1}\\), added over the columns that belong to that eigenvalue.</p>`);
  }
  const tex = ['% A^n in closed form', R`\[ ${sum} \]`];
  if (entries) tex.push(R`\[ ${entries} \]`);
  return { html, tex };
}
