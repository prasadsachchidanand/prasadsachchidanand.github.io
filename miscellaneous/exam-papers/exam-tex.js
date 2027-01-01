/*
 * Reads a past paper written in LaTeX (papers/*.tex) into the paper and its questions. The format is
 * described in papers/exam-papers.sty. Used by build.mjs, which writes the pages and questions.json.
 * Based on the reader of the linear algebra practice page (../linear-algebra-practice/).
 *
 * parsePaper(source, { id, figBase }) → { paper, sections, questions, problems }
 *   paper:     { id, exam, examName, year, session, mock, code, unofficial, title, about, minutes, marks, count }
 *              (marks: the most one can get, when a section lets one answer only some of its questions)
 *   sections:  [{ title, first, attempt }]  first: number of the section's first question; attempt: how many
 *              of its questions may be answered (\section[attempt=25]{Part B}), or 0 for all
 *   questions: [{ id, paper, no, section, topic, type, marks, q, options, answer, solution }]
 *              (a question the official key gives marks to all has mta: true and answer: null;
 *              an MCQ whose key accepts either of two options has the list of them as its answer)
 *              q, options and solution as HTML with the maths in \( \) and \[ \] for MathJax
 *   problems:  [{ where, message, fatal }]  fatal: the question was left out
 */

// Topics, in the order of the GATE Mathematics syllabus. Every question names one of these ids;
// short is the name in the list of questions beside a paper.
// To add a topic (say for NBHM), add it here and in papers/exam-papers.sty.
export const TOPICS = [
  { id: 'calc', name: 'Calculus', short: 'Calculus' },
  { id: 'la', name: 'Linear Algebra', short: 'Linear Algebra' },
  { id: 'ra', name: 'Real Analysis', short: 'Real Analysis' },
  { id: 'ca', name: 'Complex Analysis', short: 'Complex Analysis' },
  { id: 'ode', name: 'Ordinary Differential Equations', short: 'ODE' },
  { id: 'alg', name: 'Algebra', short: 'Algebra' },
  { id: 'fa', name: 'Functional Analysis', short: 'Functional Analysis' },
  { id: 'num', name: 'Numerical Analysis', short: 'Numerical Analysis' },
  { id: 'pde', name: 'Partial Differential Equations', short: 'PDE' },
  { id: 'ie', name: 'Integral Equations', short: 'Integral Equations' },              // CSIR NET
  { id: 'cov', name: 'Calculus of Variations', short: 'Calculus of Variations' },     // CSIR NET
  { id: 'mech', name: 'Classical Mechanics', short: 'Mechanics' },                    // CSIR NET
  { id: 'top', name: 'Topology', short: 'Topology' },
  { id: 'lp', name: 'Linear Programming', short: 'Linear Programming' },
  { id: 'prob', name: 'Probability and Statistics', short: 'Probability' },   // GATE until 2018; JAM; CSIR NET
  { id: 'ga', name: 'General Aptitude', short: 'General Aptitude' },
];

// exam= in \paper[...]: the key and the name shown on the pages (in the order of the list of papers)
export const EXAMS = { GATE: 'GATE', JAM: 'IIT JAM', NET: 'CSIR NET', NBHM: 'NBHM', TIFR: 'TIFR' };

// how each exam numbers its options, and what part of its marks a wrong MCQ answer costs
// (MSQ and NAT never cost marks)
const RULES = { GATE: { letters: 'ABCD', penalty: 1 / 3 }, JAM: { letters: 'ABCD', penalty: 1 / 3 }, NET: { letters: '1234', penalty: 1 / 4 } };
export const examRules = exam => RULES[exam] || { letters: 'ABCD', penalty: 0 };

// session= in \paper[...], for an exam held twice a year (CSIR NET), in the order of the year
export const SESSIONS = ['June', 'December'];

const MATH_ENVS = ['equation', 'align', 'gather', 'multline', 'alignat', 'flalign', 'eqnarray', 'displaymath', 'math']
  .flatMap(e => [e, e + '*']);

export const escHTML = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// remove % comments (an unescaped % up to the end of the line, and the line break, as in TeX)
function stripComments(s) {
  return s.split('\n').map(line => {
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '\\') { i++; continue; }
      if (line[i] === '%') return { text: line.slice(0, i), cut: true };
    }
    return { text: line, cut: false };
  }).reduce((out, l, i, all) => out + l.text + (i < all.length - 1 && !l.cut ? '\n' : ''), '');
}

// s[i] is '{': return [contents, index after the closing brace], or null if it is never closed
function readGroup(s, i) {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return null;
}

// s[i] is '[': return [contents, index after ']'] (braces may hide a ']'), or null
function readOptional(s, i) {
  let depth = 0;
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}') depth--;
    else if (s[j] === ']' && depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return null;
}

const skipSpace = (s, i) => { while (i < s.length && /\s/.test(s[i])) i++; return i; };

function balanced(s) {
  let depth = 0;
  for (let j = 0; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth < 0) return false;
  }
  return depth === 0;
}

// Split s into text and maths: [{ math: bool, src }]. Throws if a maths delimiter is never closed.
function splitMath(s) {
  const parts = [];
  let text = '', i = 0;
  const push = src => { if (text) parts.push({ math: false, src: text }); text = ''; parts.push({ math: true, src }); };
  const closeAt = (open, close, from) => {
    for (let j = from; j < s.length; j++) {
      if (s.startsWith(close, j)) return j;
      if (s[j] === '\\') j++;
    }
    throw new Error(`${open} is never closed by ${close}`);
  };
  while (i < s.length) {
    if (s.startsWith('$$', i)) {
      const j = closeAt('$$', '$$', i + 2);
      push(`\\[${s.slice(i + 2, j)}\\]`); i = j + 2;
    } else if (s[i] === '$') {
      const j = closeAt('$', '$', i + 1);
      push(`\\(${s.slice(i + 1, j)}\\)`); i = j + 1;
    } else if (s.startsWith('\\(', i) || s.startsWith('\\[', i)) {
      const close = s[i + 1] === '(' ? '\\)' : '\\]';
      const j = closeAt(s.slice(i, i + 2), close, i + 2);
      push(s.slice(i, j + 2)); i = j + 2;
    } else if (s.startsWith('\\begin{', i)) {
      const g = readGroup(s, i + 6);
      if (g && MATH_ENVS.includes(g[0])) {
        const end = `\\end{${g[0]}}`, j = s.indexOf(end, g[1]);
        if (j < 0) throw new Error(`\\begin{${g[0]}} is never closed`);
        push(s.slice(i, j + end.length)); i = j + end.length;
      } else { text += s.slice(i, i + 7); i += 7; }
    } else if (s[i] === '\\') {
      text += s.slice(i, i + 2); i += 2;
    } else { text += s[i]; i++; }
  }
  if (text) parts.push({ math: false, src: text });
  return parts;
}

const WRAP = {
  emph: ['<em>', '</em>'], textit: ['<em>', '</em>'], textsl: ['<em>', '</em>'], textbf: ['<strong>', '</strong>'],
  texttt: ['<code>', '</code>'], underline: ['<u>', '</u>'], textsuperscript: ['<sup>', '</sup>'], textsubscript: ['<sub>', '</sub>'],
  text: ['', ''], textrm: ['', ''], textup: ['', ''], textnormal: ['', ''], mbox: ['', ''],
};
const ACCENT = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030C', u: '\u0306', H: '\u030B' };
const DROP = ['noindent', 'medskip', 'smallskip', 'bigskip', 'hfill', 'centering', 'indent', 'clearpage', 'newpage', 'needspace'];
const DROP_ARG = ['vspace', 'vspace*', 'hspace', 'hspace*', 'label'];
const SYMBOL = { ldots: '…', dots: '…', textellipsis: '…', quad: '&emsp;', qquad: '&emsp;&emsp;', textendash: '–', textemdash: '—', S: '§', newline: '<br>', par: '\n\n' };

// a LaTeX length → CSS: 4cm → 151px, 0.5\linewidth → 50%
function cssLength(len) {
  const t = len.replace(/^width\s*=\s*/, '').trim();
  let m = t.match(/^([\d.]+)\s*(cm|mm|in|pt)$/);
  if (m) return `${Math.round(Number(m[1]) * { cm: 37.8, mm: 3.78, in: 96, pt: 1.333 }[m[2]])}px`;
  m = t.match(/^([\d.]*)\s*\\(?:line|text|column)width$/);
  if (m) return `${Math.round(100 * (m[1] ? Number(m[1]) : 1))}%`;
  return null;
}

// LaTeX text (maths swapped for placeholders) → HTML. env: { warn, figBase }
function convertText(s, env) {
  const { warn } = env;
  let out = '', i = 0, quote = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const m = s.slice(i + 1).match(/^([a-zA-Z]+\*?|.)/);
      const name = m ? m[1] : '';
      let j = i + 1 + name.length;
      if (name === '\\') { out += '<br>'; i = j; if (s[i] === '[') { const o = readOptional(s, i); if (o) i = o[1]; } continue; }
      if ('%&$#_{}'.includes(name)) { out += escHTML(name); i = j; continue; }
      if (name === ',') { out += '&thinsp;'; i = j; continue; }
      if (name in ACCENT) {
        // M\"obius, Rouch\'e, \c{c}, \v{s}: the letter with a combining accent
        let k = j, letter = '';
        if (/^[a-zA-Z]$/.test(name)) k = skipSpace(s, k);
        if (s[k] === '{') { const g = readGroup(s, k); if (g && /^\s*\\?[a-zA-Z]\s*$/.test(g[0])) { letter = g[0].trim(); k = g[1]; } }
        else if (/[a-zA-Z]/.test(s[k] || '')) { letter = s[k]; k++; }
        if (letter) { out += escHTML(((letter === '\\i' ? 'i' : letter === '\\j' ? 'j' : letter) + ACCENT[name]).normalize('NFC')); i = k; continue; }
      }
      if (name === ' ' || name === '\n' || name === '@' || name === '/') { out += name === ' ' || name === '\n' ? ' ' : ''; i = j; continue; }
      const bare = name.replace(/\*$/, '');
      const arg = (from = j) => { const k = skipSpace(s, from); return s[k] === '{' ? readGroup(s, k) : null; };
      if (bare in WRAP) {
        const g = arg();
        if (g) { out += WRAP[bare][0] + convertText(g[0], env) + WRAP[bare][1]; i = g[1]; continue; }
      } else if (name === 'href') {
        const g = arg(), h = g && arg(g[1]);
        if (g && h) { out += `<a class="tl-link" href="${escHTML(g[0].trim())}">${convertText(h[0], env)}</a>`; i = h[1]; continue; }
      } else if (name === 'url') {
        const g = arg();
        if (g) { out += `<a class="tl-link" href="${escHTML(g[0].trim())}">${escHTML(g[0].trim())}</a>`; i = g[1]; continue; }
      } else if (name === 'fig' || name === 'figinline') {
        // \fig[width]{file}{description}: a figure from papers/figures/ on a line of its own;
        // \figinline: the same in the line (for figures as options)
        let k = skipSpace(s, j), width = null;
        if (s[k] === '[') { const o = readOptional(s, k); if (o) { width = cssLength(o[0]); if (!width) warn(`\\${name}[${o[0]}]: give the width as, say, 5cm or 0.6\\linewidth`); k = o[1]; } }
        const f = arg(k), d = f && arg(f[1]);
        if (f && d) {
          const style = width ? ` style="width: ${width}"` : '';
          const img = `<img src="${escHTML(env.figBase + f[0].trim())}" alt="${escHTML(d[0].replace(/\s+/g, ' ').trim())}" loading="lazy"${style}>`;
          out += name === 'fig' ? `<span class="ep-figure">${img}</span>` : img.replace('<img ', '<img class="ep-fig-inline" ');
          i = d[1]; continue;
        }
        warn(`write \\${name}[width]{file}{description of the figure}`);
      } else if (name === 'coin') {
        const g = arg();
        if (g) { out += `<span class="ep-coin">${convertText(g[0], env)}</span>`; i = g[1]; continue; }
      } else if (name === 'blank') {
        out += '<span class="ep-blank" role="img" aria-label="blank"></span>'; i = j;
        if (s[i] === '{' && s[i + 1] === '}') i += 2;
        continue;
      } else if (DROP_ARG.includes(name)) {
        const g = arg();
        if (g) { i = g[1]; continue; }
      } else if (DROP.includes(name)) {
        i = skipSpace(s, j); continue;
      } else if (name in SYMBOL) {
        out += SYMBOL[name]; i = j;
        if (/^[a-zA-Z]/.test(name) && s[i] === '{' && s[i + 1] === '}') i += 2;
        else if (/^[a-zA-Z]/.test(name)) i = skipSpace(s, i);
        continue;
      } else if (name === 'begin' || name === 'end') {
        const g = arg(), e = g && g[0];
        if (e === 'itemize' || e === 'enumerate') {
          i = g[1];
          if (name === 'end') { out += `</li></${e === 'itemize' ? 'ul' : 'ol'}>`; continue; }
          let type = '';
          const k = skipSpace(s, i);
          if (e === 'enumerate' && s[k] === '[') {
            const o = readOptional(s, k);
            if (o) { i = o[1]; const t = (o[0].match(/\\(alph|Alph|roman|Roman)|[aAiI](?![a-zA-Z])/) || [])[0] || ''; type = { '\\alph': 'a', '\\Alph': 'A', '\\roman': 'i', '\\Roman': 'I' }[t] || (/^[aAiI]$/.test(t) ? t : ''); }
          }
          out += e === 'itemize' ? '<ul>' : `<ol${type ? ` type="${type}"` : ''}>`;
          continue;
        }
        if (e === 'tabular' && name === 'begin') {
          const spec = arg(g[1]), end = spec ? s.indexOf('\\end{tabular}', spec[1]) : -1;
          if (end >= 0) { out += tabular(spec[0], s.slice(spec[1], end), env); i = end + '\\end{tabular}'.length; continue; }
          warn('write \\begin{tabular}{columns} … \\end{tabular}');
        }
        if (e === 'center' || e === 'quote') { i = g[1]; out += name === 'begin' ? `<div class="ep-${e}">` : '</div>'; continue; }
        if (e) { warn(`the environment ${e} is not converted for the web page`); out += escHTML(s.slice(i, g[1])); i = g[1]; continue; }
      } else if (name === 'item') {
        out += '</li><li>'; i = j;
        const k = skipSpace(s, i);
        if (s[k] === '[') { const o = readOptional(s, k); if (o) { out += `<b>${convertText(o[0], env)}</b> `; i = o[1]; } }
        continue;
      }
      warn(`\\${name} is not converted for the web page, so it shows as typed`);
      out += escHTML(s.slice(i, j)); i = j;
      for (let g; s[i] === '{' && (g = readGroup(s, i)); i = g[1]) out += `{${convertText(g[0], env)}}`;
      continue;
    }
    if (c === '{' || c === '}') { i++; continue; }
    if (c === '~') { out += '&nbsp;'; i++; continue; }
    if (s.startsWith('---', i)) { out += '—'; i += 3; continue; }
    if (s.startsWith('--', i)) { out += '–'; i += 2; continue; }
    if (s.startsWith('``', i)) { out += '“'; i += 2; continue; }
    if (s.startsWith("''", i)) { out += '”'; i += 2; continue; }
    // `single quotes': ‘ and the ’ that closes it (a ' followed by a letter stays an apostrophe)
    if (c === '`') { out += '‘'; quote++; i++; continue; }
    if (c === "'" && quote && !/[a-zA-Z]/.test(s[i + 1] || '')) { out += '’'; quote--; i++; continue; }
    out += escHTML(c); i++;
  }
  return out.replace(/(<(?:ul|ol)[^>]*>)\s*<\/li>/g, '$1');
}

// \begin{tabular}{c|cccc|c} … \end{tabular} → an HTML table. Columns l, c, r; | draws a line between
// columns and \hline one between rows. Cells never wrap: on a narrow screen the table scrolls sideways
// (a MathJax array would break its cells into pieces instead).
function tabular(spec, body, env) {
  const cols = [], bars = new Set();
  for (const ch of spec.replace(/\s+/g, '')) {
    if (ch === '|') bars.add(cols.length);
    else if ('lcr'.includes(ch)) cols.push(ch);
    else { env.warn(`tabular: only the column types l, c, r and | are converted, not ${ch}`); break; }
  }
  const rows = [[]];
  let cell = '', depth = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '\\' && body[i + 1] === '\\' && !depth) {
      rows.at(-1).push(cell); cell = ''; rows.push([]); i++;
      const k = skipSpace(body, i + 1);
      if (body[k] === '[') { const o = readOptional(body, k); if (o) i = o[1] - 1; }
      continue;
    }
    if (c === '\\') { cell += c + (body[i + 1] || ''); i++; continue; }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    if (c === '&' && !depth) { rows.at(-1).push(cell); cell = ''; continue; }
    cell += c;
  }
  rows.at(-1).push(cell);
  const HLINE = /^\s*\\hline(?![a-zA-Z])\s*/, kept = [];
  let line = false;
  for (const r of rows) {
    while (HLINE.test(r[0])) { r[0] = r[0].replace(HLINE, ''); line = true; }
    if (r.length === 1 && !r[0].trim()) { if (line && kept.length) kept.at(-1).below = true; line = false; continue; }
    if (r.length > cols.length) env.warn(`tabular: a row has ${r.length} cells but the table has ${cols.length} columns`);
    kept.push({ cells: r, above: line }); line = false;
  }
  const html = kept.map(r => '<tr>' + cols.map((a, k) => {
    const cls = [a === 'l' ? 'ep-al' : a === 'r' ? 'ep-ar' : '', bars.has(k) ? 'ep-bl' : '',
      k === cols.length - 1 && bars.has(cols.length) ? 'ep-br' : '', r.above ? 'ep-bt' : '', r.below ? 'ep-bb' : ''].filter(Boolean).join(' ');
    return `<td${cls ? ` class="${cls}"` : ''}>${convertText((r.cells[k] || '').replace(/\s+/g, ' ').trim(), env)}</td>`;
  }).join('') + '</tr>').join('');
  return `<div class="ep-table"><table>${html}</table></div>`;
}

// LaTeX (text with maths) → HTML. Paragraphs (blank lines) after the first go in <div class="ep-par">.
export function texToHtml(src, env = {}) {
  const e = { warn: env.warn || (() => {}), figBase: env.figBase || '' };
  const parts = splitMath(src.trim());
  // MathJax does not know \blank (it would show in red), so inside maths it becomes an underlined space
  for (const p of parts) if (p.math) p.src = p.src.replace(/\\blank(?![a-zA-Z])\s*/g, '\\underline{\\qquad\\qquad} ');
  const maths = [];
  const joined = parts.map(p => (p.math ? `\u0001${maths.push(p.src) - 1}\u0002` : p.src)).join('');
  if (!balanced(joined)) throw new Error('the braces { } do not balance');
  const html = convertText(joined, e);
  const paras = html.split(/\n[ \t]*\n\s*/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const body = paras.map((p, k) => (k ? `<div class="ep-par">${p}</div>` : p)).join('');
  return body.replace(/\u0001(\d+)\u0002/g, (_, k) => escHTML(maths[Number(k)]));
}

function findEnv(s, name) {
  const b = s.indexOf(`\\begin{${name}}`);
  if (b < 0) return null;
  const e = s.indexOf(`\\end{${name}}`, b);
  if (e < 0) throw new Error(`\\begin{${name}} is never closed`);
  return [s.slice(b + name.length + 8, e), b, e + name.length + 6];
}

function readKeys(opts, allowed, warn) {
  const keys = {};
  for (const kv of opts.split(',')) {
    const [k, ...v] = kv.split('=');
    if (k.trim()) keys[k.trim()] = v.join('=').trim();
  }
  for (const k of Object.keys(keys)) if (!allowed.includes(k)) warn(`unknown key "${k}" (use ${allowed.join(', ')})`);
  return keys;
}

const TOPIC_IDS = TOPICS.map(t => t.id);

function parseQuestion(body, opts, env) {
  const keys = readKeys(opts, ['no', 'topic', 'marks', 'type', 'mta'], env.warn);
  // mta: the official key gives everyone the marks ("marks to all"); the options are kept, none is \correct
  const mta = 'mta' in keys && keys.mta !== 'false';
  const no = Number(keys.no);
  if (!Number.isInteger(no) || no < 1) throw new Error('give the question number, as in \\begin{question}[no=7, topic=la, marks=1]');
  if (!keys.topic) throw new Error(`give the topic: topic= one of ${TOPIC_IDS.join(', ')}`);
  if (!TOPIC_IDS.includes(keys.topic)) throw new Error(`topic=${keys.topic} is not a topic; use one of ${TOPIC_IDS.join(', ')}`);

  let rest = body;
  const cut = name => {
    const f = findEnv(rest, name);
    if (!f) return null;
    rest = rest.slice(0, f[1]) + rest.slice(f[2]);
    return f[0];
  };
  const solSrc = cut('solution');
  const optSrc = cut('options');

  let answerSrc = null;
  const a = rest.search(/\\answer(?![a-zA-Z])/);
  if (a >= 0) {
    const k = skipSpace(rest, a + 7), g = rest[k] === '{' ? readGroup(rest, k) : null;
    if (!g) throw new Error('\\answer needs its value in braces, as in \\answer{2} or \\answer{1.00 to 1.10}');
    answerSrc = g[0].replace(/\$/g, '').trim();
    rest = rest.slice(0, a) + rest.slice(g[1]);
  }

  let options = null;
  const correct = [];
  if (optSrc != null) {
    const pieces = optSrc.split(/\\(option|correct)(?![a-zA-Z])/);
    if (pieces[0].trim()) throw new Error('there is text in the options before the first \\option or \\correct');
    options = [];
    for (let k = 1; k < pieces.length; k += 2) {
      if (pieces[k] === 'correct') correct.push(options.length);
      options.push(texToHtml(pieces[k + 1], env));
    }
  }

  const type = keys.type ? keys.type.toLowerCase() : answerSrc != null ? 'nat' : correct.length > 1 ? 'msq' : 'mcq';
  if (!['mcq', 'msq', 'nat'].includes(type)) throw new Error(`type=${keys.type}: the type is mcq, msq or nat`);

  let answer;
  if (type === 'nat') {
    if (options) throw new Error('a numerical (nat) question has no options; give \\answer{...} instead');
    if (mta && answerSrc != null) throw new Error('a numerical question with mta (marks to all) has no \\answer');
    if (!mta && answerSrc == null) throw new Error('a numerical (nat) question needs \\answer{...} (if the official key gives marks to all, add mta to the keys)');
    const num = t => { const x = Number(t.replace(/[−–]/g, '-').replace(/\s+/g, '')); return t.trim() && Number.isFinite(x) ? x : NaN; };
    // one value or range, or several joined by "or" when the official key accepts any of them:
    // \answer{14.0 to 16.0 or 17.0 to 18.5} gives the first range, with the others in answer.or
    const one = src => {
      const least = src.match(/^\s*at\s+least\s+(.+)$/i);   // \answer{at least 0}: any number >= 0 (no max)
      if (least) {
        const min = num(least[1]);
        if (Number.isNaN(min)) throw new Error(`\\answer{${answerSrc}} is not like \\answer{at least 0}`);
        return { min, range: [least[1].trim()] };
      }
      const range = src.split(/\s+to\s+/);
      if (range.length === 2) {
        const [min, max] = range.map(num);
        if (Number.isNaN(min) || Number.isNaN(max) || min > max) throw new Error(`\\answer{${answerSrc}} is not a range like \\answer{1.00 to 1.10}`);
        return min === max ? { value: min } : { min, max, range: range.map(t => t.trim()) };   // range: as written, e.g. 1.00
      }
      const v = num(src);
      if (Number.isNaN(v)) throw new Error(`\\answer{${answerSrc}} is not a number (write decimals, such as 0.75, not fractions)`);
      return { value: v };
    };
    if (mta) answer = null;
    else {
      const alts = answerSrc.split(/\s+or\s+/i).map(one);
      answer = alts.length > 1 ? { ...alts[0], or: alts.slice(1) } : alts[0];
    }
  } else {
    if (answerSrc != null) throw new Error(`\\answer is only for numerical questions; in an ${type} question mark the right options with \\correct`);
    if (!options) throw new Error('the options are missing: add \\begin{options} ... \\end{options}, or \\answer{...} for a numerical question');
    if (options.length < 2 || options.length > 4) throw new Error(`there are ${options.length} options; give 2 to 4`);
    if (mta) {
      if (correct.length) throw new Error('a question with mta (marks to all) has no \\correct option: write \\option for each');
      answer = null;
    } else {
      if (!correct.length) throw new Error('no option is marked \\correct (if the official key gives marks to all, add mta to the keys)');
      // an MCQ has one \correct option; with type=mcq written out, several \correct mean the official key
      // accepts any one of them ("A or D"), and the answer is then the list of those options
      if (type === 'mcq' && correct.length > 1 && keys.type?.toLowerCase() !== 'mcq') throw new Error('an MCQ has exactly one \\correct option (for more, write type=msq; if the official key accepts either of two options, write type=mcq)');
      answer = type === 'mcq' && correct.length === 1 ? correct[0] : correct;
    }
  }

  const marks = keys.marks ? Number(keys.marks) : 1;
  if (!(marks > 0) || !Number.isInteger(marks * 4)) throw new Error(`marks=${keys.marks}: marks is a number such as 1, 2 or 4.75 (in quarters)`);
  const q = texToHtml(rest, env);
  if (!q) throw new Error('the question has no text');
  if (solSrc == null || !solSrc.trim()) env.warn('there is no solution');

  return { no, topic: keys.topic, type, marks, q, ...(options ? { options } : {}), answer, ...(mta ? { mta: true } : {}), solution: solSrc == null ? '' : texToHtml(solSrc, env) };
}

function commented(s, idx) {
  for (let j = s.lastIndexOf('\n', idx - 1) + 1; j < idx; j++) {
    if (s[j] === '\\') j++;
    else if (s[j] === '%') return true;
  }
  return false;
}

function findLive(s, needle, from) {
  for (let i = s.indexOf(needle, from); i >= 0; i = s.indexOf(needle, i + 1)) if (!commented(s, i)) return i;
  return -1;
}

// read the next {...} after index i (skipping spaces): [contents, end] or null
function nextGroup(s, i) {
  const k = skipSpace(s, i);
  return s[k] === '{' ? readGroup(s, k) : null;
}

export function parsePaper(source, { id, figBase = '' }) {
  const s = source.replace(/\r\n?/g, '\n');
  const lineOf = idx => s.slice(0, idx).split('\n').length;
  let from = findLive(s, '\\begin{document}', 0), to = s.length;
  if (from < 0) from = 0;
  else { const e = findLive(s, '\\end{document}', from); if (e >= 0) to = e; }

  const problems = [], sections = [], questions = [], numbers = new Set();
  const paper = { id, exam: '', examName: '', year: 0, session: '', mock: 0, code: '', unofficial: false, title: '', about: '', minutes: 0 };
  let section = '', m;
  const re = /\\paper(?![a-zA-Z])|\\about(?![a-zA-Z])|\\section\*?(?![a-zA-Z])|\\begin\{question\}/g;
  re.lastIndex = from;
  while ((m = re.exec(s)) && m.index < to) {
    if (commented(s, m.index)) continue;
    let where = `Line ${lineOf(m.index)}`;
    const report = (message, fatal) => problems.push({ where, message, fatal });
    const env = { warn: msg => report(msg, false), figBase };

    if (m[0] === '\\begin{question}') {
      const end = findLive(s, '\\end{question}', m.index);
      if (end < 0 || end > to) { report('\\begin{question} is never closed by \\end{question}', true); break; }
      re.lastIndex = end + 14;
      let i = m.index + 16, opts = '';
      const k = skipSpace(s, i);
      if (s[k] === '[') { const o = readOptional(s, k); if (o) { opts = stripComments(o[0]); i = o[1]; } }
      const noMatch = opts.match(/(?:^|,)\s*no\s*=\s*([^,]+)/);
      if (noMatch) where += ` (Q.${noMatch[1].trim()})`;
      try {
        const q = parseQuestion(stripComments(s.slice(i, end)), opts, env);
        if (numbers.has(q.no)) throw new Error(`question number ${q.no} is used twice`);
        numbers.add(q.no);
        questions.push({ id: `${id}-q${q.no}`, paper: id, no: q.no, section, ...q, line: lineOf(m.index) });
      } catch (err) { report(err.message, true); }
    } else if (m[0].startsWith('\\section')) {
      // \section[attempt=25]{Part B}: only 25 of the questions of the section may be answered
      let i = m.index + m[0].length, attempt = 0;
      const k = skipSpace(s, i);
      if (s[k] === '[') {
        const o = readOptional(s, k);
        if (o) {
          const keys = readKeys(stripComments(o[0]), ['attempt'], env.warn);
          attempt = Number(keys.attempt) || 0;
          if (keys.attempt && !(Number.isInteger(attempt) && attempt > 0)) report(`attempt=${keys.attempt}: give a whole number, as in \\section[attempt=25]{Part B}`, false);
          i = o[1];
        }
      }
      const g = nextGroup(s, i);
      if (!g) { report('write \\section{title}', false); continue; }
      re.lastIndex = g[1];
      try { section = texToHtml(stripComments(g[0]), env); } catch (err) { report(err.message, false); section = escHTML(g[0]); }
      sections.push({ title: section, first: null, attempt });
    } else if (m[0] === '\\paper') {
      let i = m.index + 6, opts = '';
      const k = skipSpace(s, i);
      if (s[k] === '[') { const o = readOptional(s, k); if (o) { opts = stripComments(o[0]); i = o[1]; } }
      const g = nextGroup(s, i);
      if (!g) { report('write \\paper[exam=GATE, year=2026, code=MA, minutes=180]{title}', true); continue; }
      re.lastIndex = g[1];
      const keys = readKeys(opts, ['exam', 'year', 'session', 'mock', 'code', 'minutes', 'unofficial'], env.warn);
      paper.exam = keys.exam || '';
      paper.examName = EXAMS[paper.exam] || paper.exam;
      if (!(paper.exam in EXAMS)) report(`exam=${paper.exam}: use one of ${Object.keys(EXAMS).join(', ')} (or add it to EXAMS in exam-tex.js)`, false);
      // a past paper has its year; a practice paper written for the site has mock=1, 2, ... instead
      paper.mock = Number(keys.mock) || 0;
      paper.year = Number(keys.year) || 0;
      if (!paper.mock && !Number.isInteger(Number(keys.year))) report('give the year, as in year=2026 (or mock=1 for a practice paper)', false);
      paper.code = keys.code || '';
      // session=June or December, for an exam held twice a year; unofficial: no official key is public, so
      // the answers are the site's own
      paper.session = keys.session || '';
      if (paper.session && !SESSIONS.includes(paper.session)) report(`session=${paper.session}: use one of ${SESSIONS.join(', ')}`, false);
      paper.unofficial = 'unofficial' in keys && keys.unofficial !== 'false';
      paper.minutes = Number(keys.minutes) || 0;
      try { paper.title = texToHtml(stripComments(g[0]), env); } catch (err) { report(err.message, false); paper.title = escHTML(g[0]); }
    } else {
      const g = nextGroup(s, m.index + 6);
      if (!g) { report('write \\about{...}', false); continue; }
      re.lastIndex = g[1];
      try { paper.about = texToHtml(stripComments(g[0]), env); } catch (err) { report(err.message, false); }
    }
  }

  if (!paper.title) problems.push({ where: 'The paper', message: 'there is no \\paper[exam=..., year=..., code=..., minutes=...]{title}', fatal: false });
  questions.sort((a, b) => a.no - b.no);
  for (const sec of sections) {
    const q = questions.find(x => x.section === sec.title);
    sec.first = q ? q.no : null;
  }
  const nos = questions.map(q => q.no);
  for (let k = 1; k < nos.length; k++) {
    if (nos[k] !== nos[k - 1] + 1) problems.push({ where: `After Q.${nos[k - 1]}`, message: `the next question is Q.${nos[k]}; check the numbering`, fatal: false });
  }
  const kept = sections.filter(x => x.first != null);
  paper.marks = sectionMarks(questions, kept);
  paper.count = questions.length;
  return { paper, sections: kept, questions, problems };
}

// the most marks the questions can give: in a section with attempt=N, the N questions of most marks
export function sectionMarks(questions, sections) {
  const of = sec => questions.filter(q => q.section === sec.title);
  const limited = sections.filter(x => x.attempt);
  const free = questions.filter(q => !limited.some(sec => q.section === sec.title));
  return free.reduce((t, q) => t + q.marks, 0)
    + limited.reduce((t, sec) => t + of(sec).map(q => q.marks).sort((a, b) => b - a).slice(0, sec.attempt).reduce((a, b) => a + b, 0), 0);
}

// the answer as text: (B); (A) or (D); (A), (C) and (D); 5; any number from 1.00 to 1.10 (or from 2.00 to 2.10)
export function answerText(q, letters = ['A', 'B', 'C', 'D']) {
  if (q.mta) return 'marks to all';
  if (q.type === 'mcq') return [].concat(q.answer).map(k => `(${letters[k]})`).join(' or ');
  if (q.type === 'msq') {
    const l = q.answer.map(k => `(${letters[k]})`);
    return l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
  }
  const fmt = x => String(x).replace('-', '−');
  const one = (a, i) => { const [lo, hi] = a.range || [a.min, a.max]; return 'value' in a ? fmt(a.value) : `${i ? '' : 'any number '}${'max' in a ? `from ${fmt(lo)} to ${fmt(hi)}` : `≥ ${fmt(lo)}`}`; };
  return [q.answer, ...(q.answer.or || [])].map(one).join(' or ');
}
