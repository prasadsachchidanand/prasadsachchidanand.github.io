/*
 * Orthogonality, exactly: inner products, the Gram–Schmidt process, and unit vectors written as
 * (1/√N)·w with w a vector of integers, so that 1/√6 stays 1/√6. Used by factor.js (QR, SVD,
 * orthogonal diagonalization) and vectors.js (the Vectors tab).
 * Vectors are coordinate arrays of fractions; an inner product is a function ip(u, v).
 */
import * as L from './la-core.js';
import { cleared, disp } from './show.js';

const R = String.raw;
const { Q } = L;

export const dot = (u, v) => u.reduce((s, x, i) => s.add(x.mul(v[i])), Q.ZERO);
// ⟨u, v⟩ = uᵀ G v (G: the Gram matrix of the standard basis); G null: the dot product
export function ipFrom(G) {
  if (!G) return dot;
  return (u, v) => u.reduce((s, ui, i) => (ui.isZero() ? s : s.add(ui.mul(G[i].reduce((t, g, j) => t.add(g.mul(v[j])), Q.ZERO)))), Q.ZERO);
}
export const isZeroVec = v => v.every(x => x.isZero());
const sub = (u, v) => u.map((x, i) => x.sub(v[i]));
const scale = (v, c) => v.map(x => x.mul(c));

// The Gram–Schmidt process. Each step: x_k, the terms ⟨x_k, v_j⟩ / ⟨v_j, v_j⟩, and the new v
// (dropped when it is 0, i.e. x_k is in the span of the vectors before it).
export function gramSchmidt(xs, ip) {
  const basis = [], steps = [];
  xs.forEach((x, k) => {
    const terms = basis.map((b, j) => { const num = ip(x, b.c); return { j, num, den: b.nn, coef: num.div(b.nn) }; });
    let v = x.slice();
    terms.forEach(t => { if (!t.coef.isZero()) v = sub(v, scale(basis[t.j].c, t.coef)); });
    const zero = isZeroVec(v);
    const step = { k, x, terms, v, zero, index: zero ? null : basis.length };
    steps.push(step);
    if (!zero) basis.push({ c: v, nn: ip(v, v), from: k });
  });
  return { basis, steps };
}

// a unit vector: u = w/√N with w a positive multiple of v with integer entries (as far as the
// fractions allow) and N = ⟨w, w⟩; f = 1/√N exactly (a fraction or y√k)
export function unit(v, ip) {
  const w = cleared(v), N = ip(w, w);
  return { w, N, f: L.sqrtQ(N.inv()) };
}
// f·q for a fraction q, as a fraction or y√k
export const times = (f, q) => (f instanceof L.QS ? new L.QS(Q.ZERO, f.y.mul(q), f.d) : f.mul(q));
// the entries of a unit vector
export const unitEntries = u => u.w.map(q => times(u.f, q));
// 1/√N written as a factor: \frac{1}{\sqrt{6}}, \frac{1}{2\sqrt{3}}, \frac{1}{3}; '' for 1
export function invSqrtTeX(N) {
  if (N.isInt()) {
    const [s, k] = L.squareFree(N.n);
    if (k === 1n) return s === 1n ? '' : R`\frac{1}{${s}}`;
    return R`\frac{1}{${s === 1n ? '' : s}\sqrt{${k}}}`;
  }
  return L.sqrtQ(N.inv()).toTeX();
}
export const sqrtTeX = N => L.sqrtQ(N).toTeX();
// a unit vector as factor · vector: \frac{1}{\sqrt{6}} \begin{bmatrix}…\end{bmatrix}
export function unitTeX(u, texOf) {
  const f = invSqrtTeX(u.N), t = texOf(u.w);
  if (!f) return t;
  if (t === '1') return f;                       // the constant polynomial 1
  return / [+-] /.test(t) ? R`${f}\left(${t}\right)` : R`${f}${t}`;
}

// ---------------------------------------------------------------- the Gram–Schmidt steps, shown
// texOf: TeX of a vector from its coordinates; ipT(a, b): TeX of an inner product of two names;
// x(k), v(k): the names of the given and the new vectors (k from 1)
const wrap = t => (/ [+-] /.test(t) ? R`\left(${t}\right)` : t);
// a·v for a positive number a and the TeX of a vector: 3\begin{bmatrix}…, \frac{1}{3}(1 + x), and \frac{1}{3} for a·1
export const termTeX = (a, t) => (t === '1' ? a.toTeX() : `${a.isOne() ? '' : a.toTeX()}${wrap(t)}`);
export function gsLines(steps, { texOf, ipT, x = k => R`\mathbf{x}_{${k}}`, v = k => R`\mathbf{v}_{${k}}` }) {
  const vecOf = j => steps.find(s => s.index === j).v;
  return steps.map(s => {
    const xk = x(s.k + 1);
    if (!s.terms.length) {
      return { step: s, ips: '', tex: s.zero ? R`${xk} &= \mathbf{0}` : R`${v(s.index + 1)} &= ${xk} = ${texOf(s.x)}` };
    }
    const formula = s.terms.map(t => R` - \frac{${ipT(xk, v(t.j + 1))}}{${ipT(v(t.j + 1), v(t.j + 1))}}\,${v(t.j + 1)}`).join('');
    const nums = s.terms.filter(t => !t.coef.isZero()).map(t => {
      const minus = t.coef.sign() > 0, a = minus ? t.coef : t.coef.neg();
      return `${minus ? '-' : '+'} ${termTeX(a, texOf(vecOf(t.j)))}`;
    }).join(' ');
    const rows = s.zero
      ? [R`${xk}${formula} &= ${texOf(s.x)} ${nums}`, R`&= ${texOf(s.v)}`]
      : [R`${v(s.index + 1)} &= ${xk}${formula}`, ...(nums ? [R`&= ${texOf(s.x)} ${nums}`] : []), R`&= ${texOf(s.v)}`];
    const ips = s.terms.map(t => R`\(${ipT(xk, v(t.j + 1))} = ${t.num.toTeX()}\), \(${ipT(v(t.j + 1), v(t.j + 1))} = ${t.den.toTeX()}\)`).join('; ');
    return { step: s, ips, tex: rows.join(R` \\ `) };
  });
}

// HTML and LaTeX of the whole process
export function gsShow(steps, opts) {
  const lines = gsLines(steps, opts);
  const { x = k => R`\mathbf{x}_{${k}}` } = opts;
  let html = '';
  const tex = [];
  lines.forEach(l => {
    const s = l.step;
    if (l.ips) html += `<p>${l.ips}:</p>`;
    html += disp(R`\begin{aligned} ${l.tex} \end{aligned}`);
    if (s.zero) html += `<p class="tl-muted">This is \\(\\mathbf{0}\\): \\(${x(s.k + 1)}\\) is in the span of the vectors before it, so it adds nothing and is left out.</p>`;
    tex.push(R`\begin{align*}` + '\n' + l.tex + '\n' + R`\end{align*}`);
  });
  return { html, tex };
}
