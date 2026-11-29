/*
 * Factorizations and orthogonality for the matrix of the Matrix tab: LU, QR (by Gram–Schmidt),
 * least squares, orthogonal diagonalization of a symmetric matrix (with its quadratic form), and the
 * singular value decomposition. Everything is exact when it can be: square roots stay square roots
 * (1/√6). The orthogonal diagonalization and the SVD use decimals when the eigenvalues involved are
 * not rational. Each operation returns { html, tex }.
 */
import * as L from './la-core.js';
import * as O from './ortho.js';
import { InputError } from './spaces.js';
import { showSteps, disp, stepsHTML, stepsTeX, block, details, factoredTeX } from './show.js';

const R = String.raw;
const { Q } = L;
const fail = html => { throw new InputError(html); };
const col = (M, j) => M.map(r => r[j]);
const fromCols = cols => cols[0].map((_, i) => cols.map(c => c[i]));
const mat = L.texMatrix, vec = L.texVector;
const MAX_ORTHO = 6;            // eigenvalues of AᵀA or of A: up to 6 × 6
const texOfCol = c => vec(c);
const dotT = (a, b) => R`${a} \cdot ${b}`;
const xs = k => R`\mathbf{x}_{${k}}`;

// a number known only approximately, written with 4 decimals
const fmt = x => (Math.abs(x) < 5e-11 ? '0' : x.toFixed(4).replace(/\.?0+$/, '').replace(/^-0$/, '0'));
const approx = x => ({ toTeX: () => fmt(x) });
const approxM = A => A.map(r => r.map(approx));
const sameM = (A, B) => A.every((r, i) => r.every((v, j) => v.sub(B[i][j]).isZero()));
const isSymmetric = A => A.every((r, i) => r.every((v, j) => v.sub(A[j][i]).isZero()));
const toNum = A => A.map(r => r.map(v => v.num()));
// a vector (column) times a unit factor, as TeX: \frac{1}{\sqrt{6}}\begin{bmatrix}…\end{bmatrix}
const unitCol = u => O.unitTeX(u, texOfCol);

// ---------------------------------------------------------------- LU
export function opLU(M) {
  const r = L.lu(M);
  const P = r.swaps > 0, lhs = P ? 'PA' : 'A';
  const ok = sameM(L.matMul(r.L, r.U), L.matMul(r.P, M));
  let html = block('Result', disp(R`${lhs} = LU, \qquad L = ${mat(r.L)}, \quad U = ${mat(r.U)}`) + (P ? disp(R`P = ${mat(r.P)}`) : '') +
    `<p>\\(U\\) is an echelon form of \\(A\\) reached with row replacements only${P ? ' (and the row interchanges recorded in \\(P\\))' : ''}. \\(L\\) is unit lower triangular: below the diagonal, the entry in row \\(i\\) and column \\(j\\) is the multiple of row \\(j\\) that was subtracted from row \\(i\\).${ok ? ` Check: \\(LU = ${lhs}\\).` : ''}</p>` +
    (P ? '<p>A zero turned up in a pivot position, so a row interchange was needed: \\(A\\) cannot be reduced to echelon form by row replacements alone, and the factorization is of \\(PA\\), with \\(P\\) the permutation matrix of the interchanges.</p>' : '') +
    `<p class="tl-muted">To solve \\(A\\mathbf{x} = \\mathbf{b}\\) with it: solve \\(L\\mathbf{y} = ${P ? 'P\\mathbf{b}' : '\\mathbf{b}'}\\) by forward substitution, then \\(U\\mathbf{x} = \\mathbf{y}\\) by back substitution.</p>`);
  if (showSteps()) html += block('Steps', details(`${r.steps.length} row operation${r.steps.length === 1 ? '' : 's'}, with the multiplier of each row replacement going into \\(L\\)`, disp(R`A = ${mat(M)}`) + stepsHTML(r.steps, M), true));
  return { html, tex: ['% LU factorization: row replacements reduce A to U', stepsTeX(r.steps, M), R`\[ ${lhs} = LU, \qquad L = ${mat(r.L)}, \quad U = ${mat(r.U)}${P ? R`, \quad P = ${mat(r.P)}` : ''} \]`] };
}

// ---------------------------------------------------------------- QR
// the normalization of each vector of a Gram–Schmidt basis, as aligned rows
function normalizeRows(basis, units, v = k => R`\mathbf{v}_{${k}}`, u = k => R`\mathbf{u}_{${k}}`, texOf = texOfCol) {
  return basis.map((b, i) => R`\|${v(i + 1)}\| &= \sqrt{${b.nn.toTeX()}}${b.nn.isInt() && L.sqrtQ(b.nn).toTeX() === `\\sqrt{${b.nn.toTeX()}}` ? '' : ` = ${O.sqrtTeX(b.nn)}`}, & ${u(i + 1)} &= \frac{${v(i + 1)}}{\|${v(i + 1)}\|} = ${O.unitTeX(units[i], texOf)}`);
}
export function opQR(M) {
  const m = M.length, n = M[0].length;
  if (n > m) fail(`A QR factorization needs linearly independent columns, so no more columns than rows; \\(A\\) is \\(${m} \\times ${n}\\).`);
  const X = Array.from({ length: n }, (_, j) => col(M, j));
  const gs = O.gramSchmidt(X, O.dot);
  const bad = gs.steps.find(s => s.zero);
  if (bad) fail(`Column ${bad.k + 1} of \\(A\\) is a linear combination of the columns before it (Gram–Schmidt gives \\(\\mathbf{0}\\) for it), so the columns of \\(A\\) are linearly dependent. \\(A = QR\\) with \\(R\\) invertible needs linearly independent columns.`);
  const units = gs.basis.map(b => O.unit(b.c, O.dot));
  const Qm = fromCols(units.map(O.unitEntries));
  const Rm = units.map((u, i) => X.map((a, j) => (j < i ? Q.ZERO : O.times(u.f, O.dot(u.w, a)))));
  // QR = A, checked exactly: each product q_ik r_kj is w_ik (w_k · a_j) / N_k, a fraction
  const ok = M.every((row, i) => row.every((a, j) => units.reduce((s, u, k) => (k <= j ? s.add(u.w[i].mul(O.dot(u.w, X[j])).div(u.N)) : s), Q.ZERO).sub(a).isZero()));
  let html = block('Result', disp(R`A = QR, \qquad Q = ${mat(Qm)}, \quad R = ${mat(Rm)}`) +
    `<p>The columns of \\(Q\\) are an orthonormal basis of \\(\\operatorname{Col} A\\): the Gram–Schmidt process applied to the columns \\(\\mathbf{x}_1, \\dots, \\mathbf{x}_{${n}}\\) of \\(A\\), each vector then divided by its length. \\(R = Q^TA\\) is upper triangular with positive diagonal entries.${ok ? ' Check: \\(QR = A\\).' : ''}</p>` +
    disp(units.map((u, i) => R`\mathbf{u}_{${i + 1}} = ${unitCol(u)}`).join(R`, \quad `)));
  const g = O.gsShow(gs.steps, { texOf: texOfCol, ipT: dotT, x: xs });
  const norm = normalizeRows(gs.basis, units);
  if (showSteps()) {
    html += block('Steps',
      details('1. Gram–Schmidt on the columns of \\(A\\)', `<p>With \\(\\mathbf{x}_j\\) the \\(j\\)-th column of \\(A\\):</p>` + g.html, true) +
      details('2. Divide each \\(\\mathbf{v}_j\\) by its length', disp(R`\begin{aligned} ${norm.join(R` \\[1ex] `)} \end{aligned}`), true) +
      details('3. \\(R = Q^TA\\)', `<p>The entry of \\(R\\) in row \\(i\\) and column \\(j\\) is \\(\\mathbf{u}_i \\cdot \\mathbf{x}_j\\); it is 0 below the diagonal because \\(\\mathbf{x}_j\\) is in the span of \\(\\mathbf{u}_1, \\dots, \\mathbf{u}_j\\).</p>` + disp(R`R = Q^TA = ${mat(Rm)}`), true));
  }
  return { html, tex: ['% QR factorization: Gram-Schmidt on the columns of A', ...g.tex, R`\begin{align*}` + '\n' + norm.join(' \\\\\n') + '\n' + R`\end{align*}`, R`\[ Q = ${mat(Qm)}, \qquad R = ${mat(Rm)} \]`] };
}

// ---------------------------------------------------------------- least squares
export function opLeastSquares(M, bar) {
  if (bar < 0) fail('Least squares needs a right-hand side: put | before the last column, as in [A | b].');
  const n = bar, A = M.map(r => r.slice(0, n)), b = M.map(r => r[n]);
  const At = L.transpose(A), AtA = L.matMul(At, A), Atb = At.map(r => O.dot(r, b));
  const aug = AtA.map((r, i) => [...r, Atb[i]]);
  const s = L.solve(aug, n);
  const unique = !s.free.length;
  const xhat = s.particular;
  const bhat = A.map(r => O.dot(r, xhat)), res = b.map((v, i) => v.sub(bhat[i]));
  const err2 = O.dot(res, res);
  const PAR = ['s', 't', 'u', 'v', 'w', 'r'];
  const general = [vec(xhat), ...s.basis.map((v, k) => `${PAR[k] || `t_{${k + 1}}`}\\,${vec(v)}`)].join(' + ');
  let html = block('Result',
    disp(R`\hat{\mathbf{x}} = ${general}`) +
    `<p>${unique ? 'This is the least-squares solution: the columns of \\(A\\) are linearly independent, so \\(A^TA\\) is invertible and the solution is unique.' : 'The columns of \\(A\\) are linearly dependent, so there are infinitely many least-squares solutions (one parameter for each free variable); they all give the same \\(A\\hat{\\mathbf{x}}\\).'}</p>` +
    disp(R`A\hat{\mathbf{x}} = ${vec(bhat)} = \operatorname{proj}_{\operatorname{Col} A} \mathbf{b}`) + disp(R`\mathbf{b} - A\hat{\mathbf{x}} = ${vec(res)}`) +
    `<p>The least-squares error is \\(\\|\\mathbf{b} - A\\hat{\\mathbf{x}}\\| = ${err2.isZero() ? '0' : `\\sqrt{${err2.toTeX()}}${O.sqrtTeX(err2) === `\\sqrt{${err2.toTeX()}}` ? '' : ` = ${O.sqrtTeX(err2)}`} \\approx ${fmt(Math.sqrt(err2.num()))}`}\\).${err2.isZero() ? ' It is 0: \\(A\\mathbf{x} = \\mathbf{b}\\) is consistent, and \\(\\hat{\\mathbf{x}}\\) solves it exactly.' : ' No \\(\\mathbf{x}\\) makes \\(A\\mathbf{x}\\) closer to \\(\\mathbf{b}\\).'}</p>`);
  if (showSteps()) {
    html += block('Steps',
      details('The normal equations \\(A^TA\\mathbf{x} = A^T\\mathbf{b}\\)', disp(R`A^TA = ${mat(AtA)}, \qquad A^T\mathbf{b} = ${vec(Atb)}`), true) +
      details('Row reduce \\([A^TA \\mid A^T\\mathbf{b}]\\)', disp(mat(aug, n)) + stepsHTML(s.steps, aug, n), true));
  }
  return { html, tex: ['% Least squares: the normal equations', R`\[ A^TA = ${mat(AtA)}, \qquad A^T\mathbf{b} = ${vec(Atb)} \]`, stepsTeX(s.steps, aug, n), R`\[ \hat{\mathbf{x}} = ${general} \]`] };
}

// ---------------------------------------------------------------- symmetric matrices
// an orthonormal basis of each eigenspace (Gram–Schmidt within it), for rational eigenvalues
function orthonormalEigen(ev) {
  return ev.values.map(v => {
    const gs = O.gramSchmidt(v.basis, O.dot);
    return { value: v.value, alg: v.alg, basis: v.basis, gs, units: gs.basis.map(b => O.unit(b.c, O.dot)) };
  });
}
function quadFormTeX(A) {
  const n = A.length, terms = [];
  const name = i => `x_{${i + 1}}`;
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
    const c = i === j ? A[i][i] : A[i][j].mul(Q.int(2));
    if (c.isZero()) continue;
    const body = i === j ? `${name(i)}^{2}` : `${name(i)}${name(j)}`;
    terms.push(c.isOne() ? body : c.neg().isOne() ? `-${body}` : `${c.toTeX()}${body}`);
  }
  return terms.length ? terms.map((t, i) => (i === 0 ? t : t.startsWith('-') ? `- ${t.slice(1)}` : `+ ${t}`)).join(' ') : '0';
}
function classify(signs) {
  const pos = signs.filter(s => s > 0).length, neg = signs.filter(s => s < 0).length, n = signs.length;
  if (pos === n) return ['positive definite', 'all the eigenvalues are positive'];
  if (neg === n) return ['negative definite', 'all the eigenvalues are negative'];
  if (pos && neg) return ['indefinite', 'it has both positive and negative eigenvalues'];
  if (!pos && !neg) return ['zero', 'all the eigenvalues are 0'];
  return pos ? ['positive semidefinite', 'the eigenvalues are positive or 0'] : ['negative semidefinite', 'the eigenvalues are negative or 0'];
}
export function opOrthDiag(M) {
  const n = M.length;
  if (M[0].length !== n) fail(`Orthogonal diagonalization needs a square matrix; \\(A\\) is \\(${n} \\times ${M[0].length}\\).`);
  if (!isSymmetric(M)) fail('\\(A\\) is not symmetric (\\(A^T \\neq A\\)). A matrix is orthogonally diagonalizable exactly when it is symmetric (the spectral theorem); use “Diagonalizable?” for \\(A = PDP^{-1}\\).');
  if (n > MAX_ORTHO) fail(`Please use at most ${MAX_ORTHO} × ${MAX_ORTHO} here.`);
  const ev = L.eigen(M);
  const rational = ev.values.every(v => v.exact && v.value instanceof Q);
  const sign = n % 2 ? -1 : 1, factored = ev.factors.length > 1 || ev.factors.some(f => f.mult > 1);
  const poly = R`\det(A - \lambda I) = ${L.texPoly(ev.p, sign)}${factored ? ` = ${factoredTeX(ev)}` : ''}`;
  let html = '', tex = ['% Orthogonal diagonalization', R`\[ ${poly} \]`];
  let lams, signs;
  if (rational) {
    const es = orthonormalEigen(ev);
    const units = [], lamsQ = [];
    es.forEach(e => e.units.forEach(u => { units.push(u); lamsQ.push(e.value); }));
    const P = fromCols(units.map(O.unitEntries));
    const D = lamsQ.map((l, i) => lamsQ.map((_, j) => (i === j ? l : Q.ZERO)));
    lams = lamsQ.map(l => l.toTeX());
    signs = lamsQ.map(l => l.sign());
    html += block('Result', disp(R`A = PDP^T, \qquad P = ${mat(P)}, \quad D = ${mat(D)}`) +
      `<p>\\(P\\) is an orthogonal matrix (\\(P^T = P^{-1}\\)): its columns are orthonormal eigenvectors of \\(A\\), in the same order as the eigenvalues on the diagonal of \\(D\\). Eigenvectors for different eigenvalues of a symmetric matrix are automatically orthogonal; within an eigenspace of dimension more than 1, Gram–Schmidt makes them orthogonal.</p>` +
      disp(units.map((u, i) => R`\mathbf{u}_{${i + 1}} = ${unitCol(u)}`).join(R`, \quad `)));
    tex.push(R`\[ P = ${mat(P)}, \qquad D = ${mat(D)} \]`);
    if (showSteps()) {
      let off = 0;                    // the u's are numbered across the eigenspaces
      const per = es.map(e => {
        const o = off;
        off += e.units.length;
        let body = `<p>A basis of the eigenspace (the null space of \\(A - (${e.value.toTeX()})I\\)):</p>` + disp(R`\left\{ ${e.basis.map(vec).join(R`,\; `)} \right\}`);
        if (e.basis.length > 1) body += `<p>Gram–Schmidt within the eigenspace:</p>` + O.gsShow(e.gs.steps, { texOf: texOfCol, ipT: dotT }).html;
        body += `<p>Normalize:</p>` + disp(R`\begin{aligned} ${normalizeRows(e.gs.basis, e.units, undefined, k => R`\mathbf{u}_{${o + k}}`).join(R` \\[1ex] `)} \end{aligned}`);
        return details(`\\(\\lambda = ${e.value.toTeX()}\\)`, body, true);
      });
      html += block('Steps', `<p>The characteristic polynomial:</p>` + disp(poly) + per.join(''));
    }
  } else {
    const J = L.jacobiEigen(toNum(M));
    const order = J.values.map((v, i) => i).sort((a, b) => J.values[b] - J.values[a]);
    const vals = order.map(i => J.values[i]);
    const P = J.vectors.map(r => order.map(i => r[i]));
    lams = vals.map(fmt);
    signs = vals.map(v => (Math.abs(v) < 1e-9 ? 0 : Math.sign(v)));
    html += block('Result', disp(R`A = PDP^T, \qquad P \approx ${mat(approxM(P))}, \quad D \approx ${mat(approxM(vals.map((l, i) => vals.map((_, j) => (i === j ? l : 0)))))}`) +
      `<p>Some eigenvalues are not rational, so \\(P\\) and \\(D\\) are given to 4 decimal places. The columns of \\(P\\) are orthonormal eigenvectors of \\(A\\).</p>` + disp(poly));
    tex.push(R`\[ P \approx ${mat(approxM(P))}, \qquad D \approx ${mat(approxM(vals.map((l, i) => vals.map((_, j) => (i === j ? l : 0)))))} \]`);
  }
  const [kind, why] = classify(signs);
  const y = lams.map((l, i) => (l === '0' ? null : `${l === '1' ? '' : l === '-1' ? '-' : l}y_{${i + 1}}^{2}`)).filter(Boolean);
  const qf = R`Q(\mathbf{x}) = \mathbf{x}^TA\mathbf{x} = ${quadFormTeX(M)}`;
  const qy = R`Q = ${y.length ? y.map((t, i) => (i === 0 ? t : t.startsWith('-') ? `- ${t.slice(1)}` : `+ ${t}`)).join(' ') : '0'}`;
  html += block('The quadratic form', disp(qf) + `<p>The change of variable \\(\\mathbf{x} = P\\mathbf{y}\\) removes the cross-product terms:</p>` + disp(rational ? qy : qy.replace('Q =', R`Q \approx`)) +
    `<p>\\(Q\\) is <b>${kind}</b>, since ${why}.</p>`);
  tex.push(R`\[ ${qf} \]`);
  return { html, tex };
}

// ---------------------------------------------------------------- SVD
export function opSVD(M) {
  const m = M.length, n = M[0].length;
  if (n > MAX_ORTHO) fail(`Please use at most ${MAX_ORTHO} columns here (the SVD needs the eigenvalues of the ${n} × ${n} matrix \\(A^TA\\)).`);
  const At = L.transpose(M), AtA = L.matMul(At, M);
  const ev = L.eigen(AtA);
  const sign = n % 2 ? -1 : 1, factored = ev.factors.length > 1 || ev.factors.some(f => f.mult > 1);
  const poly = R`\det(A^TA - \lambda I) = ${L.texPoly(ev.p, sign)}${factored ? ` = ${factoredTeX(ev)}` : ''}`;
  const rational = ev.values.every(v => v.exact && v.value instanceof Q);
  if (!rational) return svdNumeric(M, AtA, poly);
  // 1. orthonormal eigenvectors of AᵀA, eigenvalues in decreasing order
  const es = orthonormalEigen({ values: ev.values.slice().sort((a, b) => b.value.sub(a.value).sign()) });
  const vs = [], lams = [];
  es.forEach(e => e.units.forEach(u => { vs.push(u); lams.push(e.value); }));
  const sig = lams.map(l => L.sqrtQ(l));
  const r = lams.filter(l => l.sign() > 0).length;
  // 2. u_i = A v_i / σ_i (the unit vector in the direction of A w_i), then an orthonormal basis of Nul Aᵀ
  const Aw = vs.slice(0, r).map(v => M.map(row => O.dot(row, v.w)));
  const us = Aw.map(z => O.unit(z, O.dot));
  let ext = null;
  if (r < m) {
    const ns = L.nullSpace(At);
    ext = O.gramSchmidt(ns.basis, O.dot);
    ext.units = ext.basis.map(b => O.unit(b.c, O.dot));
    ext.ns = ns;
    us.push(...ext.units);
  }
  const U = fromCols(us.map(O.unitEntries)), V = fromCols(vs.map(O.unitEntries));
  const S = Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => (i === j && i < r ? sig[i] : Q.ZERO)));
  // UΣVᵀ = A exactly: u_ik σ_k v_jk = z_ik w_jk c_k / N_k, where A w_k = c_k z_k
  const cs = Aw.map((z, k) => { const i = us[k].w.findIndex(x => !x.isZero()); return z[i].div(us[k].w[i]); });
  const ok = M.every((row, i) => row.every((a, j) => cs.reduce((s, c, k) => s.add(us[k].w[i].mul(vs[k].w[j]).mul(c).div(vs[k].N)), Q.ZERO).sub(a).isZero()));
  const sigList = sig.slice(0, Math.min(m, n)).map((s, i) => R`\sigma_{${i + 1}} = ${lams[i].isZero() ? '0' : R`\sqrt{${lams[i].toTeX()}}${s.toTeX() === `\\sqrt{${lams[i].toTeX()}}` ? '' : ` = ${s.toTeX()}`}`}`);
  let html = block('Result', disp(R`A = U\Sigma V^T, \qquad U = ${mat(U)}, \quad \Sigma = ${mat(S)}, \quad V = ${mat(V)}`) +
    `<p>The singular values of \\(A\\) are the square roots of the eigenvalues of \\(A^TA\\), in decreasing order:</p>` + disp(sigList.join(R`, \quad `)) +
    `<p>\\(A\\) has rank ${r}, the number of nonzero singular values. The columns of \\(V\\) are orthonormal eigenvectors of \\(A^TA\\); for \\(\\sigma_i > 0\\), the \\(i\\)-th column of \\(U\\) is \\(A\\mathbf{v}_i / \\sigma_i\\)${ext ? `, and the remaining columns of \\(U\\) are an orthonormal basis of \\(\\operatorname{Nul} A^T\\)` : ''}.${ok ? ' Check: \\(U\\Sigma V^T = A\\).' : ''}</p>`);
  if (showSteps()) {
    let off = 0;
    const yz = { x: k => R`\mathbf{y}_{${k}}`, v: k => R`\mathbf{z}_{${k}}` };       // v and u are the columns of V and U
    let s1 = disp(R`A^TA = ${mat(AtA)}`) + disp(poly) + es.map(e => {
      const o = off;
      off += e.units.length;
      let body = `<p>A basis of the eigenspace:</p>` + disp(R`\left\{ ${e.basis.map(vec).join(R`,\; `)} \right\}`);
      if (e.basis.length > 1) body += `<p>Gram–Schmidt within the eigenspace:</p>` + O.gsShow(e.gs.steps, { texOf: texOfCol, ipT: dotT, ...yz }).html;
      body += `<p>Normalize:</p>` + disp(R`\begin{aligned} ${normalizeRows(e.gs.basis, e.units, yz.v, k => R`\mathbf{v}_{${o + k}}`).join(R` \\[1ex] `)} \end{aligned}`);
      return details(`\\(\\lambda = ${e.value.toTeX()}\\)`, body, false);
    }).join('');
    let s3 = r ? disp(R`\begin{aligned} ${Aw.map((z, i) => R`A\mathbf{v}_{${i + 1}} &= ${O.unitTeX(vs[i], c => vec(M.map(row => O.dot(row, c))))}, & \mathbf{u}_{${i + 1}} &= \frac{A\mathbf{v}_{${i + 1}}}{\sigma_{${i + 1}}} = ${unitCol(us[i])}`).join(R` \\[1ex] `)} \end{aligned}`) : '';
    if (ext) {
      s3 += `<p>\\(U\\) needs ${m - r} more column${m - r === 1 ? '' : 's'}: an orthonormal basis of \\(\\operatorname{Nul} A^T = (\\operatorname{Col} A)^{\\perp}\\). A basis of \\(\\operatorname{Nul} A^T\\):</p>` + disp(R`\left\{ ${ext.ns.basis.map(vec).join(R`,\; `)} \right\}`) +
        (ext.ns.basis.length > 1 ? `<p>Gram–Schmidt:</p>` + O.gsShow(ext.steps, { texOf: texOfCol, ipT: dotT, ...yz }).html : '') +
        `<p>Normalized:</p>` + disp(ext.units.map((u, i) => R`\mathbf{u}_{${r + i + 1}} = ${unitCol(u)}`).join(R`, \quad `));
    }
    html += block('Steps',
      details('1. Orthonormal eigenvectors of \\(A^TA\\)', s1, true) +
      details('2. The singular values and \\(\\Sigma\\)', disp(sigList.join(R`, \quad `)) + disp(R`\Sigma = ${mat(S)}`), true) +
      details('3. The columns of \\(U\\)', s3, true));
  }
  return { html, tex: ['% Singular value decomposition', R`\[ A^TA = ${mat(AtA)} \]`, R`\[ ${poly} \]`, R`\[ U = ${mat(U)}, \quad \Sigma = ${mat(S)}, \quad V = ${mat(V)} \]`] };
}

// when the eigenvalues of AᵀA are not all rational: decimals
function svdNumeric(M, AtA, poly) {
  const m = M.length, n = M[0].length, A = toNum(M);
  const J = L.jacobiEigen(toNum(AtA));
  const order = J.values.map((_, i) => i).sort((a, b) => J.values[b] - J.values[a]);
  const lam = order.map(i => Math.max(J.values[i], 0)), sig = lam.map(Math.sqrt);
  const vs = order.map(i => J.vectors.map(r => r[i]));
  const tol = 1e-10 * (sig[0] || 1), r = sig.filter(s => s > tol).length;
  const us = vs.slice(0, r).map((v, k) => A.map(row => row.reduce((s, a, j) => s + a * v[j], 0) / sig[k]));
  for (let e = 0; e < m && us.length < m; e++) {           // extend to an orthonormal basis of ℝᵐ
    let w = Array.from({ length: m }, (_, i) => (i === e ? 1 : 0));
    us.forEach(u => { const d = u.reduce((s, x, i) => s + x * w[i], 0); w = w.map((x, i) => x - d * u[i]); });
    const len = Math.hypot(...w);
    if (len > 1e-8) us.push(w.map(x => x / len));
  }
  const U = us[0].map((_, i) => us.map(u => u[i])), V = vs[0].map((_, i) => vs.map(v => v[i]));
  const S = Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => (i === j && i < r ? sig[i] : 0)));
  const html = block('Result', disp(R`A = U\Sigma V^T, \qquad U \approx ${mat(approxM(U))}, \quad \Sigma \approx ${mat(approxM(S))}, \quad V \approx ${mat(approxM(V))}`) +
    `<p>The eigenvalues of \\(A^TA\\) are not all rational, so the singular values and the matrices are given to 4 decimal places:</p>` +
    disp(sig.slice(0, Math.min(m, n)).map((s, i) => R`\sigma_{${i + 1}} \approx ${fmt(s)}`).join(R`, \quad `)) +
    `<p>\\(A\\) has rank ${r}, the number of nonzero singular values.</p>`) +
    (showSteps() ? block('Steps', disp(R`A^TA = ${mat(AtA)}`) + disp(poly) + `<p>The columns of \\(V\\) are orthonormal eigenvectors of \\(A^TA\\) (eigenvalues in decreasing order); \\(\\mathbf{u}_i = A\\mathbf{v}_i/\\sigma_i\\) for \\(\\sigma_i > 0\\)${r < m ? ', and the other columns of \\(U\\) complete an orthonormal basis' : ''}.</p>`) : '');
  return { html, tex: ['% Singular value decomposition (to 4 decimal places)', R`\[ U \approx ${mat(approxM(U))}, \quad \Sigma \approx ${mat(approxM(S))}, \quad V \approx ${mat(approxM(V))} \]`] };
}
