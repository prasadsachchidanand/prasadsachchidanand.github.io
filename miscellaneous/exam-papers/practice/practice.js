/*
 * Past papers: practice, quizzes and mock tests from the questions of past papers (MCQ, MSQ, NAT), each with
 * its official answer and a worked solution. Practice mode checks each answer at once; a quiz (and a mock
 * test, which is a whole paper in its time) is marked at the end as in the exam: a wrong MCQ costs a third of
 * its marks (a quarter in CSIR NET); MSQ and NAT have no negative marks, and an MSQ needs exactly the correct
 * options. A CSIR NET mock test lets one answer only 15 questions of Part A, 25 of Part B and 20 of Part C (limits).
 * The options come in a new order each time, lettered (A), (B), … (numbered in CSIR NET) from the top; once an answer is checked
 * they slide back to the order of the paper, whose letters the solutions use, and the review after a test
 * shows them in that order. In a mock test the questions of each type and marks also change places among themselves (mixWithin).
 * The questions come from ../questions.json, which build.mjs writes from the LaTeX papers. Results stay in
 * this browser. Adapted from the linear algebra practice page (../../linear-algebra-practice/).
 *
 * A mock test is a whole paper, or a new paper of random questions in the pattern of GATE or JAM (PATTERN).
 * It starts with the instructions and runs as in the exam hall: the test fills the screen (full screen where
 * the browser allows it), and leaving it (another tab, window or app, or out of full screen) is counted: two
 * warnings, and the third time the answers are submitted.
 */
const $ = id => document.getElementById(id);
const TYPE_NAME = { mcq: 'MCQ', msq: 'MSQ', nat: 'NAT' };
const TYPE_HELP = {
  mcq: 'Choose one option.',
  msq: 'One or more options are correct. Choose all of them, and no others, to get the marks.',
  nat: 'Type a number. Fractions such as 3/4 and decimals such as 0.75 are accepted.',
};
let TOPICS = [], QUESTIONS = [], PAPERS = [], TOPIC = {}, PAPER = {};   // filled from questions.json by load()
const STORE = 'exam-papers-results';
const MOCKS = 'exam-papers-mocks';             // the questions of the random mock tests taken in this browser
const HISTORY = 'exam-papers-history';         // the result of each mock test taken in this browser (progress page)
const STARS = 'exam-papers-stars';             // { question id: when it was starred }, also set on the paper pages
const NAME = 'exam-papers-name';               // the candidate's name in a mock test, shown in its top bar
const ROLL = 'exam-papers-roll';               // six digits of a dummy roll number, made once in this browser
const MAX_LEAVES = 3;                          // leaving a mock test: two warnings, then the answers are submitted
const MIN_PER_MARK = 1.8;                      // GATE: 180 minutes for 100 marks

// ---------------------------------------------------------------- results kept in this browser
// { question id: 1 (right) or 0 (wrong) }, from the latest attempt at each question
let record = {};
try { record = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { record = {}; }
const saveRecord = () => { try { localStorage.setItem(STORE, JSON.stringify(record)); } catch { /* private window */ } };

// stars: questions to come back to (listed on the progress page, and practised with ?starred=1)
const readStars = () => { try { return JSON.parse(localStorage.getItem(STARS)) || {}; } catch { return {}; } };
function starHTML(id) {
  const on = id in readStars();
  return `<button type="button" class="ep-star" data-star="${id}" aria-pressed="${on}" aria-label="Star this question"
    title="${on ? 'Starred (see your progress page). Click to remove the star.' : 'Star this question to come back to it'}"><i class="${on ? 'fas' : 'far'} fa-star" aria-hidden="true"></i></button>`;
}
function toggleStar(b) {
  const st = readStars(), id = b.dataset.star;
  if (id in st) delete st[id]; else st[id] = Date.now();
  try { localStorage.setItem(STARS, JSON.stringify(st)); } catch { /* private window */ }
  b.outerHTML = starHTML(id);
}

// the result of a mock test, for the progress page (the latest 200)
function saveHistory(entry) {
  let h = [];
  try { h = JSON.parse(localStorage.getItem(HISTORY)) || []; } catch { h = []; }
  h.push(entry);
  try { localStorage.setItem(HISTORY, JSON.stringify(h.slice(-200))); } catch { /* private window */ }
}

// ---------------------------------------------------------------- helpers
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const clock = ms => {
  const t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
};
const hours = min => (min % 60 === 0 ? plural(min / 60, 'hour') : min % 60 === 30 && min > 60 ? `${(min - 30) / 60}½ hours` : `${min} minutes`);
// marks are counted in twelfths, so that 1/3 and 2/3 (GATE, JAM), 0.75 and 4.75 (CSIR NET) add up exactly
const U = 12;
const marksText = units => {
  const v = units / U, s = Number.isInteger(v) ? String(Math.abs(v)) : Math.abs(v).toFixed(2).replace(/0$/, '');
  return (v < 0 ? '−' : '') + s;
};
// how the options of a question are named, (A)–(D) or (1)–(4) in CSIR NET, and the part of its marks a wrong
// MCQ answer costs: a third in GATE and JAM, a quarter in CSIR NET
const lettersOf = q => [...((PAPER[q.paper] && PAPER[q.paper].letters) || 'ABCD')];
const penaltyOf = q => (PAPER[q.paper] && PAPER[q.paper].penalty != null ? PAPER[q.paper].penalty : 1 / 3);
const lossText = q => { const p = penaltyOf(q); return Math.abs(p - 1 / 3) < 1e-9 ? `${q.marks}/3` : String(Math.round(q.marks * p * 100) / 100); };
const examLabel = e => ({ JAM: 'IIT JAM', NET: 'CSIR NET' }[e] || e);
// the marking of a test, in words
function markingText(qs) {
  const exams = new Set(qs.map(q => PAPER[q.paper] && PAPER[q.paper].exam));
  if (exams.size === 1 && exams.has('NET')) return 'Marked as in CSIR NET: a wrong answer in Parts A and B costs a quarter of its marks; Part C has no negative marks.';
  if (!exams.has('NET')) return 'Marked as in GATE and JAM: a wrong MCQ answer costs a third of its marks; MSQ and NAT have no negative marks.';
  return 'Marked as in the exams: a wrong MCQ answer costs a third of its marks (a quarter in CSIR NET); MSQ and NAT have no negative marks.';
}

// "-2", "0.75", "3/4", "−1.5" → number; '' → null; anything else → NaN
function parseNum(s) {
  const t = String(s).trim().replace(/[−–]/g, '-').replace(/\s+/g, '');
  if (!t) return null;
  const m = t.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\/(\d+\.?\d*|\.\d+)$/);
  if (m) { const d = parseFloat(m[2]); return d ? parseFloat(m[1]) / d : NaN; }
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(t) ? parseFloat(t) : NaN;
}

function answered(it) {
  if (it.q.type === 'mcq') return it.resp != null;
  if (it.q.type === 'msq') return it.resp.length > 0;
  const x = parseNum(it.resp);
  return x != null && !Number.isNaN(x);
}

// 'right', 'wrong' or 'blank'
function grade(it) {
  const q = it.q;
  if (!answered(it)) return 'blank';
  if (q.type === 'mcq') return [].concat(q.answer).includes(it.resp) ? 'right' : 'wrong';   // a key may accept either of two
  if (q.type === 'msq') return it.resp.length === q.answer.length && it.resp.every((v, i) => v === q.answer[i]) ? 'right' : 'wrong';
  const x = parseNum(it.resp), a = q.answer;
  const good = [a, ...(a.or || [])].some(b => 'value' in b ? Math.abs(x - b.value) <= 1e-9 * Math.max(1, Math.abs(b.value)) : x >= b.min - 1e-12 && x <= (b.max ?? Infinity) + 1e-12);
  return good ? 'right' : 'wrong';
}

const unitsFor = (q, result, negative) =>
  result === 'right' ? Math.round(U * q.marks) : result === 'wrong' && negative && q.type === 'mcq' ? -Math.round(U * q.marks * penaltyOf(q)) : 0;

function answerHTML(q) {
  const LETTERS = lettersOf(q);
  if (q.type === 'mcq') return [].concat(q.answer).map(k => `(${LETTERS[k]})`).join(' or ');
  if (q.type === 'msq') {
    const l = q.answer.map(k => `(${LETTERS[k]})`);
    return l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
  }
  const fmt = x => String(x).replace('-', '−');
  const one = (a, i) => { const [lo, hi] = a.range || [a.min, a.max]; return 'value' in a ? fmt(a.value) : `${i ? '' : 'any number '}${'max' in a ? `from ${fmt(lo)} to ${fmt(hi)}` : `≥ ${fmt(lo)}`}`; };
  return [q.answer, ...(q.answer.or || [])].map(one).join(' or ');   // a key may accept any of several ranges
}

function responseText(it) {
  const q = it.q, LETTERS = lettersOf(q);
  if (!answered(it)) return 'not answered';
  if (q.type === 'mcq') return `(${LETTERS[it.resp]})`;
  if (q.type === 'msq') return it.resp.map(k => `(${LETTERS[k]})`).join(', ');
  return esc(String(it.resp).trim());
}

// "GATE 2026 MA · Q.14", linked to the question on the page of its paper
function sourceHTML(q) {
  const p = PAPER[q.paper];
  return p ? `<a class="lp-tag lp-tag-src" href="../${p.id}/#q${q.no}" target="_blank" rel="noopener" title="Open the question on the page of the paper">${esc(p.short)} · Q.${q.no}</a>` : '';
}

// wait for MathJax (it loads asynchronously), then typeset el (an element or a list of them). Calls are
// queued, as MathJax wants. A solution that starts closed is typeset when it is opened, so that its long
// formulas are broken to fit the width they are shown at.
let mjQueue = Promise.resolve();
function typeset(el) {
  const els = Array.isArray(el) ? el : [el];
  if (!els.length) return mjQueue;
  mjQueue = mjQueue.then(async () => {
    for (let i = 0; i < 100 && !(window.MathJax && window.MathJax.typesetPromise); i++) await new Promise(r => setTimeout(r, 100));
    const mj = window.MathJax;
    if (!mj || !mj.typesetPromise) return;
    try { await mj.startup.promise; mj.typesetClear(els); await mj.typesetPromise(els); } catch { /* leave the TeX as text */ }
  });
  return mjQueue;
}

// ---------------------------------------------------------------- setup
const setup = { papers: new Set(), topics: new Set(), types: new Set(['mcq', 'msq', 'nat']), mode: 'practice' };
const inPapers = q => setup.papers.has(q.paper);
// the practice papers written for the site (mock=N) are only for mock tests, so practice and quizzes leave them out
let PRACTICE_PAPERS = [], PRACTICE_QS = [];   // set by load()

function renderPapers() {
  const exams = [...new Set(PRACTICE_PAPERS.map(p => p.exam))];
  $('lp-papers').innerHTML = exams.map(e => {
    const ps = PRACTICE_PAPERS.filter(p => p.exam === e), name = esc(ps[0].examName);
    const k = ps.filter(p => setup.papers.has(p.id)).length, all = k === ps.length;
    // the exam name chooses or clears all its papers
    const box = `<button type="button" class="lp-exam-name" data-exam="${esc(e)}" aria-pressed="${all ? 'true' : k ? 'mixed' : 'false'}" title="${all ? 'Clear' : 'Choose'} all the ${name} papers"><i class="fa-regular ${all ? 'fa-square-check' : k ? 'fa-square-minus' : 'fa-square'}" aria-hidden="true"></i>${name}</button>`;
    return `<div class="lp-exam">${box}<div class="tl-chips">${ps.map(p =>
      `<button type="button" class="tl-chip" data-paper="${p.id}" aria-pressed="${setup.papers.has(p.id)}" title="${esc(p.title)}">${esc(p.session ? `${p.session.slice(0, 3)} ${p.year}` : p.year + (p.code ? ` ${p.code}` : ''))}<small>${p.count}</small></button>`).join('')}</div></div>`;
  }).join('');
}

function renderTopics() {
  $('lp-topics').innerHTML = TOPICS.map(t => {
    const qs = QUESTIONS.filter(x => x.topic === t.id && inPapers(x));
    const right = qs.filter(x => record[x.id] === 1).length;
    const pct = qs.length ? Math.round((100 * right) / qs.length) : 0;
    return `<label class="lp-topic"${qs.length ? '' : ' data-empty="1"'}>
      <input type="checkbox" value="${t.id}"${setup.topics.has(t.id) ? ' checked' : ''}${qs.length ? '' : ' disabled'}>
      <span class="lp-tname"><b>${esc(t.name)}</b><small>${qs.length ? plural(qs.length, 'question') : 'none in the chosen papers'}</small></span>
      <span class="lp-tprog" title="Right so far: ${right} of ${qs.length}" aria-label="Right so far: ${right} of ${qs.length}">
        <span class="lp-meter"><span style="width: ${pct}%"></span></span><small>${right}/${qs.length}</small>
      </span>
    </label>`;
  }).join('');
  renderRecord();
}

function renderRecord(asking = false) {
  const tried = PRACTICE_QS.filter(x => x.id in record).length;
  const right = PRACTICE_QS.filter(x => record[x.id] === 1).length;
  const el = $('lp-record');
  if (!tried) {
    el.textContent = `${plural(PRACTICE_QS.length, 'question')} from ${plural(PRACTICE_PAPERS.length, 'paper')}. Your results are kept in this browser, so the bars show which topics need more work.`;
  } else if (asking) {
    el.innerHTML = `Forget all your results on this page? <button type="button" class="tl-btn" data-forget="yes">Yes, forget them</button> <button type="button" class="tl-btn" data-forget="no">Keep them</button>`;
  } else {
    el.innerHTML = `You have got <b>${right}</b> of the ${PRACTICE_QS.length} questions right so far (your latest attempt at each, kept in this browser). <a class="tl-link" href="../progress/">See your progress</a> · <button type="button" class="lp-linkbtn" data-forget="ask">Forget my results</button>`;
  }
  const starred = QUESTIONS.filter(q => q.id in readStars()).length;
  if (starred && !asking) el.insertAdjacentHTML('beforeend', ` <br><i class="fas fa-star" style="color: #f59e0b;" aria-hidden="true"></i> <a class="tl-link" href="?starred=1">Practise your ${plural(starred, 'starred question')}</a>`);
}

function setMode(mode) {
  setup.mode = mode;
  document.querySelectorAll('#lp-mode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('lp-test-opts').hidden = mode !== 'test';
  $('lp-mode-help').innerHTML = mode === 'test'
    ? 'Answer the questions in any order, then submit to see your marks and the solutions. Marking as in the exams: a wrong MCQ answer costs a third of its marks (a quarter in CSIR NET); MSQ and NAT have no negative marks, and an MSQ needs exactly the correct options.'
    : 'Check each answer as you go and read the solution straight away.';
}

function readSetup() {
  return {
    papers: new Set(setup.papers), topics: new Set(setup.topics), types: new Set(setup.types), mode: setup.mode,
    count: Number($('lp-count').value), fresh: $('lp-fresh').checked,
    negative: $('lp-negative').checked, timed: $('lp-timed').checked,
  };
}

function matching(o = readSetup()) { return QUESTIONS.filter(x => o.papers.has(x.paper) && o.topics.has(x.topic) && o.types.has(x.type)); }

function updateStatus() {
  const n = matching().length, el = $('lp-status');
  el.dataset.kind = n ? '' : 'error';
  el.textContent = n
    ? `${plural(n, 'question')} ${n === 1 ? 'matches' : 'match'} your choice.`
    : !setup.papers.size ? 'Choose at least one paper.' : 'Choose at least one topic and one type of question.';
  $('lp-start').disabled = !n;
}

function renderMock() {
  const p = PAPER[$('lp-mock-paper').value];
  if (!p) return;
  const lim = p.limits ? ` (answer ${p.limits.map(l => `${l.attempt} of ${l.name}`).join(', ').replace(/, ([^,]*)$/, ' and $1')})` : '';
  $('lp-mock-help').textContent = `${p.count} questions${lim}, ${p.marks} marks, in a new order each time, with a time limit of ${hours(p.minutes || Math.round(p.marks * MIN_PER_MARK))}.`
    + (p.penalty ? ` Marked as in ${examLabel(p.exam)}, with negative marks for wrong MCQ answers.` : '');
}

// Choose n questions: the topics take turns (so a mixed set covers them all); with "fresh",
// questions not yet answered right come first. Then 1-mark questions before 2-mark ones, as in GATE.
function pick(pool, n, fresh) {
  const all = shuffle(pool.slice());
  const tiers = fresh ? [all.filter(x => record[x.id] !== 1), all.filter(x => record[x.id] === 1)] : [all];
  const out = [];
  for (const tier of tiers) {
    const groups = shuffle(TOPICS.map(t => tier.filter(x => x.topic === t.id)).filter(g => g.length));
    for (let i = 0; out.length < n && groups.some(g => i < g.length); i++)
      for (const g of groups) if (i < g.length && out.length < n) out.push(g[i]);
  }
  return out.sort((a, b) => a.marks - b.marks || TOPIC[a.topic].order - TOPIC[b.topic].order);
}

function startFromSetup(o) {
  const pool = matching(o);
  if (!pool.length) return updateStatus();
  begin(pick(pool, o.count || pool.length, o.fresh), o);
}

function startMock() {
  const p = PAPER[$('lp-mock-paper').value];
  if (!p) return;
  const qs = QUESTIONS.filter(q => q.paper === p.id).sort((a, b) => a.no - b.no);
  intro(qs, { mode: 'test', negative: true, timed: true, minutes: p.minutes, paper: p.id, exam: true, title: `Mock test: ${p.title}` });
}

function startRandom(exam = randExam) {
  const P = PATTERN[exam];
  intro(randomPaper(exam), { mode: 'test', negative: true, timed: true, minutes: P.minutes, random: exam, exam: true,
    title: `Mock test with random questions: ${examLabel(exam)} pattern` });
}

// ---------------------------------------------------------------- mock tests with random questions
// The pattern of each exam, in the order of the paper: [marks, type, number of questions]. GATE (its
// Mathematics part: 55 questions, 85 marks): about the average of the papers of 2022 to 2026, the years with
// MSQ. JAM (60 questions, 100 marks), the same every year: Section A, 30 MCQ (10 of one mark, 20 of two);
// Section B, 10 MSQ of two marks; Section C, 20 NAT (10 of one mark, 10 of two).
const PATTERN = {
  GATE: { minutes: 150, slots: [[1, 'mcq', 13], [1, 'msq', 3], [1, 'nat', 9], [2, 'mcq', 11], [2, 'msq', 10], [2, 'nat', 9]] },
  JAM: { minutes: 180, slots: [[1, 'mcq', 10], [2, 'mcq', 20], [2, 'msq', 10], [1, 'nat', 10], [2, 'nat', 10]],
    sections: [['A', 30, 'MCQ'], ['B', 10, 'MSQ'], ['C', 20, 'NAT']] },
};
// only the past papers (not the practice papers written for the site), without General Aptitude
// General Aptitude, and Probability and Statistics (dropped from the GATE syllabus in 2019), only when asked for
const OFF_SYLLABUS = new Set(['ga', 'prob']);
const examPool = exam => QUESTIONS.filter(q => PAPER[q.paper] && PAPER[q.paper].exam === exam && !PAPER[q.paper].mock && !OFF_SYLLABUS.has(q.topic));

// { GATE: { n: random mock tests taken, used: { question id: the number of the last mock test it was in } } }
let fromChooser = '';   // the exam, when the page was opened from the mock test chooser of the list of papers
let mocks = {};
try { mocks = JSON.parse(localStorage.getItem(MOCKS)) || {}; } catch { mocks = {}; }

// Fill the pattern with questions of the exam. Questions never met in a random mock test come first, then
// those of older ones; the questions of the last two come last. Among those, the topic that is furthest
// below its share of the past papers comes first, so the paper covers the syllabus as the exam does.
function randomPaper(exam) {
  const P = PATTERN[exam], pool = examPool(exam), hist = mocks[exam] || { n: 0, used: {} };
  const total = P.slots.reduce((t, x) => t + x[2], 0);
  const share = {}, have = {};
  pool.forEach(q => { share[q.topic] = (share[q.topic] || 0) + 1; });
  const tier = q => (!(q.id in hist.used) ? 0 : hist.n - hist.used[q.id] >= 2 ? 1 : 2);
  const need = q => (have[q.topic] || 0) - (total * share[q.topic]) / pool.length;   // lower: needed more
  const out = [];
  P.slots.forEach(([marks, type, n], slot) => {
    const cands = shuffle(pool.filter(q => q.marks === marks && q.type === type));
    for (let k = 0; k < n && cands.length; k++) {
      let best = 0;
      cands.forEach((q, i) => {
        const b = cands[best];
        if (tier(q) < tier(b) || (tier(q) === tier(b) && need(q) < need(b))) best = i;
      });
      const [q] = cands.splice(best, 1);
      have[q.topic] = (have[q.topic] || 0) + 1;
      out.push({ q, slot });
    }
  });
  // in the order of the paper; within a group, in the order of the syllabus
  return out.sort((a, b) => a.slot - b.slot || TOPIC[a.q.topic].order - TOPIC[b.q.topic].order).map(x => x.q);
}

function rememberMock(exam, questions) {
  const h = mocks[exam] || { n: 0, used: {} };
  h.n += 1;
  questions.forEach(q => { h.used[q.id] = h.n; });
  mocks[exam] = h;
  try { localStorage.setItem(MOCKS, JSON.stringify(mocks)); } catch { /* private window */ }
}

let randExam = 'GATE';
function renderRand() {
  document.querySelectorAll('#lp-rand-exam button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.exam === randExam)));
  const P = PATTERN[randExam], n = P.slots.reduce((t, x) => t + x[2], 0), marks = P.slots.reduce((t, x) => t + x[0] * x[2], 0);
  const years = PAPERS.filter(p => p.exam === randExam && !p.mock).map(p => p.year);
  const count = (m, t) => P.slots.filter(x => x[0] === m && x[1] === t).reduce((a, x) => a + x[2], 0);
  const mix = m => ['mcq', 'msq', 'nat'].filter(t => count(m, t)).map(t => `${count(m, t)} ${TYPE_NAME[t]}`).join(', ');
  $('lp-rand-help').textContent = `${n} questions, ${marks} marks, ${hours(P.minutes)}: ${P.slots.filter(x => x[0] === 1).reduce((a, x) => a + x[2], 0)} of one mark (${mix(1)}) and `
    + `${P.slots.filter(x => x[0] === 2).reduce((a, x) => a + x[2], 0)} of two marks (${mix(2)}), from the ${examLabel(randExam)} papers of ${Math.min(...years)} to ${Math.max(...years)}`
    + (randExam === 'GATE' ? ' (the Mathematics part of GATE, without General Aptitude).' : '.');
}

// ---------------------------------------------------------------- the instructions before a mock test
let pending = null;   // { questions, opts } of the mock test whose instructions are shown

// "Q.1–25" style ranges of the questions with each number of marks (numbered as in the test), the numbers
// of MCQ, MSQ and NAT, and the questions of the paper left out because the official key gives marks to all
function paperFacts(questions, o) {
  const byMarks = {};
  questions.forEach((q, i) => {
    const r = (byMarks[q.marks] = byMarks[q.marks] || []), n = i + 1 + (o.offset || 0), last = r[r.length - 1];
    if (last && last[1] === n - 1) last[1] = n; else r.push([n, n]);
  });
  const have = new Set(questions.map(q => q.no)), gone = [], P = o.paper && PAPER[o.paper];
  // the paper's first and last questions (GATE from 2025 back starts at Q.11, CSIR NET here at Q.21)
  if (P) for (let n = P.first || Math.min(...have); n <= (P.last || Math.max(...have)); n++) if (!have.has(n)) gone.push(n);
  const word = m => (m === 1 ? 'one mark' : m === 2 ? 'two marks' : `${m} marks`);
  const ranges = Object.keys(byMarks).sort((a, b) => a - b).map(m => `${byMarks[m].map(([a, b]) => (a === b ? `Q.${a}` : `Q.${a}–${b}`)).join(' and ')} carry ${word(Number(m))}`);
  const types = ['mcq', 'msq', 'nat'].map(t => [t, questions.filter(q => q.type === t).length]).filter(x => x[1]).map(([t, k]) => `${k} ${TYPE_NAME[t]}`);
  const out = gone.length ? ` ${gone.map(n => `Q.${n}`).join(' and ')} of the paper ${gone.length === 1 ? 'is' : 'are'} left out: the official key gives marks to all for ${gone.length === 1 ? 'it' : 'them'}.` : '';
  return { ranges: ranges.join('; '), types: types.join(', '), out };
}

// A mock test in a new order: the questions of each type and marks change places among themselves, so the
// test keeps the pattern of the paper (where its MCQ, MSQ and NAT of one and two marks are)
function mixWithin(questions) {
  const out = questions.slice(), places = {};
  questions.forEach((q, i) => { (places[`${q.type}${q.marks}`] = places[`${q.type}${q.marks}`] || []).push(i); });
  Object.values(places).forEach(at => { const qs = shuffle(at.map(i => questions[i])); at.forEach((p, j) => { out[p] = qs[j]; }); });
  return out;
}

// a dummy roll number for the mock tests, the same each time in this browser: G (GATE), J (JAM) or N (CSIR NET),
// the year of the next exam, the paper code (MA, or MS for CSIR NET) and six digits, e.g. J27MA482103
function rollNumber(exam) {
  let digits = '';
  try { digits = localStorage.getItem(ROLL) || ''; } catch { /* private window */ }
  if (!/^\d{6}$/.test(digits)) {
    digits = String(100000 + Math.floor(Math.random() * 900000));
    try { localStorage.setItem(ROLL, digits); } catch { /* private window */ }
  }
  const now = new Date(), year = now.getFullYear() + (now.getMonth() >= 2 ? 1 : 0);
  return `${String(exam || 'M')[0]}${String(year).slice(2)}${exam === 'NET' ? 'MS' : 'MA'}${digits}`;
}
const nameOk = () => $('lp-cand-input').value.trim().length >= 2;
const canBegin = () => {
  $('lp-begin').disabled = !($('lp-intro-ok').checked && nameOk());
  $('lp-name-need').hidden = nameOk();
};

function intro(questions, o) {
  if (o.exam) questions = mixWithin(questions);
  // a paper whose parts let one answer only some questions (CSIR NET) keeps its numbers (Part B is Q.21–60)
  const P0 = o.paper && PAPER[o.paper];
  o.limits = P0 && P0.limits ? P0.limits : null;
  o.offset = o.limits ? Math.min(...questions.map(q => q.no)) - 1 : 0;
  try { $('lp-cand-input').value = localStorage.getItem(NAME) || ''; } catch { /* private window */ }
  o.roll = rollNumber(o.paper ? PAPER[o.paper].exam : o.random);
  $('lp-roll').innerHTML = `Your roll number for the mock tests: <b>${o.roll}</b>. <span id="lp-name-need">Type your name to begin.</span>`;
  pending = { questions, opts: o };
  const marks = o.limits ? P0.marks : questions.reduce((t, q) => t + q.marks, 0), f = paperFacts(questions, o);
  // JAM: its sections, each with the marks of its questions
  const P = o.random && PATTERN[o.random];
  let layout = `${f.ranges} (${f.types}).${f.out}`;
  if (P && P.sections) {
    const slots = P.slots.map(x => x.slice()), each = m => (m === 1 ? 'one mark each' : m === 2 ? 'two marks each' : `${m} marks each`);
    let at = 1;
    layout = P.sections.map(([name, k, what]) => {
      const parts = [];
      for (let left = k; left > 0;) {
        const sl = slots[0], take = Math.min(left, sl[2]);
        parts.push([at, at + take - 1, sl[0]]);
        at += take; left -= take; sl[2] -= take;
        if (!sl[2]) slots.shift();
      }
      const q = (a, b) => `Q.${a}–${b}`;
      return `Section ${name}, ${q(parts[0][0], parts[parts.length - 1][1])}: ${what}`
        + (parts.length === 1 ? `, ${each(parts[0][2])}` : ` (${parts.map(([a, b, m]) => `${q(a, b)} ${each(m)}`).join(', ')})`);
    }).join('. ') + '.';
  }
  if (o.limits) {
    // CSIR NET: Part B, Q.21–60: 40 MCQ of 3 marks each; answer at most 25.
    layout = o.limits.map(l => {
      const qs = questions.filter(q => q.no >= l.from && q.no <= l.to), ms = [...new Set(qs.map(q => q.marks))];
      const types = ['mcq', 'msq', 'nat'].map(t => [t, qs.filter(q => q.type === t).length]).filter(x => x[1]).map(([t, k]) => `${k} ${TYPE_NAME[t]}`).join(', ');
      return `${esc(l.name)}, Q.${l.from}–${l.to}: ${types}${ms.length === 1 ? ` of ${ms[0]} marks each` : ''}; answer at most ${l.attempt}`;
    }).join('. ') + `.${f.out}`;
  }
  const exam = o.paper ? PAPER[o.paper].exam : o.random;
  const marking = exam === 'NET'
    ? `<b>Marking, as in CSIR NET.</b> Parts A and B: one option is correct, and a wrong answer costs a quarter of its marks. Part C: one or more
      options are correct, and the marks need exactly the correct options; no negative marks.${o.limits ? ' Once you have answered as many questions of a part as allowed, clear one of those answers to answer another.' : ''}`
    : `<b>Marking, as in GATE and JAM.</b> MCQ: one option is correct, and a wrong answer costs a third of its marks. MSQ: one or more
      options are correct, and the marks need exactly the correct options. NAT: type a number. MSQ and NAT have no negative marks.`;
  const key = (k, t) => `<span><i class="lp-key" data-state="${k}"></i>${t}</span>`;
  $('lp-intro-h').textContent = o.title;
  $('lp-intro-body').innerHTML = `<ul class="lp-rules">
    <li><b>${plural(questions.length, 'question')}, ${marks} marks, ${hours(o.minutes)}.</b> ${layout}
      ${o.random ? ` The questions are from the ${examLabel(o.random)} papers of past years.` : ''}</li>
    <li>${marking}</li>
    <li><b>Answer in any order</b> and change your answers until you submit. The palette shows each question:
      <span class="lp-legend">${key('new', 'not visited')}${key('seen', 'not answered')}${key('answered', 'answered')}${key('review', 'marked for review')}</span></li>
    <li><b>As in the exam hall,</b> the test fills the screen (full screen where your browser allows it). Do not switch to another tab,
      window or app, and do not leave full screen (for example with Esc): each time counts as leaving the test. You get two warnings;
      the third time, your answers are submitted. The timer keeps running.</li>
    <li>When the time is up, your answers are submitted. Then you see your marks, topic by topic, and the solution of every question.</li>
  </ul>`;
  $('lp-intro-ok').checked = false;
  canBegin();
  $('lp-setup').hidden = true;
  $('lp-result').hidden = true;
  $('lp-quiz').hidden = true;
  $('lp-intro').hidden = false;
  $('lp-intro').scrollIntoView({ block: 'start' });
}

function beginExam() {
  if (!pending) return;
  if (!nameOk()) { $('lp-cand-input').focus(); return; }
  const { questions, opts } = pending;
  pending = null;
  const name = $('lp-cand-input').value.trim().replace(/\s+/g, ' ').slice(0, 60);
  try { if (name) localStorage.setItem(NAME, name); else localStorage.removeItem(NAME); } catch { /* private window */ }
  opts.name = name;
  if (opts.random && !opts.again) rememberMock(opts.random, questions);
  $('lp-intro').hidden = true;
  enterExam();
  begin(questions, opts);
}

// ---------------------------------------------------------------- the exam hall: full screen, and leaving it
let away = false, grace = 0;
const examLive = () => Boolean(session && session.exam && !session.done);
const fullscreenEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;

function askFullscreen() {
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  grace = Date.now() + 1500;   // the switch to full screen may blur the window for a moment
  if (!req) return;
  try { const r = req.call(el, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } catch { /* not allowed here */ }
}

function enterExam() {
  away = false;
  document.documentElement.classList.add('lp-exam-on');
  askFullscreen();
}

function exitExam() {
  document.documentElement.classList.remove('lp-exam-on');
  $('lp-away').hidden = true;
  $('lp-quiz').removeAttribute('data-pal');
  if (fullscreenEl()) {
    const x = document.exitFullscreen || document.webkitExitFullscreen;
    try { const r = x.call(document); if (r && r.catch) r.catch(() => {}); } catch { /* already out */ }
  }
}

function leftTest() {
  if (!examLive() || away || Date.now() < grace) return;
  away = true;
  session.leaves += 1;
}

function backToTest() {
  if (!away) return;
  away = false;
  if (!examLive()) return;
  if (session.leaves >= MAX_LEAVES) { finish('left'); return; }
  const more = MAX_LEAVES - session.leaves;
  $('lp-away-text').textContent = `You switched to another tab, window or app, or left full screen. This is warning ${session.leaves} of ${MAX_LEAVES - 1}: `
    + `if you leave the test ${more === 1 ? 'once more' : `${more} more times`}, your answers are submitted. The timer has not stopped.`;
  $('lp-away').hidden = false;
  $('lp-away-back').focus();
}

document.addEventListener('visibilitychange', () => (document.hidden ? leftTest() : backToTest()));
window.addEventListener('blur', leftTest);
window.addEventListener('focus', backToTest);
const fullscreenChanged = () => { if (!fullscreenEl() && examLive() && document.hasFocus()) { leftTest(); backToTest(); } };
document.addEventListener('fullscreenchange', fullscreenChanged);
document.addEventListener('webkitfullscreenchange', fullscreenChanged);

// ---------------------------------------------------------------- a session
let session = null;
const guard = e => { e.preventDefault(); e.returnValue = ''; };

function begin(questions, o) {
  if (session && session.timer) clearInterval(session.timer);
  const test = o.mode === 'test';
  session = {
    mode: o.mode, opts: o, negative: test && o.negative, paper: o.paper || null, exam: Boolean(o.exam), leaves: 0,
    limits: test && o.limits ? o.limits : null, offset: o.offset || 0,
    items: questions.map(q => ({ q, resp: q.type === 'msq' ? [] : q.type === 'nat' ? '' : null, review: false, seen: false, checked: false,
      order: q.options ? shuffle(q.options.map((_, k) => k)) : null })),   // the order the options are shown in
    cur: 0, started: Date.now(), deadline: null, timer: null,
  };
  const marks = questions.reduce((s, q) => s + q.marks, 0);
  if (test && o.timed) session.deadline = Date.now() + (o.minutes || Math.round(marks * MIN_PER_MARK)) * 60000;
  $('lp-setup').hidden = true;
  $('lp-result').hidden = true;
  $('lp-quiz').hidden = false;
  $('lp-confirm').hidden = true;
  $('lp-quiz-title').textContent = o.title || (test ? 'Quiz' : 'Practice');
  $('lp-cand').hidden = !(o.exam && o.name);
  $('lp-cand-name').textContent = o.exam && o.name ? o.name : '';
  $('lp-cand-roll').textContent = o.exam && o.roll ? `Roll no. ${o.roll}` : '';
  $('lp-finish').innerHTML = test ? '<i class="fas fa-flag-checkered"></i> Submit' : '<i class="fas fa-flag-checkered"></i> Finish';
  $('lp-quit').textContent = o.exam ? 'Leave the mock test (it will not be marked)' : 'Stop and choose other questions';
  $('lp-timer').hidden = !session.deadline;
  if (session.deadline) { tick(); session.timer = setInterval(tick, 1000); }
  window.addEventListener('beforeunload', guard);
  show(0);
  $('lp-quiz').scrollIntoView({ block: 'start' });
}

function tick() {
  const left = session.deadline - Date.now();
  const el = $('lp-timer');
  el.textContent = `Time left ${clock(left)}`;
  el.dataset.low = left < 5 * 60000 ? '1' : '';
  if (left <= 0) finish('time');
}

function stateOf(it) {
  if (session.mode === 'practice' && it.checked) return grade(it) === 'right' ? 'right' : 'wrong';
  return answered(it) ? 'answered' : it.seen ? 'seen' : 'new';
}
const STATE_LABEL = { right: 'right', wrong: 'wrong', answered: 'answered', seen: 'not answered', new: 'not visited' };

// the number of a question: its place in this test (a mock test of a paper mixes its questions; the review
// links each to its number in the paper)
const numberOf = (it, i) => i + 1 + (session.offset || 0);
// the part of a CSIR NET paper a question is in, if the part lets one answer only some of its questions
const limitOf = it => (session.limits ? session.limits.find(l => it.q.no >= l.from && it.q.no <= l.to) || null : null);
const answeredIn = l => session.items.filter(it => limitOf(it) === l && answered(it)).length;

function renderPalette() {
  const s = session, n = s.items.length, done = s.items.filter(answered).length;
  const button = i => {
    const it = s.items[i], st = stateOf(it);
    return `<button type="button" data-i="${i}" data-state="${st}"${it.review ? ' data-review="1"' : ''}${i === s.cur ? ' aria-current="true"' : ''}
      aria-label="Question ${numberOf(it, i)}, ${STATE_LABEL[st]}${it.review ? ', marked for review' : ''}">${numberOf(it, i)}</button>`;
  };
  const all = s.items.map((_, i) => i);
  if (s.limits) {
    // CSIR NET: the questions of each part together, with how many of it are answered
    const parts = s.limits.map(l => {
      const at = all.filter(i => limitOf(s.items[i]) === l);
      if (!at.length) return '';
      const k = answeredIn(l), first = numberOf(s.items[at[0]], at[0]), last = numberOf(s.items[at.at(-1)], at.at(-1));
      return `<div class="lp-pal-part" role="group" aria-label="${esc(l.name)}, ${k} of ${l.attempt} allowed answered">
        <p class="lp-pal-head"><b>${esc(l.name)}</b> · Q.${first}–${last}</p>
        <p class="lp-pal-count"${k >= l.attempt ? ' data-full="1"' : ''}>Answered <b>${k}</b> of ${l.attempt} allowed</p>
        <div class="lp-pal-grid">${at.map(button).join('')}</div></div>`;
    });
    const rest = all.filter(i => !limitOf(s.items[i]));
    $('lp-palette').innerHTML = (rest.length ? `<div class="lp-pal-grid">${rest.map(button).join('')}</div>` : '') + parts.join('');
  } else $('lp-palette').innerHTML = all.map(button).join('');
  // a paper that starts after Q.1 (some parts not yet written) shows its range, not a count below the numbers
  let text = `Question <b>${numberOf(s.items[s.cur], s.cur)}</b> of ${s.offset ? `Q.${numberOf(null, 0)}–${numberOf(null, n - 1)}` : n}`;
  if (s.mode === 'test') {
    const rev = s.items.filter(it => it.review).length;
    text += ` · ${done} answered${rev ? ` · ${rev} marked for review` : ''}`;
    if (s.limits) text += s.limits.map(l => ` · ${esc(l.name)}: ${answeredIn(l)} of ${l.attempt}`).join('');
  } else {
    const checked = s.items.filter(it => it.checked), right = checked.filter(it => grade(it) === 'right').length;
    if (checked.length) text += ` · ${right} of ${checked.length} checked ${checked.length === 1 ? 'is' : 'are'} right`;
  }
  $('lp-progress').innerHTML = text;
  // the legend, with how many questions are in each state
  const k = st => s.items.filter(it => stateOf(it) === st).length;
  $('lp-legend').innerHTML = (s.mode === 'test'
    ? [['answered', 'Answered', k('answered')], ['seen', 'Not answered', k('seen')], ['new', 'Not visited', k('new')], ['review', 'Marked for review', s.items.filter(it => it.review).length]]
    : [['right', 'Right'], ['wrong', 'Wrong'], ['answered', 'Answered, not checked'], ['seen', 'Not answered']])
    .map(([st, t, c]) => `<span><i class="lp-key" data-state="${st}"></i>${t}${c == null ? '' : ` (${c})`}</span>`).join('');
}

function optionMark(q, k, chosen) {
  const correct = [].concat(q.answer).includes(k);
  return correct ? 'right' : chosen ? 'wrong' : '';
}

// while answering, the options in this try's order, lettered from the top; once checked (and in the review)
// in the order of the paper, whose letters the solution uses
function optionsHTML(it, locked, name) {
  const q = it.q, kind = q.type === 'mcq' ? 'radio' : 'checkbox', LETTERS = lettersOf(q);
  const ks = locked || !it.order ? q.options.map((_, k) => k) : it.order;
  return `<fieldset class="lp-options"><legend class="lp-sr">Options</legend>${ks.map((k, pos) => {
    const o = q.options[k];
    const on = q.type === 'mcq' ? it.resp === k : it.resp.includes(k);
    const mark = locked ? optionMark(q, k, on) : '';
    return `<label class="lp-opt"${mark ? ` data-mark="${mark}"` : ''}>
      <input type="${kind}" name="${name}" value="${k}"${on ? ' checked' : ''}${locked ? ' disabled' : ''}>
      <span class="lp-letter">(${LETTERS[pos]})</span><span class="lp-otext">${o}</span>
      ${mark === 'right' ? '<i class="fas fa-check lp-omark" aria-label="correct option"></i>' : mark === 'wrong' ? '<i class="fas fa-xmark lp-omark" aria-label="wrong choice"></i>' : ''}
    </label>`;
  }).join('')}</fieldset>`;
}

function verdictHTML(it) {
  const r = grade(it), q = it.q;
  if (r === 'right') return `<p class="lp-verdict" data-kind="ok"><i class="fas fa-circle-check"></i> Right${q.type === 'nat' ? `: the answer is ${answerHTML(q)}` : ''}.</p>`;
  const yours = q.type === 'nat' && r === 'wrong' ? `You wrote ${responseText(it)}; the` : 'The';
  return `<p class="lp-verdict" data-kind="${r === 'wrong' ? 'err' : ''}"><i class="fas ${r === 'wrong' ? 'fa-circle-xmark' : 'fa-circle-minus'}"></i> ${r === 'wrong' ? 'Not right.' : 'Not answered.'} ${yours} answer is ${answerHTML(q)}.</p>`;
}

function solutionHTML(q) { return q.solution ? `<div class="lp-solution"><b>Solution.</b> ${q.solution}</div>` : ''; }

function show(i) {
  const s = session;
  s.cur = i;
  const it = s.items[i], q = it.q;
  it.seen = true;
  const locked = s.mode === 'practice' && it.checked;
  const body = q.type === 'nat'
    ? `<div class="lp-nat"><label class="tl-label" for="lp-nat">Your answer</label>
        <input type="text" id="lp-nat" inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(it.resp)}"${locked ? ' disabled' : ''}>
        <p class="lp-nat-err" id="lp-nat-err" role="alert"></p></div>`
    : optionsHTML(it, locked, 'lp-opt');
  $('lp-card').innerHTML = `
    <div class="lp-meta">
      <span class="lp-tag lp-tag-type" title="${esc(TYPE_HELP[q.type])}">${TYPE_NAME[q.type]}</span>
      <span class="lp-tag">${plural(q.marks, 'mark')}${s.negative && q.type === 'mcq' && penaltyOf(q) ? `, −${lossText(q)} if wrong` : ''}</span>
      ${s.exam ? '' : `<span class="lp-tag">${esc(TOPIC[q.topic].name)}</span>`}
      ${s.paper || s.exam ? '' : sourceHTML(q)}
      ${s.exam ? '' : starHTML(q.id)}
    </div>
    <div class="lp-q" data-id="${q.id}">${q.q}</div>
    <p class="lp-help">${TYPE_HELP[q.type]}</p>
    ${body}
    <div class="lp-feedback" id="lp-feedback" aria-live="polite"${locked ? '' : ' hidden'}>${locked ? verdictHTML(it) + solutionHTML(q) : ''}</div>`;
  renderPalette();
  renderButtons();
  typeset($('lp-card'));
}

function renderButtons() {
  const s = session, it = s.items[s.cur], test = s.mode === 'test';
  $('lp-prev').disabled = s.cur === 0;
  $('lp-next').disabled = s.cur === s.items.length - 1;
  $('lp-clear').hidden = !test && it.checked;
  $('lp-clear').disabled = !answered(it) && !(it.q.type === 'nat' && String(it.resp).trim());
  $('lp-review-btn').hidden = !test;
  $('lp-review-btn').innerHTML = it.review ? '<i class="fas fa-bookmark"></i> Unmark' : '<i class="far fa-bookmark"></i> Mark for review';
  $('lp-check').hidden = test || it.checked;
  $('lp-done').hidden = test || !it.checked || s.cur < s.items.length - 1;
  const lead = !test && it.checked && s.cur < s.items.length - 1;   // after checking, "Next" is the main button
  $('lp-next').classList.toggle('tl-primary', lead);
  $('lp-next').classList.toggle('tl-btn', !lead);
}

function go(i) {
  if (i < 0 || i >= session.items.length) return;
  $('lp-confirm').hidden = true;
  show(i);
  $('lp-quiz').removeAttribute('data-pal');
  $('lp-pal-btn').setAttribute('aria-expanded', 'false');
  if (session.exam) { $('lp-main').scrollTop = 0; return; }
  const top = $('lp-quiz').getBoundingClientRect().top;
  if (top < 0) $('lp-quiz').scrollIntoView({ block: 'start' });
}

function readResponse() {
  const it = session.items[session.cur], q = it.q, before = answered(it);
  if (q.type === 'mcq') {
    const c = document.querySelector('#lp-card input[name="lp-opt"]:checked');
    it.resp = c ? Number(c.value) : null;
  } else if (q.type === 'msq') {
    it.resp = [...document.querySelectorAll('#lp-card input[name="lp-opt"]:checked')].map(c => Number(c.value)).sort((a, b) => a - b);
  } else {
    it.resp = $('lp-nat').value;
    const x = parseNum(it.resp);
    $('lp-nat-err').textContent = Number.isNaN(x) ? 'This is not a number. Type, for example, 3, −2, 0.75 or 3/4.' : '';
  }
  // CSIR NET: no more answers in a part than it allows
  const l = limitOf(it);
  if (l && !before && answered(it) && answeredIn(l) > l.attempt) {
    it.resp = q.type === 'msq' ? [] : q.type === 'nat' ? '' : null;
    show(session.cur);
    const fb = $('lp-feedback');
    fb.hidden = false;
    fb.innerHTML = `<p class="lp-verdict" data-kind="err"><i class="fas fa-circle-exclamation"></i> You have answered ${l.attempt} questions of ${esc(l.name)}, as many as allowed. To answer this one, first clear one of those answers.</p>`;
    return;
  }
  renderPalette();
  renderButtons();
}

function check() {
  const s = session, it = s.items[s.cur];
  if (!answered(it)) {
    const fb = $('lp-feedback');
    fb.hidden = false;
    fb.innerHTML = `<p class="lp-verdict">${it.q.type === 'nat' ? 'Type a number first.' : 'Choose an option first.'}</p>`;
    return;
  }
  it.checked = true;
  record[it.q.id] = grade(it) === 'right' ? 1 : 0;
  saveRecord();
  const before = optionTops();
  show(s.cur);
  slideFrom(before);
  $('lp-feedback').scrollIntoView({ block: 'nearest' });
}

// the options slide from where they were to their places in the order of the paper
const optionTops = () => new Map([...document.querySelectorAll('#lp-card .lp-opt')].map(o => [o.querySelector('input').value, o.getBoundingClientRect().top]));
function slideFrom(before) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('#lp-card .lp-opt').forEach(o => {
    const dy = (before.get(o.querySelector('input').value) ?? 0) - o.getBoundingClientRect().top;
    if (before.size && dy) o.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2, .7, .3, 1)' });
  });
}

// confirm in the page: action 'finish' (submit, or end the practice) or 'quit'
function ask(action) {
  const s = session, n = s.items.length;
  const done = s.items.filter(answered).length, rev = s.items.filter(it => it.review).length;
  let text, yes;
  if (action === 'quit') {
    text = 'Stop now? Your answers to these questions will not be marked.';
    yes = 'Stop';
  } else if (s.mode === 'test') {
    text = `You have answered ${done} of the ${n} questions${rev ? `, and ${plural(rev, 'question')} ${rev === 1 ? 'is' : 'are'} marked for review` : ''}. Submit now?`;
    yes = 'Submit';
  } else {
    text = `You have checked ${s.items.filter(it => it.checked).length} of the ${n} questions. Finish and see your summary?`;
    yes = 'Finish';
  }
  $('lp-confirm').dataset.action = action;
  $('lp-confirm-text').textContent = text;
  $('lp-confirm-yes').textContent = yes;
  $('lp-confirm').hidden = false;
  $('lp-confirm-yes').focus();
}

// ---------------------------------------------------------------- the result
// why: 'time' (the time is up), 'left' (left a mock test too often), or nothing (submitted)
function finish(why) {
  const s = session;
  if (!s || s.done) return;
  s.done = true;
  if (s.timer) clearInterval(s.timer);
  window.removeEventListener('beforeunload', guard);
  if (s.exam) exitExam();
  const rows = s.items.map(it => { const r = grade(it); return { it, r, units: unitsFor(it.q, r, s.negative) }; });
  rows.forEach(({ it, r }) => { if (r !== 'blank') record[it.q.id] = r === 'right' ? 1 : 0; });
  saveRecord();

  const count = r => rows.filter(x => x.r === r).length;
  const total = s.limits ? PAPER[s.paper].marks : rows.reduce((t, x) => t + x.it.q.marks, 0);   // CSIR NET: the most one can get
  const got = rows.reduce((t, x) => t + x.units, 0);
  const elapsed = Math.min(Date.now(), s.deadline || Infinity) - s.started;
  if (s.exam) {
    saveHistory({ at: Date.now(), exam: s.paper ? PAPER[s.paper].exam : s.opts.random, paper: s.paper, random: Boolean(s.opts.random),
      score: Math.round((100 * got) / U) / 100, total, right: count('right'), wrong: count('wrong'), blank: count('blank'), ms: elapsed, why: why || 'submitted', ...(s.opts.name ? { name: s.opts.name, roll: s.opts.roll } : {}) });
  }
  if ($('lp-progress-link')) $('lp-progress-link').hidden = !s.exam;
  $('lp-quiz').hidden = true;
  $('lp-result').hidden = false;
  $('lp-result-h').textContent = s.exam && s.opts.name ? `Result: ${s.opts.name} (roll no. ${s.opts.roll})` : 'Your result';
  $('lp-result-note').innerHTML = (why === 'time' ? '<b>Time is up</b>, so your answers were submitted. ' : '')
    + (why === 'left' ? `<b>You left the test ${MAX_LEAVES} times</b>, so your answers were submitted. ` : '')
    + (s.exam ? `${esc(s.opts.title)}. ` : '')
    + (s.exam && s.leaves && why !== 'left' ? `You left the test ${s.leaves === 1 ? 'once' : `${s.leaves} times`}. ` : '')
    + (s.opts.random || s.paper ? 'Each question links to its paper. ' : '')
    + (s.mode === 'test'
      ? (s.negative ? markingText(s.items.map(it => it.q)) : 'Marked without negative marks.')
      : 'Practice mode: each question counts its full marks if right, with no negative marks.');
  const stat = (b, t) => `<div class="lp-stat"><b>${b}</b><span>${t}</span></div>`;
  $('lp-score').innerHTML = stat(`${marksText(got)}<small> / ${total}</small>`, 'marks')
    + stat(count('right'), 'right') + stat(count('wrong'), 'wrong') + stat(count('blank'), 'not answered') + stat(clock(elapsed), 'time taken');

  // by topic, in syllabus order
  const topics = TOPICS.filter(t => rows.some(x => x.it.q.topic === t.id));
  const trow = t => {
    const tr = rows.filter(x => x.it.q.topic === t.id);
    const c = r => tr.filter(x => x.r === r).length;
    const m = tr.reduce((a, x) => a + x.units, 0), tot = tr.reduce((a, x) => a + x.it.q.marks, 0);
    return { t, n: tr.length, right: c('right'), wrong: c('wrong'), blank: c('blank'), m, tot };
  };
  const stats = topics.map(trow);
  $('lp-by-topic').innerHTML = `<table><thead><tr><th scope="col">Topic</th><th scope="col">Questions</th><th scope="col">Right</th><th scope="col">Wrong</th><th scope="col">Not answered</th><th scope="col">Marks</th></tr></thead><tbody>${stats.map(x =>
    `<tr><th scope="row">${esc(x.t.name)}</th><td>${x.n}</td><td>${x.right}</td><td>${x.wrong}</td><td>${x.blank}</td><td>${marksText(x.m)}${s.limits ? '' : ` / ${x.tot}`}</td></tr>`).join('')}</tbody></table>`;
  // CSIR NET: only some questions may be answered, so a topic is judged by the questions answered
  const base = x => (s.limits ? x.right + x.wrong : x.n);
  const weak = stats.filter(x => base(x) && x.right / base(x) < 0.6).map(x => esc(x.t.name));
  $('lp-advice').innerHTML = weak.length
    ? `Worth revising: ${weak.map(w => `<b>${w}</b>`).join(', ')}. The solutions below show where each answer comes from.`
    : `Well done: you got at least 60% of the questions${s.limits ? ' you answered' : ''} right in every topic.`;

  const missed = rows.filter(x => x.r !== 'right').map(x => x.it.q);
  $('lp-missed').hidden = !missed.length;
  $('lp-missed').innerHTML = `<i class="fas fa-rotate-right"></i> Practise the ${plural(missed.length, 'question')} I missed`;
  s.missed = missed;
  $('lp-another').hidden = !s.opts.random;

  // every question with your answer and the solution
  $('lp-review').innerHTML = rows.map(({ it, r, units }, i) => {
    const q = it.q;
    const badge = { right: ['ok', 'fa-circle-check', 'Right'], wrong: ['err', 'fa-circle-xmark', 'Wrong'], blank: ['', 'fa-circle-minus', 'Not answered'] }[r];
    const body = q.type === 'nat'
      ? `<p class="lp-natans">Your answer: <b>${responseText(it)}</b>. Correct answer: <b>${answerHTML(q)}</b>.</p>`
      : `${optionsHTML(it, true, `lp-rev-${i}`)}<p class="lp-natans">Your answer: <b>${responseText(it)}</b>. Correct answer: <b>${answerHTML(q)}</b>.</p>`;
    return `<article class="lp-rev" data-result="${r}">
      <div class="lp-meta">
        <span class="lp-badge" data-kind="${badge[0]}"><i class="fas ${badge[1]}"></i> ${badge[2]}</span>
        <span class="lp-tag">Q${numberOf(it, i)} · ${TYPE_NAME[q.type]} · ${plural(q.marks, 'mark')}</span>
        <span class="lp-tag">${esc(TOPIC[q.topic].name)}</span>
        ${sourceHTML(q)}
        <span class="lp-got">${marksText(units)} / ${q.marks}</span>
        ${starHTML(q.id)}
      </div>
      <div class="lp-q">${q.q}</div>
      ${body}
      ${q.solution ? `<details class="lp-sol"${r === 'right' ? '' : ' open'}><summary>Solution</summary><div class="lp-solution">${q.solution}</div></details>` : ''}
    </article>`;
  }).join('');
  const shown = [...$('lp-review').querySelectorAll('.lp-rev > .lp-q, .lp-rev > .lp-options, .lp-sol[open] .lp-solution')];
  shown.forEach(e => { e.dataset.mj = '1'; });
  typeset(shown);
  $('lp-result').scrollIntoView({ block: 'start' });
}

function backToSetup() {
  if (session && session.timer) clearInterval(session.timer);
  window.removeEventListener('beforeunload', guard);
  if (session && session.exam) { session.done = true; exitExam(); }
  session = null;
  pending = null;
  $('lp-intro').hidden = true;
  $('lp-quiz').hidden = true;
  $('lp-result').hidden = true;
  $('lp-setup').hidden = false;
  renderTopics();
  updateStatus();
  $('lp-setup').scrollIntoView({ block: 'start' });
}

// ---------------------------------------------------------------- wiring
function init() {
  // a copy of the page for use without internet (../sw.js)
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/miscellaneous/exam-papers/sw.js').catch(() => { /* not allowed here */ });
  setup.papers = new Set(PRACTICE_PAPERS.map(p => p.id));
  setup.topics = new Set(TOPICS.filter(t => !OFF_SYLLABUS.has(t.id)).map(t => t.id));
  // a link may preselect: ?paper=gate-ma-2026&topics=la,ra&types=mcq,nat&n=10&mode=test, or ?paper=gate-ma-2026&full=1
  const p = new URLSearchParams(location.search);
  const listed = (key, valid) => (p.get(key) || '').split(',').filter(v => valid.includes(v));
  const ps = listed('paper', PAPERS.map(x => x.id));
  const pps = ps.filter(id => PRACTICE_PAPERS.some(x => x.id === id));
  if (pps.length) setup.papers = new Set(pps);
  // probability and statistics is in the CSIR NET syllabus
  if (pps.length && pps.every(id => PAPER[id].exam === 'NET')) setup.topics = new Set(TOPICS.filter(t => t.id !== 'ga').map(t => t.id));
  const t = listed('topics', TOPICS.map(x => x.id));
  if (t.length) setup.topics = new Set(t);
  const ty = listed('types', ['mcq', 'msq', 'nat']);
  if (ty.length) setup.types = new Set(ty);
  document.querySelectorAll('#lp-types .tl-chip').forEach(b => b.setAttribute('aria-pressed', String(setup.types.has(b.dataset.type))));
  if (['5', '10', '15', '20', '30', '0'].includes(p.get('n'))) $('lp-count').value = p.get('n');
  setMode(p.get('mode') === 'test' ? 'test' : 'practice');
  $('lp-mock-paper').innerHTML = PAPERS.map(x => `<option value="${x.id}">${esc(x.title)}</option>`).join('');
  if (ps.length) $('lp-mock-paper').value = ps[0];
  renderMock();
  renderPapers();
  renderTopics();
  updateStatus();
  const r = (p.get('random') || '').toUpperCase();
  if (PATTERN[r]) randExam = r;
  renderRand();
  const starredQs = p.get('starred') === '1' ? QUESTIONS.filter(q => q.id in readStars()) : [];
  if (starredQs.length) begin(shuffle(starredQs), { mode: 'practice', title: 'Starred questions' });
  // from the mock test chooser on the list of papers (?paper=…&start=1, ?random=gate&start=1): straight to the
  // test's instructions, whose Back button then returns to the chooser
  if (p.get('start') === '1' && (PATTERN[r] || ps.length)) {
    fromChooser = PATTERN[r] ? r : PAPER[ps[0]].exam;
    if (PATTERN[r]) startRandom(r); else startMock();
  } else if (PATTERN[r]) {
    $('lp-rand-card').dataset.focus = '1';
    $('lp-rand-card').scrollIntoView({ block: 'center' });
    $('lp-rand').focus({ preventScroll: true });
  } else if (p.get('full') === '1' && ps.length) {
    $('lp-mock-card').dataset.focus = '1';
    $('lp-mock-card').scrollIntoView({ block: 'center' });
    $('lp-mock').focus({ preventScroll: true });
  }

  const papersChanged = () => { renderPapers(); renderTopics(); updateStatus(); };
  $('lp-papers').addEventListener('click', e => {
    const x = e.target.closest('[data-exam]');
    if (x) {
      const ids = PRACTICE_PAPERS.filter(p => p.exam === x.dataset.exam).map(p => p.id);
      const all = ids.every(id => setup.papers.has(id));
      ids.forEach(id => (all ? setup.papers.delete(id) : setup.papers.add(id)));
      papersChanged();
      document.querySelector(`#lp-papers [data-exam="${x.dataset.exam}"]`)?.focus();   // keep the keyboard place
      return;
    }
    const b = e.target.closest('.tl-chip');
    if (!b) return;
    if (setup.papers.has(b.dataset.paper)) setup.papers.delete(b.dataset.paper); else setup.papers.add(b.dataset.paper);
    papersChanged();
  });
  $('lp-pall').addEventListener('click', () => { setup.papers = new Set(PRACTICE_PAPERS.map(p => p.id)); papersChanged(); });
  $('lp-pnone').addEventListener('click', () => { setup.papers.clear(); papersChanged(); });
  $('lp-topics').addEventListener('change', e => {
    if (e.target.type !== 'checkbox') return;
    if (e.target.checked) setup.topics.add(e.target.value); else setup.topics.delete(e.target.value);
    updateStatus();
  });
  $('lp-all').addEventListener('click', () => { setup.topics = new Set(TOPICS.map(x => x.id)); renderTopics(); updateStatus(); });
  $('lp-none').addEventListener('click', () => { setup.topics.clear(); renderTopics(); updateStatus(); });
  $('lp-types').addEventListener('click', e => {
    const b = e.target.closest('.tl-chip');
    if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    if (on) setup.types.add(b.dataset.type); else setup.types.delete(b.dataset.type);
    updateStatus();
  });
  $('lp-mode').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.mode); });
  $('lp-record').addEventListener('click', e => {
    const b = e.target.closest('[data-forget]');
    if (!b) return;
    if (b.dataset.forget === 'ask') { renderRecord(true); return; }
    if (b.dataset.forget === 'yes') { record = {}; saveRecord(); renderTopics(); return; }
    renderRecord();
  });
  $('lp-start').addEventListener('click', () => startFromSetup(readSetup()));
  $('lp-mock-paper').addEventListener('change', renderMock);
  $('lp-mock').addEventListener('click', startMock);
  $('lp-rand-exam').addEventListener('click', e => { const b = e.target.closest('button[data-exam]'); if (b) { randExam = b.dataset.exam; renderRand(); } });
  $('lp-rand').addEventListener('click', () => startRandom());
  $('lp-intro-ok').addEventListener('change', canBegin);
  $('lp-cand-input').addEventListener('input', canBegin);
  $('lp-begin').addEventListener('click', beginExam);
  $('lp-intro-back').addEventListener('click', () => (fromChooser ? location.assign(`../#mock-${fromChooser}`) : backToSetup()));
  $('lp-begin').addEventListener('click', () => { fromChooser = ''; });
  $('lp-away-back').addEventListener('click', () => { $('lp-away').hidden = true; if (examLive() && !fullscreenEl()) askFullscreen(); });
  $('lp-pal-btn').addEventListener('click', () => {
    const open = $('lp-quiz').dataset.pal !== 'open';
    if (open) $('lp-quiz').dataset.pal = 'open'; else $('lp-quiz').removeAttribute('data-pal');
    $('lp-pal-btn').setAttribute('aria-expanded', String(open));
  });

  $('lp-palette').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) go(Number(b.dataset.i)); });
  $('lp-card').addEventListener('change', e => { if (e.target.name === 'lp-opt') readResponse(); });
  $('lp-card').addEventListener('input', e => { if (e.target.id === 'lp-nat') readResponse(); });
  $('lp-card').addEventListener('keydown', e => {
    if (e.target.id !== 'lp-nat' || e.key !== 'Enter') return;
    e.preventDefault();
    if (session.mode === 'practice') check(); else go(session.cur + 1);
  });
  $('lp-prev').addEventListener('click', () => go(session.cur - 1));
  $('lp-next').addEventListener('click', () => go(session.cur + 1));
  $('lp-check').addEventListener('click', check);
  $('lp-clear').addEventListener('click', () => {
    const it = session.items[session.cur];
    it.resp = it.q.type === 'msq' ? [] : it.q.type === 'nat' ? '' : null;
    show(session.cur);
  });
  $('lp-review-btn').addEventListener('click', () => {
    const it = session.items[session.cur];
    it.review = !it.review;
    renderPalette();
    renderButtons();
  });
  $('lp-finish').addEventListener('click', () => ask('finish'));
  $('lp-done').addEventListener('click', () => finish());
  $('lp-confirm-yes').addEventListener('click', () => ($('lp-confirm').dataset.action === 'quit' ? backToSetup() : finish()));
  $('lp-confirm-no').addEventListener('click', () => { $('lp-confirm').hidden = true; });
  $('lp-quit').addEventListener('click', () => (session.items.some(answered) ? ask('quit') : backToSetup()));

  $('lp-missed').addEventListener('click', () => begin(shuffle(session.missed.slice()).sort((a, b) => a.marks - b.marks),
    { ...session.opts, mode: 'practice', paper: null, exam: false, random: null, title: '' }));
  $('lp-again').addEventListener('click', () => {
    const qs = session.items.map(it => it.q);
    if (session.exam) intro(qs, { ...session.opts, again: true }); else begin(qs, session.opts);
  });
  $('lp-another').addEventListener('click', () => startRandom(session.opts.random));
  $('lp-new').addEventListener('click', backToSetup);
  document.addEventListener('click', e => { const b = e.target.closest('#lp-card [data-star], #lp-review [data-star]'); if (b) toggleStar(b); });
  $('lp-review').addEventListener('toggle', e => {
    const sol = e.target.open && e.target.querySelector && e.target.querySelector('.lp-solution');
    if (sol && !sol.dataset.mj) { sol.dataset.mj = '1'; typeset(sol); }
  }, true);
}

// ---------------------------------------------------------------- the questions, from ../questions.json
async function load() {
  let data;
  try {
    const res = await fetch('../questions.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.statusText);
    data = await res.json();
  } catch {
    $('lp-record').textContent = 'The questions could not be loaded. Reload the page to try again.';
    return false;
  }
  QUESTIONS = data.questions.map(q => (q.type === 'msq' ? { ...q, answer: q.answer.slice().sort((a, b) => a - b) } : q));
  PAPERS = data.papers;
  PAPER = Object.fromEntries(PAPERS.map(p => [p.id, p]));
  PRACTICE_PAPERS = PAPERS.filter(p => !p.mock);
  PRACTICE_QS = QUESTIONS.filter(q => !PAPER[q.paper].mock);
  TOPICS = data.topics.filter(t => QUESTIONS.some(q => q.topic === t.id));
  TOPIC = Object.fromEntries(TOPICS.map((t, i) => [t.id, { ...t, order: i }]));
  return true;
}

load().then(ok => { if (ok) init(); });
