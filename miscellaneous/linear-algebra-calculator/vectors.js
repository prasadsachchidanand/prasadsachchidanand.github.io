/*
 * The "Vectors" tab of the linear algebra calculator: a list of vectors v_1, …, v_k in ℝⁿ, ℙₙ or
 * M_{m×n} (and another vector w). Linear independence, a basis and the dimension of the span,
 * whether w is in the span (its coordinates), the Gram–Schmidt process, the orthogonal projection of
 * w, the orthogonal complement, and lengths, inner products and angles. For ℙₙ the inner product can
 * be an integral, values at points, or the dot product of the coefficients.
 * Each operation returns { html, tex }.
 */
import * as L from './la-core.js';
import * as S from './spaces.js';
import * as O from './ortho.js';
import { pickerHTML, setSpace, readSpace, varOf, basisPlaceholder } from './maps.js';
import { esc, showSteps, disp, stepsHTML, stepsTeX, block, details, boxedPivots, cleared, typeset } from './show.js';

const $ = id => document.getElementById(id);
const R = String.raw;
const { Q } = L;
const fail = html => { throw new S.InputError(html); };
const mat = L.texMatrix, vec = L.texVector;
const fmt = x => (Math.abs(x) < 5e-11 ? '0' : x.toFixed(4).replace(/\.?0+$/, ''));

const EXAMPLES = {
  dependent: { label: 'Dependent vectors in ℝ³', V: ['R', 3], S: '(1, 2, 3)\n(4, 5, 6)\n(2, 1, 0)', w: '(1, 1, 1)' },
  gs: { label: 'Gram–Schmidt in ℝ⁴', V: ['R', 4], S: '(1, 1, 1, 1)\n(0, 1, 1, 1)\n(0, 0, 1, 1)', w: '' },
  projection: { label: 'Projection onto a plane in ℝ³', V: ['R', 3], S: '(2, 5, -1)\n(-2, 1, 1)', w: '(1, 2, 3)' },
  coords: { label: 'ℙ₂: coordinates of a polynomial', V: ['P', 2], S: '1 + x\nx + x^2\n1 + x^2', w: '3 + 2x + x^2' },
  legendre: { label: 'ℙ₃: Gram–Schmidt, ∫ from −1 to 1', V: ['P', 3], S: '1\nx\nx^2\nx^3', w: '', ip: ['int', '-1', '1'] },
  values: { label: 'ℙ₂: inner product from values at −1, 0, 1', V: ['P', 2], S: '1\nx\nx^2', w: '', ip: ['pts', '-1, 0, 1'] },
  matrices: { label: 'M₂ₓ₂: span, basis and complement', V: ['M', 2, 2], S: '[1, 0; 0, 1]\n[0, 1; 1, 0]\n[1, 1; 1, 1]', w: '[1, 2; 3, 4]' },
  sum: { label: 'Sum and intersection of two planes in ℝ⁴', V: ['R', 4], S: '(1, 0, 1, 0)\n(0, 1, 0, 1)', U: '(1, 1, 0, 0)\n(1, 1, 1, 1)', w: '' },
  sumP: { label: 'ℙ₃: sum and intersection of two subspaces', V: ['P', 3], S: '1 + x\nx^2 - x^3', U: '1 + x + x^2 - x^3\nx + x^3\n1', w: '' },
};

// ---------------------------------------------------------------- reading the inputs
let st = { error: 'Not read yet.' };
const need = () => { if (st.error) fail(st.error); return st; };
const qpow = (q, k) => { let r = Q.ONE; for (let i = 0; i < k; i++) r = r.mul(q); return r; };

// the inner product: G (Gram matrix of the standard basis, null for the dot product) and its TeX
function innerProduct(V, X) {
  const box = $('vs-ip-box');
  box.hidden = V.kind !== 'P';
  if (V.kind === 'R') return { G: null, desc: R`the dot product \(\mathbf{u} \cdot \mathbf{v} = u_1v_1 + \dots + u_nv_n\)` };
  if (V.kind === 'M') return { G: null, desc: R`\(\langle A, B \rangle = \operatorname{tr}(A^TB)\), the sum of the products of corresponding entries` };
  const kind = $('vs-ip').value, n = V.n;
  $('vs-int').hidden = kind !== 'int';
  $('vs-pts').hidden = kind !== 'pts';
  const num = (id, what) => { try { return Q.parse($(id).value); } catch (e) { return fail(`${what}: ${esc(e.message)}.`); } };
  if (kind === 'int') {
    const a = num('vs-a', 'The lower limit a'), b = num('vs-b', 'The upper limit b');
    if (b.sub(a).sign() <= 0) fail('For the integral, take a &lt; b.');
    const G = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, k) => qpow(b, j + k + 1).sub(qpow(a, j + k + 1)).div(Q.int(j + k + 1))));
    return { G, desc: R`\(\langle p, q \rangle = \int_{${a.toTeX()}}^{${b.toTeX()}} p(${X})\,q(${X})\,d${X}\)` };
  }
  if (kind === 'pts') {
    const pts = $('vs-t').value.split(/[\s,;]+/).filter(Boolean).map(t => { try { return Q.parse(t); } catch (e) { return fail(`The points: ${esc(e.message)}.`); } });
    const distinct = pts.filter((t, i) => pts.findIndex(u => u.eq(t)) === i);
    if (distinct.length < n + 1) fail(R`On \(\mathbb{P}_{${n}}\) this is an inner product only with at least ${n + 1} different points (a nonzero polynomial of degree at most ${n} can vanish at ${n} points).`);
    const G = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, k) => pts.reduce((s, t) => s.add(qpow(t, j + k)), Q.ZERO)));
    return { G, desc: R`\(\langle p, q \rangle = ${pts.map(t => R`p(${t.toTeX()})q(${t.toTeX()})`).join(' + ')}\)` };
  }
  return { G: null, desc: R`\(\langle p, q \rangle = a_0b_0 + a_1b_1 + \dots + a_nb_n\), the dot product of the coefficients` };
}

function read() {
  try {
    const V = readSpace('vs-v');
    $('vs-s').placeholder = basisPlaceholder(V);
    const X = varOf($('vs-s').value + $('vs-u').value + $('vs-w').value);
    const { G, desc } = innerProduct(V, X);
    const vs = S.parseVectors($('vs-s').value, V, X, 'Vector');
    if (!vs.length) fail('Type the vectors, one per line.');
    const us = $('vs-u').value.trim() ? S.parseVectors($('vs-u').value, V, X, 'Vector u') : [];
    let w = null;
    if ($('vs-w').value.trim()) {
      const ws = S.parseVectors($('vs-w').value, V, X, 'The vector w');
      if (ws.length !== 1) fail('Type one vector w.');
      w = ws[0];
    }
    st = { V, X, vs, us, w, G, ip: O.ipFrom(G), desc, error: null };
    $('vs-status').innerHTML = `${vs.length} vector${vs.length === 1 ? '' : 's'} in V, dim V = ${V.dim}`;
    $('vs-status').dataset.kind = 'ok';
    $('vs-preview').innerHTML = disp(R`V = ${V.tex}`) + disp(vs.map((v, j) => R`\mathbf{v}_{${j + 1}} = ${v.tex}`).join(R`, \quad `)) + (us.length ? disp(us.map((u, j) => R`\mathbf{u}_{${j + 1}} = ${u.tex}`).join(R`, \quad `)) : '') + (w ? disp(R`\mathbf{w} = ${w.tex}`) : '') +
      `<p class="tl-muted">Inner product: ${desc}.</p>`;
  } catch (e) {
    if (!(e instanceof S.InputError)) console.error(e);
    st = { error: e instanceof S.InputError ? e.message : esc(e.message || e) };
    $('vs-status').innerHTML = st.error;
    $('vs-status').dataset.kind = 'error';
    $('vs-preview').innerHTML = '';
  }
  document.querySelectorAll('#la-panel-vectors [data-op]').forEach(b => { b.disabled = !!st.error; });
  if (!st.error) $('vs-member').disabled = $('vs-proj').disabled = !st.w;
  if (!st.error) $('vs-sum').disabled = !st.us.length;
  typeset($('vs-status'));
  typeset($('vs-preview'));
}

// ---------------------------------------------------------------- helpers
const vname = j => R`\mathbf{v}_{${j + 1}}`;
// v_1, v_2, v_3 or v_1, …, v_k (with sep '+' and coefficient names: c_1v_1 + … + c_kv_k)
function names(k, f, sep = ', ') {
  const xs = k <= 3 ? Array.from({ length: k }, (_, j) => f(j + 1)) : [f(1), sep === ', ' ? R`\dots` : R`\cdots`, f(k)];
  return xs.join(sep === ', ' ? ', ' : ` ${sep} `);
}
const vlist = (k, l = 'v') => names(k, j => R`\mathbf{${l}}_{${j}}`);
const combo = k => names(k, j => R`c_{${j}}\mathbf{v}_{${j}}`, '+');
const texOf = c => S.texCoords(st.V, c, st.X);
const ipT = (a, b) => (st.V.kind === 'R' ? R`${a} \cdot ${b}` : R`\langle ${a}, ${b} \rangle`);
const colsOf = vs => Array.from({ length: st.V.dim }, (_, i) => vs.map(v => v.c[i]));
const setOf = cs => R`\left\{ ${cs.map(texOf).join(R`,\; `)} \right\}`;
function lincomb(cs, names) {
  const ts = [];
  cs.forEach((c, j) => {
    if (c.isZero()) return;
    ts.push(c.isOne() ? names[j] : c.neg().isOne() ? `-${names[j]}` : `${c.toTeX()}${names[j]}`);
  });
  return ts.length ? ts.map((t, i) => (i === 0 ? t : t.startsWith('-') ? `- ${t.slice(1)}` : `+ ${t}`)).join(' ') : '0';
}
// how the vectors become columns of numbers
function coordsNote() {
  const V = st.V;
  if (V.kind === 'R') return '';
  return `<p>Each vector is replaced by its coordinate vector relative to the standard basis (its ${V.kind === 'P' ? 'coefficients' : 'entries, row by row'}). The coordinate map is an isomorphism, so the vectors are independent, or span, exactly when their coordinate vectors do.</p>`;
}
function rowReduceBlock(title, M, r, open = true, bar = -1) {
  return details(title, coordsNote() + disp(mat(M, bar)) + stepsHTML(r.steps, M, bar) + disp(R`\sim ${mat(boxedPivots(r.A, r.pivots), bar)}`), open);
}

// ---------------------------------------------------------------- the operations
function opIndep() {
  const { V, vs } = need(), k = vs.length, M = colsOf(vs);
  const r = L.rowReduce(M, { reduced: true });
  const piv = r.pivots.map(p => p[1]), free = [...Array(k).keys()].filter(j => !piv.includes(j));
  let html;
  if (!free.length) {
    html = block('Result', `<p>The vectors are <b>linearly independent</b>: every column of the matrix has a pivot, so the only solution of \\(${combo(k)} = \\mathbf{0}\\) is \\(${names(k, j => `c_{${j}}`, '=')} = 0\\).${k === V.dim ? ` There are ${k} = dim V of them, so they are a basis of \\(V = ${V.tex}\\).` : ''}</p>`);
  } else {
    const ns = L.nullSpace(M);
    const rel = cleared(ns.basis[0]);
    const each = free.map(f => R`\(${vname(f)} = ${lincomb(r.pivots.map(([row]) => r.A[row][f]), piv.map(vname))}\)`);
    html = block('Result', `<p>The vectors are <b>linearly dependent</b>${k > V.dim ? ` (there are ${k} of them, more than dim V = ${V.dim}, so this was certain)` : ''}. For example,</p>` +
      disp(R`${lincomb(rel, vs.map((_, j) => vname(j)))} = \mathbf{0}.`) +
      `<p>The pivot columns are ${piv.map(j => j + 1).join(', ')}, so \\(${piv.map(vname).join(', ')}\\) ${piv.length === 1 ? 'is' : 'are'} linearly independent, and each other vector is a combination of them: ${each.join('; ')}.</p>`);
  }
  if (showSteps()) html += block('Steps', `<p>Put the vectors as the columns of a matrix and row reduce: the vectors are independent exactly when every column has a pivot.</p>` + rowReduceBlock('Row reduce', M, r));
  return { html, tex: ['% Linear independence: row reduce the matrix of columns', stepsTeX(r.steps, M)] };
}

function opSpan() {
  const { V, vs } = need(), k = vs.length, M = colsOf(vs), dim = V.dim;
  const r = L.rowReduce(M, { reduced: true });
  const piv = r.pivots.map(p => p[1]), d = piv.length;
  let html = R`<p>A basis of \(\operatorname{Span}\{${vlist(k)}\}\): the vectors in the pivot columns,</p>` + disp(R`\left\{ ${piv.map(j => vs[j].tex).join(R`,\; `)} \right\} \quad (${piv.map(vname).join(', ')})`) +
    `<p>so the span has <b>dimension ${d}</b>.</p>`;
  let ext = null;
  if (d === dim) html += `<p>That is \\(\\dim V\\), so the vectors <b>span \\(V = ${V.tex}\\)</b>${k === d ? ' and are a basis of it' : ''}.</p>`;
  else {
    // extend: row reduce [v_1 … v_k | e_1 … e_dim]; the pivot columns among the e's complete the basis
    const E = S.stdBasis(V, st.X);
    const aug = M.map((row, i) => [...row, ...E.map(e => e.c[i])]);
    ext = L.rowReduce(aug, { reduced: false });
    const add = ext.pivots.map(p => p[1]).filter(j => j >= k).map(j => j - k);
    html += `<p>The span is a proper subspace: it is not all of \\(V\\) (dim V = ${dim}). Adding ${add.length === 1 ? 'this vector' : 'these vectors'} of the standard basis extends the basis to a basis of \\(V\\):</p>` +
      disp(R`\left\{ ${[...piv.map(j => vs[j].tex), ...add.map(j => E[j].tex)].join(R`,\; `)} \right\}`);
  }
  html = block('Result', html);
  if (showSteps()) {
    html += block('Steps', `<p>The pivot columns of a matrix are a basis of its column space, and the vectors they come from are a basis of the span.</p>` + rowReduceBlock('Row reduce the matrix of columns', M, r) +
      (ext ? details('Extend to a basis of V: row reduce \\([\\,\\mathbf{v}_1 \\cdots \\mathbf{v}_k \\mid \\text{the standard basis}\\,]\\)', disp(mat(M.map((row, i) => [...row, ...S.stdBasis(V).map(e => e.c[i])]), k)) + stepsHTML(ext.steps, M.map((row, i) => [...row, ...S.stdBasis(V).map(e => e.c[i])]), k), false) : ''));
  }
  return { html, tex: ['% A basis of the span: the pivot columns', stepsTeX(r.steps, M)] };
}

function opMember() {
  const { vs, w } = need(), k = vs.length, M = colsOf(vs);
  if (!w) fail('Type a vector w first.');
  const aug = M.map((row, i) => [...row, w.c[i]]);
  const s = L.solve(aug, k);
  let html;
  if (!s.consistent) {
    html = block('Result', `<p>\\(\\mathbf{w}\\) is <b>not</b> in \\(\\operatorname{Span}\\{${vlist(k)}\\}\\): the equation \\(${combo(k)} = \\mathbf{w}\\) has no solution (the reduced matrix has a row \\([0 \\cdots 0 \\mid c]\\) with \\(c \\neq 0\\)).</p>`);
  } else if (!s.free.length) {
    html = block('Result', `<p>\\(\\mathbf{w}\\) is in the span, in exactly one way:</p>` + disp(R`\mathbf{w} = ${lincomb(s.particular, vs.map((_, j) => vname(j)))}`) +
      `<p>The vectors are linearly independent, so they are a basis of their span, and the coordinate vector of \\(\\mathbf{w}\\) relative to this basis \\(\\mathcal{B}\\) is</p>` + disp(R`[\mathbf{w}]_{\mathcal{B}} = ${vec(s.particular)}.`));
  } else {
    const PAR = ['s', 't', 'u', 'r'];
    html = block('Result', `<p>\\(\\mathbf{w}\\) is in the span, in infinitely many ways, since the vectors are linearly dependent. All the choices of weights:</p>` +
      disp(R`\begin{bmatrix} ${k <= 4 ? Array.from({ length: k }, (_, j) => `c_{${j + 1}}`).join(R` \\ `) : R`c_1 \\ \vdots \\ c_{${k}}`} \end{bmatrix} = ${[vec(s.particular), ...s.basis.map((b, i) => `${PAR[i] || `t_{${i + 1}}`}\\,${vec(b)}`)].join(' + ')}`) +
      `<p>For example,</p>` + disp(R`\mathbf{w} = ${lincomb(s.particular, vs.map((_, j) => vname(j)))}.`));
  }
  if (showSteps()) html += block('Steps', `<p>Solve \\(${combo(k)} = \\mathbf{w}\\): row reduce the augmented matrix whose columns are the vectors and then \\(\\mathbf{w}\\).</p>` + rowReduceBlock('Row reduce', aug, { ...s, A: s.R }, true, k));
  return { html, tex: ['% Is w in the span? Row reduce [v_1 ... v_k | w]', stepsTeX(s.steps, aug, k)] };
}

// the normalization rows of a Gram–Schmidt basis
function normalizeRows(basis, units) {
  return basis.map((b, i) => {
    const n = O.sqrtTeX(b.nn), plain = R`\sqrt{${b.nn.toTeX()}}`;
    return R`\|\mathbf{v}_{${i + 1}}\| &= ${plain}${n === plain ? '' : ` = ${n}`}, & \mathbf{u}_{${i + 1}} &= ${O.unitTeX(units[i], texOf)}`;
  });
}
function opGS() {
  const { vs, ip, desc } = need();
  const gs = O.gramSchmidt(vs.map(v => v.c), ip);
  if (!gs.basis.length) fail('All the vectors are 0.');
  const units = gs.basis.map(b => O.unit(b.c, ip));
  const scaled = gs.basis.map(b => cleared(b.c));
  const differ = scaled.some((c, i) => c.some((x, t) => !x.sub(gs.basis[i].c[t]).isZero()));
  const dropped = gs.steps.filter(s => s.zero).map(s => s.k + 1);
  const g = O.gsShow(gs.steps, { texOf, ipT });
  let html = block('Result',
    `<p>An <b>orthogonal basis</b> of \\(\\operatorname{Span}\\{${vlist(vs.length, 'x')}\\}\\), with \\(\\mathbf{x}_j\\) the given vectors:</p>` +
    disp(R`\left\{ ${gs.basis.map(b => texOf(b.c)).join(R`,\; `)} \right\}`) +
    (differ ? `<p>Scaling each vector (which keeps them orthogonal) gives one without fractions:</p>` + disp(R`\left\{ ${scaled.map(texOf).join(R`,\; `)} \right\}`) : '') +
    `<p>Dividing each vector by its length gives an <b>orthonormal basis</b>:</p>` + disp(R`\left\{ ${units.map(u => O.unitTeX(u, texOf)).join(R`,\; `)} \right\}`) +
    (dropped.length ? `<p>Vector${dropped.length === 1 ? '' : 's'} ${dropped.join(', ')} ${dropped.length === 1 ? 'gives' : 'give'} \\(\\mathbf{0}\\) in the process (${dropped.length === 1 ? 'it is 0 or is' : 'each is 0 or'} in the span of the vectors before ${dropped.length === 1 ? 'it' : 'them'}), so ${dropped.length === 1 ? 'it is' : 'they are'} left out; the span has dimension ${gs.basis.length}.</p>` : '') +
    `<p class="tl-muted">Inner product: ${desc}.</p>`);
  const norm = normalizeRows(gs.basis, units);
  if (showSteps()) {
    html += block('Steps',
      details('1. The Gram–Schmidt process', `<p>\\(\\mathbf{v}_k\\) is \\(\\mathbf{x}_k\\) minus its projections onto the \\(\\mathbf{v}_j\\) found before it:</p>` + g.html, true) +
      details('2. Divide each \\(\\mathbf{v}_k\\) by its length', disp(R`\begin{aligned} ${norm.join(R` \\[1ex] `)} \end{aligned}`), true));
  }
  return { html, tex: ['% The Gram-Schmidt process', ...g.tex, R`\begin{align*}` + '\n' + norm.join(' \\\\\n') + '\n' + R`\end{align*}`] };
}

function opProj() {
  const { vs, w, ip, desc } = need();
  if (!w) fail('Type a vector w first.');
  const cs = vs.map(v => v.c);
  const orthogonal = cs.every((c, i) => !O.isZeroVec(c) && cs.every((d, j) => j <= i || ip(c, d).isZero()));
  let basis, gsHTML = '', gsTeX = [];
  if (orthogonal) basis = cs.map(c => ({ c, nn: ip(c, c) }));
  else {
    const gs = O.gramSchmidt(cs, ip);
    basis = gs.basis;
    const g = O.gsShow(gs.steps, { texOf, ipT });
    gsHTML = details('1. An orthogonal basis of W, by Gram–Schmidt', `<p>The vectors are not orthogonal, so first make an orthogonal basis \\(\\mathbf{v}_1, \\dots\\) of \\(W\\) (with \\(\\mathbf{x}_j\\) the given vectors):</p>` + g.html, true);
    gsTeX = g.tex;
  }
  const terms = basis.map(b => ({ num: ip(w.c, b.c), den: b.nn, b }));
  let yhat = w.c.map(() => Q.ZERO);
  terms.forEach(t => { const c = t.num.div(t.den); yhat = yhat.map((x, i) => x.add(c.mul(t.b.c[i]))); });
  const z = w.c.map((x, i) => x.sub(yhat[i])), d2 = ip(z, z);
  const W = R`W = \operatorname{Span}\{${vs.map((_, j) => vname(j)).join(', ')}\}`;
  const dist = d2.isZero() ? '0' : `${R`\sqrt{${d2.toTeX()}}`}${O.sqrtTeX(d2) === R`\sqrt{${d2.toTeX()}}` ? '' : ` = ${O.sqrtTeX(d2)}`} \\approx ${fmt(Math.sqrt(d2.num()))}`;
  let html = block('Result',
    disp(R`\hat{\mathbf{w}} = \operatorname{proj}_W \mathbf{w} = ${texOf(yhat)}`) + disp(R`\mathbf{w} - \hat{\mathbf{w}} = ${texOf(z)}`) +
    `<p>Here \\(${W}\\). \\(\\hat{\\mathbf{w}}\\) is the vector of \\(W\\) closest to \\(\\mathbf{w}\\), and \\(\\mathbf{w} - \\hat{\\mathbf{w}}\\) is orthogonal to \\(W\\). The distance from \\(\\mathbf{w}\\) to \\(W\\) is \\(\\|\\mathbf{w} - \\hat{\\mathbf{w}}\\| = ${dist}\\).${d2.isZero() ? ' It is 0: \\(\\mathbf{w}\\) is in \\(W\\).' : ''}</p>` +
    `<p class="tl-muted">Inner product: ${desc}.</p>`);
  const bn = orthogonal ? j => vname(j) : j => R`\mathbf{v}_{${j + 1}}`;
  const formula = terms.map((t, j) => R`\frac{${ipT(R`\mathbf{w}`, bn(j))}}{${ipT(bn(j), bn(j))}}\,${bn(j)}`).join(' + ');
  const nums = terms.map(t => { const c = t.num.div(t.den); return c.isZero() ? null : { c, b: t.b }; }).filter(Boolean)
    .map((x, i) => { const neg = x.c.sign() < 0, a = neg ? x.c.neg() : x.c; return `${neg ? '- ' : i ? '+ ' : ''}${O.termTeX(a, texOf(x.b.c))}`; }).join(' ');
  const proj = R`\begin{aligned} \hat{\mathbf{w}} &= ${formula} \\ &= ${nums || '0'} \\ &= ${texOf(yhat)} \end{aligned}`;
  if (showSteps()) {
    html += block('Steps', gsHTML + details(`${orthogonal ? '' : '2. '}Project \\(\\mathbf{w}\\) onto each vector of the orthogonal basis and add`,
      `<p>${terms.map((t, j) => R`\(${ipT(R`\mathbf{w}`, bn(j))} = ${t.num.toTeX()}\), \(${ipT(bn(j), bn(j))} = ${t.den.toTeX()}\)`).join('; ')}:</p>` + disp(proj), true));
  }
  return { html, tex: ['% Orthogonal projection of w onto W', ...gsTeX, R`\[ ${proj} \]`, R`\[ \mathbf{w} - \hat{\mathbf{w}} = ${texOf(z)} \]`] };
}

function opPerp() {
  const { V, vs, G, desc } = need();
  // x is in W⊥ exactly when ⟨v_i, x⟩ = 0 for every i: the rows v_iᵀG
  const rows = vs.map(v => (G ? G[0].map((_, j) => v.c.reduce((s, x, i) => s.add(x.mul(G[i][j])), Q.ZERO)) : v.c.slice()));
  const ns = L.nullSpace(rows);
  const basis = ns.basis.map(cleared);
  const dW = L.rowReduce(colsOf(vs), { reduced: false }).pivots.length;
  const name = R`W^{\perp}`;
  let html = block('Result', disp(basis.length ? R`${name} = \operatorname{Span} ${setOf(basis)}` : R`${name} = \{\mathbf{0}\}`) +
    `<p>Here \\(W = \\operatorname{Span}\\{${vs.map((_, j) => vname(j)).join(', ')}\\}\\) has dimension ${dW}, and \\(\\dim W^{\\perp} = \\dim V - \\dim W = ${V.dim} - ${dW} = ${basis.length}\\). A vector is in \\(W^{\\perp}\\) exactly when it is orthogonal to every \\(\\mathbf{v}_i\\).</p>` +
    `<p class="tl-muted">Inner product: ${desc}.</p>`);
  if (showSteps()) {
    const eq = V.kind === 'R' ? '<p>The rows of the matrix are the vectors, and \\(\\mathbf{x}\\) is orthogonal to each of them exactly when \\(A\\mathbf{x} = \\mathbf{0}\\): \\((\\operatorname{Row} A)^{\\perp} = \\operatorname{Nul} A\\).</p>'
      : `<p>Write \\(\\mathbf{x}\\) by its coordinates in the standard basis. Each condition \\(${ipT(R`\mathbf{v}_i`, R`\mathbf{x}`)} = 0\\) is one linear equation in them; row \\(i\\) holds its coefficients.</p>`;
    html += block('Steps', details('Solve the equations', eq + disp(mat(rows)) + stepsHTML(ns.steps, rows) + disp(R`\sim ${mat(boxedPivots(ns.R, ns.pivots))}`), true));
  }
  return { html, tex: ['% The orthogonal complement', stepsTeX(ns.steps, rows), R`\[ ${basis.length ? R`${name} = \operatorname{Span} ${setOf(basis)}` : R`${name} = \{\mathbf{0}\}`} \]`] };
}

function opLengths() {
  const { vs, ip, desc } = need(), k = vs.length;
  const Gm = vs.map(a => vs.map(b => ip(a.c, b.c)));
  const norms = vs.map((v, i) => { const n = O.sqrtTeX(Gm[i][i]), plain = R`\sqrt{${Gm[i][i].toTeX()}}`; return R`\|${vname(i)}\| = ${Gm[i][i].isZero() ? '0' : `${plain}${n === plain ? '' : ` = ${n}`}`}`; });
  const rows = [];
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
    const p = Gm[i][j], a = Gm[i][i], b = Gm[j][j];
    let cos = '', ang = '';
    if (!a.isZero() && !b.isZero()) {
      const c = O.times(L.sqrtQ(a.mul(b).inv()), p);
      cos = c.toTeX();
      const deg = Math.acos(Math.max(-1, Math.min(1, p.num() / Math.sqrt(a.num() * b.num())))) * 180 / Math.PI;
      ang = p.isZero() ? '90° (orthogonal)' : `≈ ${fmt(deg)}°`;
    }
    rows.push(`<tr><td>\\(${vname(i)}, ${vname(j)}\\)</td><td>\\(${p.toTeX()}\\)</td><td>${cos ? `\\(${cos}\\)` : '—'}</td><td>${ang || '—'}</td></tr>`);
  }
  const orthogonal = Gm.every((r, i) => r.every((x, j) => i === j || x.isZero()));
  const orthonormal = orthogonal && Gm.every((r, i) => r[i].isOne());
  const units = vs.map(v => (O.isZeroVec(v.c) ? null : O.unit(v.c, ip)));
  let html = block('Result',
    disp(norms.join(R`, \quad `)) +
    (k > 1 ? `<div class="la-table"><table><thead><tr><th>Pair</th><th>Inner product</th><th>\\(\\cos\\theta\\)</th><th>Angle \\(\\theta\\)</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '') +
    (k > 1 ? `<p>${orthonormal ? 'The vectors are <b>orthonormal</b>: orthogonal, and each of length 1.' : orthogonal ? 'The vectors are <b>orthogonal</b> (every pair has inner product 0), so they are linearly independent if none of them is 0.' : 'The vectors are <b>not orthogonal</b>.'}</p>` : '') +
    `<p>Unit vectors in the same directions:</p>` + disp(units.map((u, i) => (u ? R`\frac{${vname(i)}}{\|${vname(i)}\|} = ${O.unitTeX(u, texOf)}` : R`${vname(i)} = \mathbf{0}`)).join(R`, \quad `)) +
    `<p class="tl-muted">Inner product: ${desc}. The angle is given by \\(\\cos\\theta = ${ipT(R`\mathbf{u}`, R`\mathbf{v}`)} / (\\|\\mathbf{u}\\|\\,\\|\\mathbf{v}\\|)\\).</p>`);
  if (showSteps()) html += block('Steps', details('All the inner products', disp(R`\left[ ${ipT(R`\mathbf{v}_i`, R`\mathbf{v}_j`)} \right] = ${mat(Gm)}`), true));
  return { html, tex: ['% Lengths and inner products', R`\[ ${norms.join(R`, \quad `)} \]`, R`\[ \left[ ${ipT(R`\mathbf{v}_i`, R`\mathbf{v}_j`)} \right] = ${mat(Gm)} \]`] };
}

// ---------------------------------------------------------------- W₁ + W₂ and W₁ ∩ W₂
function opSum() {
  const { V, vs, us } = need();
  if (!us.length) fail(R`Type a second list \(\mathbf{u}_1, \dots, \mathbf{u}_m\) first.`);
  const k = vs.length, m = us.length, dim = V.dim;
  const W1 = R`W_1`, W2 = R`W_2`;
  const uname = j => R`\mathbf{u}_{${j + 1}}`;
  // bases of W₁ and W₂: the pivot columns
  const r1 = L.rowReduce(colsOf(vs), { reduced: false }), r2 = L.rowReduce(colsOf(us), { reduced: false });
  const b1 = r1.pivots.map(p => p[1]), b2 = r2.pivots.map(p => p[1]);
  // W₁ + W₂: the pivot columns of [v_1 … v_k u_1 … u_m]
  const both = colsOf([...vs, ...us]);
  const rs = L.rowReduce(both, { reduced: false });
  const bs = rs.pivots.map(p => p[1]);
  const sumBasis = bs.map(j => (j < k ? vs[j] : us[j - k]));
  const sumNames = bs.map(j => (j < k ? vname(j) : uname(j - k)));
  // W₁ ∩ W₂: a₁x₁ + … = b₁y₁ + … with x's, y's the two bases: the null space of [x's | −y's]
  const X1 = b1.map(j => vs[j].c), Y2 = b2.map(j => us[j].c);
  const Mint = Array.from({ length: dim }, (_, i) => [...X1.map(x => x[i]), ...Y2.map(y => y[i].neg())]);
  const ns = L.nullSpace(Mint);
  const inter = ns.basis.map(sol => cleared(X1[0].map((_, i) => X1.reduce((s, x, t) => s.add(sol[t].mul(x[i])), Q.ZERO))));
  const d1 = b1.length, d2 = b2.length, ds = bs.length, di = inter.length;
  const direct = di === 0;
  let words = '';
  if (ds === dim) words += ` \\(${W1} + ${W2}\\) is all of \\(V = ${V.tex}\\).`;
  if (di === d1 && d1 < d2) words += ` \\(${W1} \\subseteq ${W2}\\).`;
  else if (di === d2 && d2 < d1) words += ` \\(${W2} \\subseteq ${W1}\\).`;
  else if (di === d1 && d1 === d2) words += ` \\(${W1} = ${W2}\\).`;
  if (direct) words += ` Since \\(${W1} \\cap ${W2} = \\{\\mathbf{0}\\}\\), the sum is a <b>direct sum</b>, \\(${W1} \\oplus ${W2}\\)${ds === dim ? `, so \\(V = ${W1} \\oplus ${W2}\\)` : ''}.`;
  let html = block('Result',
    `<p>Here \\(${W1} = \\operatorname{Span}\\{${vlist(k)}\\}\\) has dimension ${d1}, and \\(${W2} = \\operatorname{Span}\\{${vlist(m, 'u')}\\}\\) has dimension ${d2}.</p>` +
    `<p><b>Sum</b> (dimension ${ds}): a basis of \\(${W1} + ${W2} = \\operatorname{Span}\\{${vlist(k)}, ${vlist(m, 'u')}\\}\\) is</p>` +
    disp(R`\left\{ ${sumBasis.map(v => v.tex).join(R`,\; `)} \right\} \quad (${sumNames.join(', ')})`) +
    `<p><b>Intersection</b> (dimension ${di}): ${di ? 'a basis of \\(' + W1 + ' \\cap ' + W2 + '\\) is' : '\\(' + W1 + ' \\cap ' + W2 + ' = \\{\\mathbf{0}\\}\\).'}</p>` +
    (di ? disp(setOf(inter)) : '') +
    `<p>Check: \\(\\dim(${W1} + ${W2}) = \\dim ${W1} + \\dim ${W2} - \\dim(${W1} \\cap ${W2})\\), that is, \\(${ds} = ${d1} + ${d2} - ${di}\\).${words}</p>`);
  if (showSteps()) {
    const xs = b1.map(j => vname(j)), ys = b2.map(j => uname(j));
    const coefs = (n, l) => Array.from({ length: n }, (_, t) => `${l}_{${t + 1}}`);
    const a = coefs(xs.length, 'a'), b = coefs(ys.length, 'b');
    const eq = R`${xs.map((x, t) => `${a[t]}${x}`).join(' + ')} = ${ys.map((y, t) => `${b[t]}${y}`).join(' + ')}`;
    const sols = ns.basis.map(sol => R`(${[...a, ...b].join(', ')}) = (${sol.map(q => q.toTeX()).join(', ')})`);
    html += block('Steps',
      details(R`Bases of \(W_1\) and \(W_2\): the pivot columns`, coordsNote() + disp(R`${mat(colsOf(vs))} \sim ${mat(boxedPivots(r1.A, r1.pivots))}`) +
        `<p>so \\(${W1}\\) has basis \\(${xs.join(', ')}\\);</p>` + disp(R`${mat(colsOf(us))} \sim ${mat(boxedPivots(r2.A, r2.pivots))}`) + `<p>so \\(${W2}\\) has basis \\(${ys.join(', ')}\\).</p>`, false) +
      details(R`\(W_1 + W_2\): row reduce the matrix of all the vectors`, `<p>\\(${W1} + ${W2}\\) is spanned by all the vectors together, so its basis is given by the pivot columns:</p>` + rowReduceBlock('Row reduce', both, rs, true, k), true) +
      details(R`\(W_1 \cap W_2\): a vector in both spans`, `<p>A vector is in both exactly when it is a combination of the basis of \\(${W1}\\) and also of the basis of \\(${W2}\\):</p>` + disp(eq) +
        `<p>Moving everything to one side gives a homogeneous system; its matrix has the basis vectors of \\(${W1}\\) as columns, then minus those of \\(${W2}\\):</p>` +
        disp(mat(Mint)) + stepsHTML(ns.steps, Mint) + disp(R`\sim ${mat(boxedPivots(ns.R, ns.pivots))}`) +
        (sols.length ? `<p>Each basic solution gives a vector \\(${a.map((c, t) => `${c}${xs[t]}`).join(' + ')}\\) of the intersection (here scaled to clear fractions):</p>` + disp(sols.map((x, t) => R`${x} \;\Rightarrow\; ${texOf(inter[t])}`).join(R` \\ `).replace(/^/, R`\begin{gathered} `) + R` \end{gathered}`) : '<p>The only solution is 0, so the intersection is \\(\\{\\mathbf{0}\\}\\).</p>'), true));
  }
  return { html, tex: ['% W_1 + W_2: the pivot columns of all the vectors', stepsTeX(rs.steps, both, k), '% W_1 \\cap W_2: the null space of [basis of W_1 | -(basis of W_2)]', stepsTeX(ns.steps, Mint),
    R`\[ ${di ? R`W_1 \cap W_2 = \operatorname{Span} ${setOf(inter)}` : R`W_1 \cap W_2 = \{\mathbf{0}\}`} \]`] };
}

export const VEC_OPS = { 'vec-indep': opIndep, 'vec-span': opSpan, 'vec-member': opMember, 'vec-gs': opGS, 'vec-proj': opProj, 'vec-perp': opPerp, 'vec-lengths': opLengths, 'vec-sum': opSum };
export const VEC_TITLES = { 'vec-indep': 'Linear independence', 'vec-span': 'A basis of the span', 'vec-member': 'Coordinates of w (is w in the span?)', 'vec-gs': 'The Gram–Schmidt process', 'vec-proj': 'Orthogonal projection', 'vec-perp': 'The orthogonal complement', 'vec-lengths': 'Lengths, inner products and angles', 'vec-sum': 'Sum and intersection of two subspaces' };

// ---------------------------------------------------------------- setting up the tab
function load(e) {
  setSpace('vs-v', e.V);
  $('vs-s').value = e.S;
  $('vs-w').value = e.w || '';
  $('vs-u').value = e.U || '';
  if (e.ip) {
    $('vs-ip').value = e.ip[0];
    if (e.ip[0] === 'int') { $('vs-a').value = e.ip[1]; $('vs-b').value = e.ip[2]; }
    if (e.ip[0] === 'pts') $('vs-t').value = e.ip[1];
  }
}
export function initVectors() {
  const el = document.querySelector('[data-space="vs-v"]');
  if (!el.innerHTML) el.innerHTML = pickerHTML('vs-v', false);
  $('vs-example').insertAdjacentHTML('beforeend', Object.entries(EXAMPLES).map(([k, e]) => `<option value="${k}">${esc(e.label)}</option>`).join(''));
  load(EXAMPLES.dependent);
  let t;
  const panel = $('la-panel-vectors');
  panel.addEventListener('input', e => { if (e.target.matches('textarea, input[type="text"]')) { clearTimeout(t); t = setTimeout(read, 250); } else read(); });
  panel.addEventListener('change', e => { if (e.target.id !== 'vs-example' && !e.target.classList.contains('la-steps-box')) read(); });
  $('vs-example').addEventListener('change', e => { const x = EXAMPLES[e.target.value]; if (x) { load(x); read(); } e.target.value = ''; });
  read();
}
