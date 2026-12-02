/*
 * Copying part of an answer in the linear algebra calculator.
 *
 * Select any part of the output (one step, a few steps, a sentence with maths in it) and a small
 * bar offers Typst and LaTeX for just that part. Clicking a formula selects the whole formula, so a
 * single step takes one click (or tap). The maths is the TeX that MathJax typeset each formula
 * from, so what is copied is what is shown; a formula only partly inside the selection is copied
 * whole. "Copy LaTeX" and "Copy Typst" at the top still copy the whole answer.
 */
import { mathToTypst } from './typst.js';

const BLOCK = new Set(['P', 'DIV', 'LI', 'OL', 'UL', 'SECTION', 'H2', 'H3', 'H4', 'TABLE', 'THEAD', 'TBODY', 'TR', 'DETAILS', 'SUMMARY', 'FIGURE', 'FORM', 'PRE']);
const SKIP = new Set(['BUTTON', 'INPUT', 'TEXTAREA', 'SELECT', 'SCRIPT', 'STYLE', 'TEMPLATE']);

// the formulas typeset inside root: mjx-container -> { tex, display }
function formulas(root) {
  const mj = window.MathJax, map = new Map();
  if (mj && mj.startup && mj.startup.document && mj.startup.document.getMathItemsWithin) {
    for (const it of mj.startup.document.getMathItemsWithin(root)) map.set(it.typesetRoot, { tex: it.math, display: !!it.display });
  }
  return map;
}

// The part of root inside range, as lines; a line is a list of pieces { text } or { tex, display }.
// A displayed formula is a line of its own; a heading's line has .heading set (it is copied in bold).
const HEADS = new Set(['H2', 'H3', 'H4', 'SUMMARY']);
export function selectedLines(range, root) {
  const math = formulas(root);
  const lines = [[]];
  const last = () => lines[lines.length - 1];
  const newLine = () => { if (last().length) lines.push([]); };
  const visit = node => {
    if (!range.intersectsNode(node)) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const a = node === range.startContainer ? range.startOffset : 0;
      const b = node === range.endContainer ? range.endOffset : node.data.length;
      if (b > a) last().push({ text: node.data.slice(a, b) });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || SKIP.has(node.tagName)) return;
    if (math.has(node)) {
      const f = math.get(node);
      if (f.display) { newLine(); last().push(f); newLine(); } else last().push(f);
      return;
    }
    if (node.hidden || getComputedStyle(node).display === 'none') return;
    const block = BLOCK.has(node.tagName);
    if (block) newLine();
    const kids = node.tagName === 'DETAILS' && !node.open ? [...node.children].filter(k => k.tagName === 'SUMMARY') : [...node.childNodes];
    const head = HEADS.has(node.tagName);
    if (head) last().heading = true;
    kids.forEach(visit);
    if (head && !last().length) last().heading = false;     // nothing of the heading was selected
    if (node.tagName === 'TD' || node.tagName === 'TH') last().push({ text: ' ' });
    if (block) newLine();
  };
  visit(root);
  return lines.map(l => Object.assign(tidy(l), { heading: !!l.heading })).filter(l => l.length);
}

// join neighbouring text, collapse white space, drop what is left empty
function tidy(line) {
  const out = [];
  line.forEach(p => {
    if (p.text != null && out.length && out[out.length - 1].text != null) out[out.length - 1] = { text: out[out.length - 1].text + p.text };
    else out.push(p);
  });
  out.forEach((p, k) => {
    if (p.text == null) return;
    let s = p.text.replace(/\s+/g, ' ');
    if (k === 0) s = s.replace(/^ /, '');
    if (k === out.length - 1) s = s.replace(/ $/, '');
    p.text = s;
  });
  return out.filter(p => p.text == null || p.text !== '');
}

const isDisplay = line => line.length === 1 && line[0].display;
// text lines are paragraphs (a blank line between them); a display needs no blank line around it
const joinLines = (lines, render) => lines.map(render).reduce((acc, s, k) =>
  (k === 0 ? s : acc + (isDisplay(lines[k - 1]) || isDisplay(lines[k]) ? '\n' : '\n\n') + s), '');

// ---------------------------------------------------------------- LaTeX
const UNICODE_TEX = { '×': '\\(\\times\\)', '−': '\\(-\\)', '→': '\\(\\to\\)', '←': '\\(\\leftarrow\\)', '↔': '\\(\\leftrightarrow\\)', '≠': '\\(\\neq\\)', '≤': '\\(\\le\\)', '≥': '\\(\\ge\\)', '≈': '\\(\\approx\\)', '·': '\\(\\cdot\\)', '∘': '\\(\\circ\\)', 'λ': '\\(\\lambda\\)', '…': '\\ldots{}', '“': '``', '”': "''", '‘': '`', '’': "'", '–': '--', '—': '---', '\u00a0': '~',
  'ⁿ': '\\(^{n}\\)', '²': '\\(^{2}\\)', '³': '\\(^{3}\\)', 'ᵀ': '\\(^{T}\\)', '°': '\\(^{\\circ}\\)', '∈': '\\(\\in\\)', 'ℝ': '\\(\\mathbb{R}\\)' };
const texText = s => s.replace(/[\\%&#_$^~{}]/g, c => ({ '\\': '\\textbackslash{}', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}' }[c] || '\\' + c))
  .replace(/[×−→←↔≠≤≥≈·∘λ…“”‘’–—\u00a0ⁿ²³ᵀ°∈ℝ]/g, c => UNICODE_TEX[c]);
export const linesToLaTeX = lines => joinLines(lines, line => {
  const s = line.map(p => (p.text != null ? texText(p.text) : p.display ? `\\[ ${p.tex.trim()} \\]` : `\\(${p.tex.trim()}\\)`)).join('');
  return line.heading ? `\\textbf{${s}}` : s;
});

// ---------------------------------------------------------------- Typst
// markup: escape what Typst would read as markup, and what would start a heading or a list
const typstText = s => s
  .replace(/[\\#$*_@<>`~\[\]]/g, c => '\\' + c)
  .replace(/\/(?=[/*])/g, '\\/')
  .replace(/^(\s*)([=+\-\/]|\d+\.)/, (_, sp, m) => `${sp}\\${m}`);
export const linesToTypst = lines => joinLines(lines, line => {
  const s = line.map(p => {
    if (p.text != null) return typstText(p.text);
    const m = mathToTypst(p.tex).trim();
    return p.display ? `$ ${m} $` : `$${m.replace(/\s*\n\s*/g, ' ')}$`;
  }).join('');
  return line.heading ? `*${s}*` : s;
});

// ---------------------------------------------------------------- the bar
// root: where answers are shown; host: a positioned box around it, for the bar
export function initPartCopy(root, host) {
  const bar = document.createElement('div');
  bar.className = 'la-selbar';
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Copy the selected part');
  bar.innerHTML = '<span class="la-selbar-label">Copy selection</span>'
    + '<button type="button" class="tl-btn" data-as="typst"><span><i class="fas fa-copy"></i> Typst</span></button>'
    + '<button type="button" class="tl-btn" data-as="latex"><span><i class="fas fa-copy"></i> LaTeX</span></button>';
  host.appendChild(bar);

  let lines = null, hideTimer = 0, frame = 0;
  const picked = new Set();
  const mark = range => {
    picked.forEach(c => c.classList.remove('la-picked'));
    picked.clear();
    if (range) root.querySelectorAll('mjx-container').forEach(c => { if (range.intersectsNode(c)) { c.classList.add('la-picked'); picked.add(c); } });
  };
  const hide = () => { clearTimeout(hideTimer); bar.hidden = true; lines = null; mark(null); };

  function update() {
    const sel = document.getSelection();
    const range = sel && sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0) : null;
    const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    const found = range && !typing && range.intersectsNode(root) ? selectedLines(range, root) : [];
    if (!found.length) {
      // a tap on the bar can clear the selection just before its click: wait a moment before hiding
      if (!bar.hidden) { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 300); }
      return;
    }
    clearTimeout(hideTimer);
    lines = found;
    mark(range);
    bar.hidden = false;
    // under the selection (its outer box: a formula's own boxes include MathJax's hidden copy at its top)
    const r = range.getBoundingClientRect();
    const h = host.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left + r.width / 2 - bar.offsetWidth / 2 - h.left, host.clientWidth - bar.offsetWidth - 8));
    bar.style.left = `${left}px`;
    bar.style.top = `${Math.min(r.bottom, h.bottom) - h.top + 6}px`;
  }
  document.addEventListener('selectionchange', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); });
  window.addEventListener('resize', () => { if (!bar.hidden) update(); });

  // clicking a formula selects all of it (unless a selection is being made across it)
  root.addEventListener('click', e => {
    const c = e.target.closest && e.target.closest('mjx-container');
    if (!c || !root.contains(c) || e.button !== 0 || e.shiftKey) return;
    const sel = document.getSelection();
    if (!sel.isCollapsed && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (!c.contains(r.startContainer) || !c.contains(r.endContainer)) return;
    }
    const range = document.createRange();
    range.selectNode(c);
    sel.removeAllRanges();
    sel.addRange(range);
  });

  // keep the selection when the bar is pressed
  bar.addEventListener('mousedown', e => e.preventDefault());
  bar.addEventListener('click', e => {
    const b = e.target.closest('button[data-as]');
    if (!b || !lines) return;
    clearTimeout(hideTimer);
    const text = b.dataset.as === 'typst' ? linesToTypst(lines) : linesToLaTeX(lines);
    const done = () => {
      const old = b.innerHTML;
      b.innerHTML = '<span><i class="fas fa-check"></i> Copied</span>';
      setTimeout(() => { b.innerHTML = old; }, 1200);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text + '\n').then(done, () => {});
  });
  return hide;     // call before the answer is replaced
}
