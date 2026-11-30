/*
 * "Row operations by hand" on the Matrix tab: the student types row operations (R1 <-> R2,
 * R3 -> 1/2 R3, R2 -> R2 - 3R1, …), they are applied one at a time, and the page says when the
 * matrix is in echelon form or reduced echelon form. Undo, start again, and a suggested next step
 * (the next step of the usual elimination). Exact arithmetic (la-core.js).
 */
import * as L from './la-core.js';
import { InputError } from './spaces.js';
import { esc, disp, block, stepsTeX } from './show.js';

const R = String.raw;
const { Q } = L;
const fail = html => { throw new InputError(html); };

let state = null;           // { start, bar, steps: [{ op (TeX), text, M }], message }
const key = (M, bar) => JSON.stringify([bar, M.map(r => r.map(String))]);
const current = () => (state.steps.length ? state.steps[state.steps.length - 1].M : state.start);

// ---------------------------------------------------------------- reading a row operation
// R1 <-> R2 | R3 -> 1/2 R3 | R3 -> R3/2 | R2 -> R2 - 3R1 | R2 -> 2R2 + (1/3)R1 | R2 = R2 - R1
function parseOp(text, m) {
  let s = String(text).replace(/[−–—]/g, '-').replace(/[↔⟷]/g, '<->').replace(/[→⟶]|=>|:=/g, '->').replace(/\s+/g, '')
    .replace(/_\{?(\d+)\}?/g, '$1').replace(/r/g, 'R').replace(/·|\*/g, '');
  const row = (k, where) => {
    const i = Number(k) - 1;
    if (!(i >= 0 && i < m)) fail(`There is no row ${esc(k)}: the matrix has ${m} rows.`);
    return i;
  };
  let mm = /^R(\d+)<->R(\d+)$/.exec(s) || /^R(\d+)<>R(\d+)$/.exec(s) || /^swapR?(\d+),?R?(\d+)$/i.exec(s);
  if (mm) {
    const i = row(mm[1], ''), j = row(mm[2], '');
    if (i === j) fail('Swapping a row with itself does nothing.');
    return { type: 'swap', i, j };
  }
  mm = /^R(\d+)(?:->|=)(.+)$/.exec(s);
  if (!mm) fail('Write a row operation such as <b>R1 &lt;-&gt; R2</b>, <b>R3 -&gt; 1/2 R3</b> or <b>R2 -&gt; R2 - 3R1</b>.');
  const i = row(mm[1], ' on the left');
  const rhs = mm[2];
  const coef = Array.from({ length: m }, () => Q.ZERO);
  const term = /([+-]?)(\((-?[\d.]+(?:\/[\d.]+)?)\)|-?[\d.]+(?:\/[\d.]+)?)?R(\d+)(\/([\d.]+))?/y;
  let at = 0, any = false;
  while (at < rhs.length) {
    term.lastIndex = at;
    const t = term.exec(rhs);
    if (!t || (any && !t[1])) fail(`I can’t read “${esc(rhs.slice(at)) || esc(rhs)}”. The right-hand side should be a combination of rows, such as R2 - 3R1 or 1/2 R3.`);
    let c;
    try { c = t[3] ? Q.parse(t[3]) : t[2] ? Q.parse(t[2]) : Q.ONE; } catch (e) { fail(esc(e.message)); }
    if (t[6]) { const d = Q.parse(t[6]); if (d.isZero()) fail('Division by zero.'); c = c.div(d); }
    if (t[1] === '-') c = c.neg();
    const j = row(t[4], '');
    coef[j] = coef[j].add(c);
    at = term.lastIndex; any = true;
  }
  if (!any) fail('The right-hand side is empty.');
  if (coef[i].isZero()) fail(`The new row ${i + 1} must still contain R${i + 1} (with a nonzero number in front); otherwise the operation can’t be undone and the row space may change.`);
  const others = coef.map((c, j) => (j !== i && !c.isZero() ? j : -1)).filter(j => j >= 0);
  if (!others.length) {
    if (coef[i].isOne()) fail('That leaves the row as it is.');
    return { type: 'scale', i, c: coef[i] };
  }
  if (coef[i].isOne() && others.length === 1) return { type: 'add', i, r: others[0], c: coef[others[0]] };
  return { type: 'combo', i, coef };
}
const cT = c => (c.isOne() ? '' : c.neg().isOne() ? '-' : c.toTeX().includes('frac') ? `${c.toTeX()}\\,` : c.toTeX());
function opTeX(o) {
  if (o.type === 'swap') return R`R_{${o.i + 1}} \leftrightarrow R_{${o.j + 1}}`;
  if (o.type === 'scale') return R`R_{${o.i + 1}} \to ${cT(o.c)}R_{${o.i + 1}}`;
  const terms = (o.type === 'add' ? [[o.i, Q.ONE], [o.r, o.c]] : [[o.i, o.coef[o.i]], ...o.coef.map((c, j) => [j, c]).filter(([j, c]) => j !== o.i && !c.isZero())]);
  return R`R_{${o.i + 1}} \to ` + terms.map(([j, c], k) => {
    const neg = c.sign() < 0, a = neg ? c.neg() : c;
    return `${k ? (neg ? ' - ' : ' + ') : neg ? '-' : ''}${cT(a)}R_{${j + 1}}`;
  }).join('');
}
const opText = o => opTeX(o).replace(/R_\{(\d+)\}/g, 'R$1').replace(/\\leftrightarrow/g, '<->').replace(/\\to/g, '->').replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '$1/$2').replace(/\\,/g, ' ').replace(/\s+/g, ' ').trim();
function apply(M, o) {
  const A = M.map(r => r.slice());
  if (o.type === 'swap') [A[o.i], A[o.j]] = [A[o.j], A[o.i]];
  else if (o.type === 'scale') A[o.i] = A[o.i].map(v => v.mul(o.c));
  else if (o.type === 'add') A[o.i] = A[o.i].map((v, k) => v.add(o.c.mul(M[o.r][k])));
  else A[o.i] = A[o.i].map((_, k) => o.coef.reduce((s, c, j) => s.add(c.mul(M[j][k])), Q.ZERO));
  return A;
}

// ---------------------------------------------------------------- where the matrix stands
function status(M) {
  const lead = M.map(r => r.findIndex(v => !v.isZero()));       // −1 for a zero row
  for (let i = 0; i < M.length; i++) {
    if (lead[i] < 0 && lead.slice(i + 1).some(l => l >= 0)) return { echelon: false, why: `row ${i + 1} is zero, but a row below it is not (zero rows go at the bottom)` };
    if (i > 0 && lead[i] >= 0 && lead[i] <= lead[i - 1]) return { echelon: false, why: `the leading entry of row ${i + 1} is not to the right of the leading entry of row ${i}` };
  }
  const piv = lead.map((c, i) => [i, c]).filter(([, c]) => c >= 0);
  const notOne = piv.find(([i, c]) => !M[i][c].isOne());
  const notClear = piv.find(([i, c]) => M.some((r, k) => k !== i && !r[c].isZero()));
  return { echelon: true, piv, reduced: !notOne && !notClear, notOne, notClear };
}

// ---------------------------------------------------------------- the operation
export function opRowOps(M, bar) {
  if (!state || state.key !== key(M, bar)) state = { key: key(M, bar), start: M, bar, steps: [], message: '' };
  const now = current(), st = status(now);
  const word = st.reduced ? `<b>Reduced row echelon form.</b> Done: the pivots are in column${st.piv.length === 1 ? '' : 's'} ${st.piv.map(([, c]) => c + 1).join(', ') || '(none: the zero matrix)'}.`
    : st.echelon ? `<b>Row echelon form</b> (pivots in column${st.piv.length === 1 ? '' : 's'} ${st.piv.map(([, c]) => c + 1).join(', ')}). To reach the reduced form, ${st.notOne ? `make the pivot in row ${st.notOne[0] + 1} equal to 1` : `clear the entries above the pivot in row ${st.notClear[0] + 1}`}.`
    : `Not yet in echelon form: ${st.why}.`;
  const hist = state.steps.length
    ? `<ol class="la-steps">${state.steps.map(s => `<li>${disp(R`\xrightarrow{\;${s.op}\;} ${L.texMatrix(s.M, bar)}`)}</li>`).join('')}</ol>`
    : '<p class="tl-muted">No row operations yet.</p>';
  const html =
    `<form class="ro-form" id="ro-form" autocomplete="off"><input type="text" id="ro-input" class="la-line" spellcheck="false" autocapitalize="off" aria-label="A row operation" placeholder="R2 -> R2 - 3R1" value="${esc(state.draft || '')}">` +
    `<button type="submit" class="tl-btn"><i class="fas fa-play"></i> Apply</button></form>` +
    `<div class="ro-tools"><button type="button" class="tl-btn" data-ro="hint"><i class="fas fa-lightbulb"></i> Suggest a step</button>` +
    `<button type="button" class="tl-btn" data-ro="undo"${state.steps.length ? '' : ' disabled'}><i class="fas fa-rotate-left"></i> Undo</button>` +
    `<button type="button" class="tl-btn" data-ro="reset"${state.steps.length ? '' : ' disabled'}><i class="fas fa-arrows-rotate"></i> Start again</button></div>` +
    `<p class="la-help">Swap: <code>R1 &lt;-&gt; R2</code>. Scale: <code>R3 -&gt; 1/2 R3</code> or <code>R3 -&gt; -R3</code>. Replace: <code>R2 -&gt; R2 - 3R1</code>. Several at once: <code>R2 -&gt; R2 - R1, R3 -&gt; R3 - 2R1</code> (or separate them by <code>;</code> or “and”).</p>` +
    (state.message ? `<p class="tl-status" data-kind="${state.messageKind || 'error'}" id="ro-message">${state.message}</p>` : '') +
    block('Now', disp(L.texMatrix(now, bar)) + `<p>${word}</p>`) +
    block(`Your row operations (${state.steps.reduce((t, x) => t + (x.count || 1), 0)})`, disp(L.texMatrix(state.start, bar)) + hist);
  const tex = state.steps.length ? ['% Row operations', stepsTeX(state.steps, state.start, bar)] : [];
  return { html, tex };
}

// an action from the page: { kind: 'apply', text } | { kind: 'undo' | 'reset' | 'hint' }
export function rowOpsAction(a) {
  if (!state) return;
  state.message = ''; state.messageKind = ''; state.draft = '';
  if (a.kind === 'undo') { state.steps.pop(); return; }
  if (a.kind === 'reset') { state.steps = []; return; }
  const M = current();
  if (a.kind === 'hint') {
    const r = L.rowReduce(M, { reduced: true, cols: state.bar >= 0 ? state.bar : undefined });
    if (!r.steps.length) { state.message = status(M).reduced ? 'The matrix is already in reduced echelon form.' : 'No more row operations are needed.'; state.messageKind = 'info'; return; }
    const t = r.steps[0].op.replace(/R_\{(\d+)\}/g, 'R$1').replace(/\\leftrightarrow/g, '<->').replace(/\\to/g, '->').replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '$1/$2').replace(/\\,/g, ' ').replace(/\s+/g, ' ').trim();
    state.message = `A next step of the usual elimination: <code>${esc(t)}</code> <button type="button" class="tl-btn" data-ro="use" data-text="${esc(t)}">Apply it</button>`;
    state.messageKind = 'info';
    return;
  }
  // several operations: separated by ; or "and", or by a comma before the next R… ->
  const parts = String(a.text || '').split(/;|\n|\band\b|,(?=\s*[Rr]\s*_?\{?\d+\}?\s*(?:->|→|=>|:=|=|<->|<>|↔))/i).map(x => x.trim()).filter(Boolean);
  if (!parts.length) { state.message = 'Type a row operation first.'; return; }
  try {
    let A = M;
    const done = [], changed = new Map(), notes = [];      // changed: row → the operation that changed it
    parts.forEach((p, k) => {
      const o = parseOp(p, A.length);
      // the rows this operation reads, other than the one it changes
      const reads = o.type === 'swap' ? [o.i, o.j] : o.type === 'add' ? [o.r] : o.type === 'combo' ? o.coef.map((c, j) => (j !== o.i && !c.isZero() ? j : -1)).filter(j => j >= 0) : [];
      reads.filter(j => changed.has(j)).forEach(j => notes.push(`operation ${k + 1} uses the new row ${j + 1}, as changed by operation ${changed.get(j) + 1}`));
      A = apply(A, o);
      (o.type === 'swap' ? [o.i, o.j] : [o.i]).forEach(j => changed.set(j, k));
      done.push({ op: opTeX(o), combo: o.type === 'combo' });
    });
    // one step for the lot, with the operations stacked over the arrow
    state.steps.push({ op: done.length === 1 ? done[0].op : `\\substack{${done.map(d => d.op).join(' \\\\ ')}}`, M: A, count: done.length });
    const msgs = [];
    if (notes.length) msgs.push(`The operations are done one after another, in the order written, so ${notes.join('; ')}. Done all at once from the old rows, they would give something else.`);
    if (done.some(d => d.combo)) msgs.push('Note: that includes more than one elementary row operation at once (a scaling and a replacement).');
    if (msgs.length) { state.message = msgs.join(' '); state.messageKind = 'info'; }
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    state.message = e.message;
    state.draft = a.text;
  }
}
