#!/usr/bin/env node
/*
 * Builds the past-paper pages from the papers written in LaTeX in papers/ (one .tex file a paper; the
 * format is described in papers/exam-papers.sty). Run it after adding or editing a paper:
 *
 *     node miscellaneous/exam-papers/build.mjs           check the papers and write the pages
 *     node miscellaneous/exam-papers/build.mjs --check   only check the papers
 *
 * It lists every problem with its file and line number. If a question cannot be read, or a figure is
 * missing, it stops and writes nothing. Otherwise it writes
 *   questions.json          every question, for the practice page (practice/)
 *   <paper>/index.html      a page for each paper: the questions, the answers and the solutions
 *   index.html              the list of papers, between <!-- papers --> and <!-- /papers -->
 * A file whose name starts with _ is skipped (a paper still being written).
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { TOPICS, EXAMS, SESSIONS, examRules, escHTML, answerText, parsePaper } from './exam-tex.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SITE = 'https://prasadsachchidanand.github.io';
const BASE = '/miscellaneous/exam-papers/';
const FIG_BASE = BASE + 'papers/figures/';
const CHECK_ONLY = process.argv.includes('--check');
const TYPE_NAME = { mcq: 'MCQ', msq: 'MSQ', nat: 'NAT' };
const TYPE_TITLE = {
  mcq: 'Multiple choice: one option is correct',
  msq: 'Multiple select: one or more options are correct',
  nat: 'Numerical answer: the answer is a number',
};
const TOPIC_NAME = Object.fromEntries(TOPICS.map(t => [t.id, t.name]));
const TOPIC_SHORT = Object.fromEntries(TOPICS.map(t => [t.id, t.short || t.name]));
// ?v=… after the address of a script or style sheet, from its content, so that browsers fetch it again when it changes
const version = file => createHash('md5').update(readFileSync(join(HERE, file))).digest('hex').slice(0, 8);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// what a wrong MCQ answer costs: 1/3 or 2/3 (GATE, JAM), 0.75 (CSIR NET)
const lossText = (marks, penalty) => (Math.abs(penalty - 1 / 3) < 1e-9 ? `${marks}/3` : String(Math.round(marks * penalty * 100) / 100));
const plain = html => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');

// ---------------------------------------------------------------- read and check the papers
const files = readdirSync(join(HERE, 'papers')).filter(f => f.endsWith('.tex') && !f.startsWith('_')).sort();
const papers = [];
let fatal = 0, warnings = 0;
for (const file of files) {
  const id = file.replace(/\.tex$/, '');
  if (!/^[a-z0-9-]+$/.test(id)) { console.error(`papers/${file}: use only small letters, digits and - in the file name (it becomes the address of the page)`); fatal++; continue; }
  const parsed = parsePaper(readFileSync(join(HERE, 'papers', file), 'utf8'), { id, figBase: FIG_BASE });
  // every figure must be in papers/figures/
  for (const q of parsed.questions) {
    const html = [q.q, ...(q.options || []), q.solution].join(' ');
    for (const [, src] of html.matchAll(/<img[^>]* src="([^"]+)"/g)) {
      const path = join(HERE, 'papers', 'figures', src.slice(FIG_BASE.length));
      if (!src.startsWith(FIG_BASE) || !existsSync(path)) parsed.problems.push({ where: `Line ${q.line} (Q.${q.no})`, message: `the figure ${src.slice(FIG_BASE.length)} is not in papers/figures/`, fatal: true });
    }
  }
  for (const p of parsed.problems) {
    console[p.fatal ? 'error' : 'warn'](`papers/${file}: ${p.where}: ${p.message}${p.fatal ? '' : ' (warning)'}`);
    if (p.fatal) fatal++; else warnings++;
  }
  papers.push({ file, ...parsed });
}
console.log(`${plural(papers.length, 'paper')}, ${plural(papers.reduce((t, p) => t + p.questions.length, 0), 'question')}; ${plural(fatal, 'error')}, ${plural(warnings, 'warning')}.`);
if (fatal) { console.error('Nothing was written: fix the errors above and run this again.'); process.exit(1); }
if (CHECK_ONLY) process.exit(0);

// newest first within each exam, the exams in the order of EXAMS
const EXAM_ORDER = Object.keys(EXAMS);
const rank = e => (EXAM_ORDER.includes(e) ? EXAM_ORDER.indexOf(e) : EXAM_ORDER.length);
// within an exam: the past papers, newest first, then the practice papers written for the site (mock=1, 2, ...)
const sessionRank = p => SESSIONS.indexOf(p.session);
papers.sort((a, b) => rank(a.paper.exam) - rank(b.paper.exam) || Boolean(a.paper.mock) - Boolean(b.paper.mock)
  || a.paper.mock - b.paper.mock || b.paper.year - a.paper.year || sessionRank(b.paper) - sessionRank(a.paper)
  || a.paper.code.localeCompare(b.paper.code));
// GATE 2026 MA; CSIR NET June 2026 (an exam held twice a year is named by its session)
const shortName = p => (p.mock ? `${p.examName} Mock ${p.mock}`
  : p.session ? `${p.examName} ${p.session} ${p.year}` : `${p.examName} ${p.year}${p.code ? ` ${p.code}` : ''}`);
// the parts of a paper in which only some questions may be answered: [{ from, to, attempt, name }]
const limitsOf = (sections, questions) => sections.map(sec => {
  const qs = questions.filter(q => q.section === sec.title);
  return sec.attempt && qs.length ? { from: qs[0].no, to: qs[qs.length - 1].no, attempt: sec.attempt, name: plain(sec.title) } : null;
}).filter(Boolean);

// ---------------------------------------------------------------- questions.json, for the practice page
const used = new Set(papers.flatMap(p => p.questions.map(q => q.topic)));
const data = {
  note: 'Written by build.mjs from papers/*.tex; edit those and run node build.mjs.',
  topics: TOPICS.filter(t => used.has(t.id)),
  // a question the official key gives marks to all (mta) has no answer to check, so practice leaves it out
  // letters: how the options are named; penalty: the part of its marks a wrong MCQ answer costs; limits:
  // the parts in which only some questions may be answered (marks is then the most one can get)
  papers: papers.map(({ paper: p, sections, questions: qs }) => {
    const kept = qs.filter(q => !q.mta), limits = limitsOf(sections, kept), r = examRules(p.exam);
    return {
      id: p.id, exam: p.exam, examName: p.examName, year: p.year, ...(p.session ? { session: p.session } : {}), mock: p.mock, code: p.code,
      short: shortName(p), title: plain(p.title), minutes: p.minutes, first: qs.length ? qs[0].no : 0, last: qs.length ? qs[qs.length - 1].no : 0,
      marks: limits.length ? p.marks : kept.reduce((t, q) => t + q.marks, 0), count: kept.length,
      letters: r.letters, penalty: r.penalty, ...(limits.length ? { limits } : {}), ...(p.unofficial ? { unofficial: true } : {}),
    };
  }),
  questions: papers.flatMap(p => p.questions.filter(q => !q.mta).map(({ line, section, ...q }) => q)),
};
writeFileSync(join(HERE, 'questions.json'), JSON.stringify(data));

// ---------------------------------------------------------------- the page of a paper
const head = ({ title, description, path, up, keywords }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-CVGSV7Y2CE"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag() { dataLayer.push(arguments); }
    gtag('js', new Date());
    gtag('config', 'G-CVGSV7Y2CE');
  </script>

  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHTML(title)} - Sachchidanand Prasad</title>
  <link rel="canonical" href="${SITE}${path}" />
  <meta name="description" content="${escHTML(description)}">
  <meta name="keywords" content="${escHTML(keywords)}">
  <link rel="icon" type="image/png" href="${up}assets/img/favicon.png" />
  <link rel="stylesheet" href="${up}assets/style.css">
  <link rel="stylesheet" href="${up}assets/tools.css">
  <link rel="stylesheet" href="${up}miscellaneous/exam-papers/exam-papers.css?v=${version('exam-papers.css')}">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css"
    integrity="sha512-9usAa10IRO0HhonpyAIVpjrylPvoDwiPUiKdWk5t3PyolY1cOd4DSE0Ga+ri4AuTroPR5aQvXU9xC6qOPnzFeg=="
    crossorigin="anonymous" referrerpolicy="no-referrer" />

  <!-- MathJax 4: configure before loading -->
  <script>
    MathJax = {
      tex: { inlineMath: [['\\\\(', '\\\\)']], displayMath: [['\\\\[', '\\\\]']] },
      // MathJax 4: long displayed formulas are broken into lines on narrow screens
      output: { displayOverflow: 'linebreak', linebreaks: { inline: true } },
      // paper.js typesets each question when it is shown, and each solution when it is opened, so that
      // every formula is fitted to the width it is shown at
      startup: { typeset: false }
    };
    // the questions stay hidden until paper.js has picked the one to show; if it cannot load, all are shown
    document.documentElement.classList.add('ep-wait');
    setTimeout(() => document.documentElement.classList.remove('ep-wait'), 10000);
  </script>
  <script id="MathJax-script" async src="https://cdn.jsdelivr.net/npm/mathjax@4/tex-mml-chtml.js"></script>

  <!-- Shared header and footer (edit assets/js/site-layout.js) -->
  <script src="${up}assets/js/site-layout.js?v=2"></script>
</head>
`;

const NAV = '<site-header><nav class="sl-static"><a href="/">Home</a> <a href="/research/">Research</a> <a href="/teaching/">Teaching</a> <a href="/resume/">CV</a> <a href="/publications/">Publications</a> <a href="/miscellaneous/">Miscellaneous</a> <a href="/contact/">Contact</a></nav></site-header>';

// A question on the page of its paper. With paper.js the reader chooses options (or types the number)
// and checks the answer before opening the solution; data-answer holds the official answer for that.
function questionHTML(q, rules) {
  const name = `ans-q${q.no}`, LETTERS = rules.letters;
  const negative = rules.penalty > 0 && q.type === 'mcq' && !q.mta;
  const body = q.options
    ? `<fieldset class="ep-opts"><legend class="ep-sr">Options</legend>${q.options.map((o, k) => {
      const right = q.mta ? false : [].concat(q.answer).includes(k);
      return `<label class="ep-opt" data-right="${right ? 1 : 0}"><input type="${q.type === 'mcq' ? 'radio' : 'checkbox'}" name="${name}" value="${k}"><span class="ep-letter">(${LETTERS[k]})</span><span class="ep-otext">${o}</span></label>`;
    }).join('')}</fieldset>`
    : `<div class="ep-nat"><label class="tl-label" for="nat-q${q.no}">Your answer</label><input type="text" id="nat-q${q.no}" inputmode="decimal" autocomplete="off" spellcheck="false"></div>`;
  const answer = q.mta ? 'mta' : q.type !== 'nat' ? [].concat(q.answer).join(',')
    : [q.answer, ...(q.answer.or || [])].map(a => 'value' in a ? String(a.value) : `${a.min}:${a.max ?? 'Infinity'}`).join('|');   // | : any of these
  return `
<article class="ep-qcard" id="q${q.no}" data-topic="${q.topic}" data-type="${q.type}" data-marks="${q.marks}" data-answer="${answer}"${negative ? ` data-loss="${lossText(q.marks, rules.penalty)}"` : ''}>
  <div class="ep-qhead">
    <a class="ep-qno" href="#q${q.no}">Q.${q.no}</a>
    <span class="ep-tag ep-tag-type" title="${TYPE_TITLE[q.type]}">${TYPE_NAME[q.type]}</span>
    <span class="ep-tag">${plural(q.marks, 'mark')}${negative ? `, −${lossText(q.marks, rules.penalty)} if wrong` : ''}</span>
    <span class="ep-tag">${TOPIC_NAME[q.topic]}</span>${q.mta ? '\n    <span class="ep-tag ep-tag-mta" title="The official key gives every candidate the marks for this question">Marks to all</span>' : ''}
    <button type="button" class="ep-star" data-star aria-pressed="false" aria-label="Star Q.${q.no}" hidden><i class="far fa-star" aria-hidden="true"></i></button>
  </div>
  <div class="ep-q">${q.q}</div>${body}
  <div class="ep-try" hidden>
    <button type="button" class="tl-primary" data-check><i class="fas fa-check"></i> Check answer</button>
    <p class="ep-verdict" aria-live="polite"></p>
  </div>
  <details class="ep-sol">
    <summary>Answer and solution</summary>
    <p class="ep-ans">${q.mta ? 'Answer: <b>none</b>; the official key gives <b>marks to all</b>.' : `Answer: <b>${escHTML(answerText(q, LETTERS))}</b>`}</p>
    ${q.solution ? `<div class="ep-solution">${q.solution}</div>` : ''}
  </details>
</article>`;
}

// the marking, under the questions of a paper
function markingNote(p, sections, questions) {
  if (p.exam === 'NET') {
    // each part: its attempt limit, and the marking of its kind of question (Parts A and B MCQ, Part C MSQ)
    return sections.map((sec, k) => {
      const last = k + 1 < sections.length ? sections[k + 1].first : Infinity;
      const msq = questions.some(q => q.no >= sec.first && q.no < last && q.type === 'msq');
      return `${escHTML(sec.title)}${sec.attempt ? ` (answer at most ${sec.attempt})` : ''}: ${msq
        ? 'one or more options are correct, and the marks need exactly the correct options; no negative marks.'
        : 'one option is correct, and a wrong answer costs a quarter of its marks.'}`;
    }).join(' ');
  }
  return examRules(p.exam).penalty ? 'MCQ: one option is correct, and a wrong answer costs a third of its marks. MSQ: one or more options are correct, and the marks need exactly the correct options; no negative marks. NAT: the answer is a number; no negative marks.' : '';
}

function paperPage({ paper: p, sections, questions }) {
  const path = `${BASE}${p.id}/`;
  const name = shortName(p), title = plain(p.title);
  const rules = examRules(p.exam);
  const topics = TOPICS.filter(t => questions.some(q => q.topic === t.id));
  const bySection = sections.map((s, k) => {
    const last = k + 1 < sections.length ? sections[k + 1].first : Infinity;
    return { ...s, qs: questions.filter(q => q.no >= s.first && q.no < last) };
  });
  if (!bySection.length) bySection.push({ title: '', qs: questions });
  const keywords = [name, ...(p.mock
    ? [`${p.examName} mathematics mock test`, `${p.examName} MA practice paper`, `${p.examName} mathematics practice questions with solutions`]
    : [`${name} solutions`, `${name} answer key`, `${p.examName} mathematics previous year questions`]),
    ...topics.filter(t => t.id !== 'ga').map(t => `${p.examName} ${t.name.toLowerCase()}`)].join(', ');
  return head({
    title: `${title}: Questions, Answers and Solutions`,
    description: p.mock
      ? `${title}: a practice paper in the ${p.examName} pattern with ${p.count} new questions, each with its answer and a worked solution. Take it as a timed mock test or read it question by question.`
      : `All ${p.count} questions of ${title} with ${p.unofficial ? 'their answers' : 'the official answers'} and a worked solution to each, sorted by topic. Practise them topic by topic or take the paper as a timed mock test.`,
    path, up: '../../../', keywords,
  }) + `
<body style="background: #edf2f7;">
  <div class="flex flex-col h-screen">
    ${NAV}

    <main class="tl text-gray-600 body-font">
      <div class="container px-5 py-24 mx-auto">
        <div class="tl-wrap">
          <p class="ep-crumbs"><a class="tl-link" href="../">Past exam papers</a> <span aria-hidden="true">›</span> ${escHTML(name)}</p>
          <div class="flex flex-col items-center text-center justify-center">
            <h1 class="text-gray-900 text-3xl title-font font-medium">${p.title}</h1>
            <div class="w-24 h-1 bg-indigo-500 rounded mt-2 mb-4" aria-hidden="true"></div>
          </div>
          <p class="tl-lead ep-about" id="ep-about">${p.about}</p>
          <div class="ep-go">
            <a class="tl-primary" href="../practice/?paper=${p.id}&amp;full=1"><i class="fas fa-stopwatch"></i> Mock test</a>
${p.mock ? '' : `            <a class="tl-btn" href="../practice/?paper=${p.id}"><i class="fas fa-list-check"></i> Practise by topic</a>
`}          </div>

          <div class="ep-paper" id="ep-paper" data-paper="${p.id}" data-letters="${rules.letters}">
            <aside class="ep-side" id="ep-side" aria-label="Questions of the paper">
              <div class="ep-side-top">
                <label class="tl-label" for="ep-topic">Topic</label>
                <select id="ep-topic">
                  <option value="">All topics (${p.count})</option>
                  ${topics.map(t => `<option value="${t.id}">${t.name} (${questions.filter(q => q.topic === t.id).length})</option>`).join('\n                  ')}
                </select>
              </div>
              <nav class="ep-list" id="ep-list" aria-label="Go to a question">
${bySection.map(s => `                <div class="ep-list-group">
                  ${s.title ? `<p class="ep-list-sec">${s.title}</p>` : ''}
                  ${s.qs.map(q => `<a href="#q${q.no}" data-id="q${q.no}" data-topic="${q.topic}" title="Q.${q.no}: ${TOPIC_NAME[q.topic]}, ${TYPE_NAME[q.type]}"><b>Q.${q.no}</b><span>${TOPIC_SHORT[q.topic]}</span></a>`).join('\n                  ')}
                </div>`).join('\n')}
                <div class="ep-list-group">
                  <a href="#key" data-id="key" class="ep-list-key"><b>Answer key</b></a>
                </div>
              </nav>
              <div class="ep-views ep-side-views">
                <button type="button" class="tl-btn" data-act="sols"></button>
                <button type="button" class="tl-btn" data-act="view"></button>
              </div>
            </aside>

            <div class="ep-main" id="ep-main">
              <div class="ep-bar" id="ep-bar" hidden>
                <div class="ep-nav">
                  <button type="button" class="tl-btn" data-go="prev" aria-label="Previous question"><i class="fas fa-arrow-left"></i></button>
                  <button type="button" class="tl-btn ep-where" id="ep-where" aria-controls="ep-side" aria-expanded="false"></button>
                  <button type="button" class="tl-btn" data-go="next" aria-label="Next question"><i class="fas fa-arrow-right"></i></button>
                </div>
                <div class="ep-views">
                  <button type="button" class="tl-btn" data-act="sols"></button>
                  <button type="button" class="tl-btn" data-act="view"></button>
                </div>
              </div>
${bySection.map(s => `
              <section class="ep-section">
                ${s.title ? `<h2 class="ep-sec">${s.title}</h2>` : ''}
${s.qs.map(q => questionHTML(q, rules)).join('\n')}
              </section>`).join('\n')}

              <section class="tl-card ep-key" id="key" aria-labelledby="key-h">
                <h2 class="tl-h2" id="key-h">Answer key</h2>
                <div class="ep-keygrid">
                  ${questions.map(q => `<a href="#q${q.no}"><span>Q.${q.no}</span> <b>${escHTML(answerText(q, rules.letters).replace(/^any number from /, ''))}</b></a>`).join('\n                  ')}
                </div>
              </section>

              <div class="ep-pager" id="ep-pager" hidden>
                <button type="button" class="tl-btn" data-go="prev"></button>
                <button type="button" class="tl-primary" data-go="next"></button>
              </div>

              <section class="tl-card ep-comments" id="ep-comments" data-script="/assets/js/comment.js?v=${version('../../assets/js/comment.js')}" aria-labelledby="ep-comments-h" hidden>
                <h2 class="tl-h2" id="ep-comments-h">Comments on <span id="ep-comments-q"></span></h2>
                <button type="button" class="tl-btn" id="ep-comments-open"><i class="far fa-comments"></i> Show comments</button>
                <p class="ep-comments-msg" id="ep-comments-msg" role="status"></p>
                <div id="ep-comments-body" hidden>
                  <div class="comment-form ep-comment-form">
                    <label class="tl-label" for="commentName">Name</label>
                    <input type="text" id="commentName" maxlength="60" autocomplete="name">
                    <label class="tl-label" for="commentContent">Comment</label>
                    <textarea id="commentContent" rows="4" maxlength="10000" placeholder="No account needed. Markdown and LaTeX ($x^2$) work."></textarea>
                    <label class="ep-comment-check"><input type="checkbox" id="showPreview"> Preview</label>
                    <div id="previewSection" class="hidden ep-comment-preview"><div id="previewContent"></div></div>
                    <div><button type="button" class="tl-primary" id="submitComment">Submit Comment</button></div>
                  </div>
                  <div id="commentsContainer"><div id="commentsList" class="space-y-6"></div></div>
                </div>
              </section>

              <p class="tl-note ep-note">
            ${markingNote(p, sections, questions)}
            ${p.mock ? 'The questions, answers and solutions of this practice paper are written for this site; it is not an official paper.' : p.unofficial ? 'The official answer key of this paper is not public, so these answers are not official.' : 'The answers are those of the official answer key.'} If you find a mistake in a solution, please write a comment under the question or
            <a class="tl-link" href="/contact/">let me know</a>. More papers: <a class="tl-link" href="../">past exam papers</a>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>

    <site-footer></site-footer>
  </div>

  <script src="../comments.js?v=${version('comments.js')}" defer></script>
  <script src="../paper.js?v=${version('paper.js')}" defer onerror="document.documentElement.classList.remove('ep-wait')"></script>
</body>
</html>
`;
}

for (const p of papers) {
  mkdirSync(join(HERE, p.paper.id), { recursive: true });
  writeFileSync(join(HERE, p.paper.id, 'index.html'), paperPage(p));
}

// ---------------------------------------------------------------- the list of papers on index.html
// One card per exam that opens and closes (closed at first; the menu's links #exam-GATE, #exam-JAM open
// theirs), with a box for each paper: the year, its size, and links to the solutions and the mock test.
const SUBJECT = { MA: 'Mathematics (MA)', MS: 'Mathematical Sciences' };
// exams with a mock test of random questions in their pattern (PATTERN in practice/practice.js)
const RANDOM_MOCK = { GATE: '55 questions, 85 marks', JAM: '60 questions, 100 marks' };
const groups = [...new Set(papers.map(p => p.paper.exam))];
const tile = (p, label) => `                <li${p.mock ? ' class="ep-year-mockp"' : ''}>
                  <a class="ep-year" href="${p.id}/" aria-label="${escHTML(plain(p.title))}">${label}</a>
                  <span class="ep-year-info"><span>${p.count} questions</span> <span>${p.marks} marks</span></span>
                  <a class="ep-year-sol" href="${p.id}/"><i class="fas fa-book-open" aria-hidden="true"></i> Solutions</a>
                  <a class="ep-year-mock" href="practice/?paper=${p.id}&amp;full=1"><i class="fas fa-stopwatch" aria-hidden="true"></i> Mock test</a>
                </li>`;
const list = groups.map(exam => {
  const all = papers.filter(p => p.paper.exam === exam).map(p => p.paper);
  const ps = all.filter(p => !p.mock), mocks = all.filter(p => p.mock);   // past papers; practice papers written for the site
  const years = ps.map(p => p.year);
  const codes = [...new Set(all.map(p => p.code))];
  const same = p => ps.filter(x => x.year === p.year).length > 1;   // two papers in a year with different codes
  const span = Math.min(...years) === Math.max(...years) ? `${years[0]}` : `${Math.min(...years)}–${Math.max(...years)}`;
  const meta = [ps.length ? `${plural(ps.length, 'paper')} · ${span}` : '', mocks.length ? plural(mocks.length, 'practice paper') : '']
    .filter(Boolean).join(' · ');
  return `
            <details class="ep-exam" id="exam-${exam}" data-exam="${exam}">
              <summary>
                <h2 class="ep-exam-name">${escHTML(EXAMS[exam] || exam)} <small>${codes.map(c => SUBJECT[c] || c).join(', ')}</small></h2>
                <span class="ep-exam-meta">${meta}</span>
                <i class="fas fa-chevron-down ep-exam-chev" aria-hidden="true"></i>
              </summary>
              <ul class="ep-years">
${RANDOM_MOCK[exam] ? `                <li class="ep-year-rand">
                  <a class="ep-year" href="practice/?random=${exam.toLowerCase()}"><i class="fas fa-shuffle" aria-hidden="true"></i> Random questions</a>
                  <span class="ep-year-info"><span>${RANDOM_MOCK[exam].replace(', ', '</span><span>')}</span></span>
                  <a class="ep-year-mock" href="practice/?random=${exam.toLowerCase()}"><i class="fas fa-stopwatch" aria-hidden="true"></i> Random mock test</a>
                </li>
` : ''}${ps.map(p => tile(p, `${p.year}${p.session ? ` <small>${escHTML(p.session)}</small>` : same(p) ? ` <small>${escHTML(p.code)}</small>` : ''}`)).join('\n')}${mocks.length ? `
                <li class="ep-years-head"><b>Practice papers</b></li>
${mocks.map(p => tile(p, `Mock ${p.mock}`)).join('\n')}` : ''}
              </ul>
            </details>`;
}).join('\n');
const hubPath = join(HERE, 'index.html');
const hub = readFileSync(hubPath, 'utf8');
const m = hub.match(/(<!-- papers -->)[\s\S]*?(\s*<!-- \/papers -->)/);
if (!m) { console.error('index.html: the markers <!-- papers --> and <!-- /papers --> are missing, so the list of papers was not updated'); process.exit(1); }
writeFileSync(hubPath, hub.replace(m[0], `${m[1]}${list}${m[2]}`)
  .replace(/exam-papers\.css(\?v=[0-9a-f]+)?"/, `exam-papers.css?v=${version('exam-papers.css')}"`)
  .replace(/"offline\.js(\?v=[0-9a-f]+)?"/, `"offline.js?v=${version('offline.js')}"`));

// the practice and progress pages: their style sheet and script with a version, so that browsers fetch the
// new ones when they change
for (const [dir, script] of [['practice', 'practice.js'], ['progress', 'progress.js']]) {
  const f = join(HERE, dir, 'index.html');
  writeFileSync(f, readFileSync(f, 'utf8')
    .replace(/"\.\.\/exam-papers\.css(\?v=[0-9a-f]+)?"/, `"../exam-papers.css?v=${version('exam-papers.css')}"`)
    .replace(new RegExp(`src="${script.replace('.', '\\.')}(\\?v=[0-9a-f]+)?"`), `src="${script}?v=${version(`${dir}/${script}`)}"`));
}

console.log(`Wrote questions.json, index.html and ${papers.map(p => `${p.paper.id}/index.html`).join(', ')}.`);
console.log('New page? Rerun automateSiteMap.py and update_static.py.');
