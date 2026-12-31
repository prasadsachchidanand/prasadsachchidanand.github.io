/*
 * The progress page: what this browser keeps of the past papers.
 *   exam-papers-results   { question id: 1 (right) or 0 (wrong) }, the latest attempt at each question, on a
 *                         paper's page (paper.js) or on the practice page (practice.js)
 *   exam-papers-history   [{ at, exam, paper, random, score (marks), total, right, wrong, blank, ms, why }],
 *                         one for each mock test taken (practice.js); older entries have got (thirds of a mark)
 *                         in place of score
 *   exam-papers-stars     { question id: when it was starred } (paper.js, practice.js)
 * Shown: the results topic by topic (all papers, GATE, JAM or CSIR NET), with the weakest topics first in a note; the
 * mock tests, latest first; and the starred questions, paper by paper.
 */
(() => {
  const $ = id => document.getElementById(id);
  const read = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) || empty; } catch { return empty; } };
  const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private window */ } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const marksText = v => (v < 0 ? '−' : '') + (Number.isInteger(v) ? String(Math.abs(v)) : Math.abs(v).toFixed(2).replace(/0$/, ''));
  const scoreOf = m => ('score' in m ? m.score : m.got / 3);
  const clock = ms => {
    const t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60;
    return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
  };
  const day = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const TYPE_NAME = { mcq: 'MCQ', msq: 'MSQ', nat: 'NAT' };
  const EXAM_NAME = { GATE: 'GATE', JAM: 'IIT JAM', NET: 'CSIR NET' };
  const MIN_TRIED = 5;   // a topic is "worth practising" only after this many tries

  let QUESTIONS = [], PAPERS = [], PAPER = {}, TOPICS = [], exam = '';

  // ---------------------------------------------------------------- by topic
  function renderTopics() {
    const record = read('exam-papers-results', {});
    const inExam = q => !exam || PAPER[q.paper].exam === exam;
    const qs = QUESTIONS.filter(inExam);
    const tried = qs.filter(q => q.id in record), right = tried.filter(q => record[q.id] === 1);
    $('pg-sum').innerHTML = tried.length
      ? `You have tried <b>${tried.length}</b> of the ${qs.length} questions${exam ? ` of ${EXAM_NAME[exam]}` : ''} and got <b>${right.length}</b> right (${pct(right.length, tried.length)}%).`
      : `You have not tried any of the ${qs.length} questions${exam ? ` of ${EXAM_NAME[exam]}` : ''} yet. Check an answer on a paper's page, practise, or take a mock test, and your results will show here.`;
    // the practice page takes the past papers of the exam (not the practice papers written for the site)
    const papers = exam ? PAPERS.filter(p => p.exam === exam && !p.mock).map(p => p.id).join(',') : '';
    const practise = t => `../practice/?topics=${t.id}${papers ? `&amp;paper=${papers}` : ''}`;
    const rows = TOPICS.map(t => {
      const all = qs.filter(q => q.topic === t.id), tr = all.filter(q => q.id in record), r = tr.filter(q => record[q.id] === 1).length;
      return { t, n: all.length, tried: tr.length, right: r };
    }).filter(x => x.n);
    const weak = rows.filter(x => x.tried >= MIN_TRIED && pct(x.right, x.tried) < 70)
      .sort((a, b) => a.right / a.tried - b.right / b.tried).slice(0, 3);
    $('pg-weak').hidden = !weak.length;
    $('pg-weak').innerHTML = weak.length
      ? `<i class="fas fa-bullseye" aria-hidden="true"></i> <b>Worth practising:</b> ${weak.map(x =>
        `<a class="tl-link" href="${practise(x.t)}">${esc(x.t.name)}</a> (${x.right} of ${x.tried} right)`).join(', ')}.`
      : '';
    $('pg-topics').innerHTML = rows.map(x => {
      const p = pct(x.right, x.tried);
      return `<div class="pg-topic">
        <span><b>${esc(x.t.name)}</b><small>${x.tried ? `${x.right} of ${x.tried} tried right · ` : 'Not tried yet · '}${plural(x.n, 'question')}</small></span>
        <a class="tl-btn" href="${practise(x.t)}" aria-label="Practise ${esc(x.t.name)}">Practise</a>
        <span class="pg-bar" title="${x.tried ? `${p}% of the questions you tried are right` : 'Not tried yet'}">
          <span class="pg-meter" role="img" aria-label="${x.tried ? `${p}% right` : 'not tried'}"><span style="width: ${p}%"></span></span>
          <span class="pg-pct">${x.tried ? `${p}%` : '–'}</span>
        </span>
      </div>`;
    }).join('');
  }

  // ---------------------------------------------------------------- mock tests
  function renderMocks(asking = false) {
    const h = read('exam-papers-history', []);
    const el = $('pg-mocks');
    if (!h.length) {
      el.innerHTML = `<p class="pg-sum">No mock test yet. Take one: random questions in the pattern of
        <a class="tl-link" href="../practice/?random=gate">GATE</a> or <a class="tl-link" href="../practice/?random=jam">IIT JAM</a>,
        or a whole paper from <a class="tl-link" href="../">the list of papers</a>.</p>`;
      return;
    }
    const name = m => (m.random
      ? `<a class="tl-link" href="../practice/?random=${String(m.exam).toLowerCase()}">Random questions, ${esc(EXAM_NAME[m.exam] || m.exam)} pattern</a>`
      : PAPER[m.paper] ? `<a class="tl-link" href="../${m.paper}/">${esc(PAPER[m.paper].title)}</a>` : esc(m.paper || 'Mock test'));
    // the latest and the best, for each exam
    const lines = Object.keys(EXAM_NAME).map(e => {
      const ms = h.filter(m => m.exam === e);
      if (!ms.length) return '';
      const p = m => pct(scoreOf(m), m.total), last = ms[ms.length - 1], best = Math.max(...ms.map(p));
      const before = ms.length > 1 ? `, the one before ${p(ms[ms.length - 2])}%` : '';
      return `${EXAM_NAME[e]}: ${plural(ms.length, 'mock test')}; the latest ${p(last)}%${before}; your best ${best}%.`;
    }).filter(Boolean);
    el.innerHTML = `<p class="pg-sum">${lines.join('<br>')}</p>
      <div class="pg-table"><table>
        <thead><tr><th scope="col" class="pg-date">Date</th><th scope="col">Test</th><th scope="col">Marks</th><th scope="col">Right</th><th scope="col">Wrong</th><th scope="col">Not answered</th><th scope="col">Time taken</th></tr></thead>
        <tbody>${h.slice().reverse().map(m => {
          const p = pct(scoreOf(m), m.total);
          return `<tr><td class="pg-date">${day(m.at)}</td><td class="pg-test"><small class="pg-when">${day(m.at)}</small>${name(m)}${m.name ? ` <small class="tl-muted">· ${esc(m.name)}</small>` : ''}${m.why === 'time' ? ' <small class="tl-muted">(time ran out)</small>' : m.why === 'left' ? ' <small class="tl-muted">(submitted on leaving)</small>' : ''}</td>
            <td><span class="pg-marks"><span>${marksText(scoreOf(m))} / ${m.total}</span><span class="pg-meter" role="img" aria-label="${p}%" title="${p}%"><span style="width: ${Math.max(0, p)}%"></span></span></span></td>
            <td>${m.right}</td><td>${m.wrong}</td><td>${m.blank}</td><td>${clock(m.ms)}</td></tr>`;
        }).join('')}</tbody>
      </table></div>
      <p style="margin: .8rem 0 0;">${asking
        ? `Forget all your mock test results? <button type="button" class="tl-btn" data-forget="yes">Yes, forget them</button> <button type="button" class="tl-btn" data-forget="no">Keep them</button>`
        : '<button type="button" class="pg-linkbtn" data-forget="ask">Forget my mock test results</button>'}</p>`;
  }

  // ---------------------------------------------------------------- starred questions
  const starBtn = (id, on) => `<button type="button" class="ep-star" data-star="${id}" aria-pressed="${on}" aria-label="${on ? 'Remove the star' : 'Star again'}"
    title="${on ? 'Click to remove the star' : 'Click to star it again'}"><i class="${on ? 'fas' : 'far'} fa-star" aria-hidden="true"></i></button>`;
  function renderStars() {
    const st = read('exam-papers-stars', {});
    const qs = QUESTIONS.filter(q => q.id in st);
    $('pg-stars-go').hidden = !qs.length;
    if (!qs.length) {
      $('pg-stars').innerHTML = '<p class="pg-sum">No starred questions yet. The star <i class="far fa-star" aria-hidden="true"></i> beside a question, on a paper\'s page or while practising, keeps it here to come back to.</p>';
      return;
    }
    $('pg-stars').innerHTML = `<p class="pg-sum">${plural(qs.length, 'question')}. Practise them together, or open each on its paper's page.</p>`
      + PAPERS.filter(p => qs.some(q => q.paper === p.id)).map(p => `<h3>${esc(p.title)}</h3><ul>${qs.filter(q => q.paper === p.id).sort((a, b) => a.no - b.no).map(q =>
        `<li><a class="tl-link" href="../${p.id}/#q${q.no}">Q.${q.no}</a><small class="tl-muted">${TYPE_NAME[q.type]} · ${plural(q.marks, 'mark')} · ${esc((TOPICS.find(t => t.id === q.topic) || {}).name || '')}</small>${starBtn(q.id, true)}</li>`).join('')}</ul>`).join('');
  }

  // ---------------------------------------------------------------- wiring
  async function load() {
    // a copy of the page for use without internet (../sw.js)
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/miscellaneous/exam-papers/sw.js').catch(() => { /* not allowed here */ });
    let data;
    try {
      const res = await fetch('../questions.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.statusText);
      data = await res.json();
    } catch {
      $('pg-sum').textContent = 'The questions could not be loaded. Reload the page to try again.';
      return;
    }
    QUESTIONS = data.questions;
    PAPERS = data.papers;
    PAPER = Object.fromEntries(PAPERS.map(p => [p.id, p]));
    TOPICS = data.topics.filter(t => QUESTIONS.some(q => q.topic === t.id));
    renderTopics();
    renderMocks();
    renderStars();

    $('pg-exam').addEventListener('click', e => {
      const b = e.target.closest('button[data-exam]');
      if (!b) return;
      exam = b.dataset.exam;
      $('pg-exam').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      renderTopics();
    });
    $('pg-mocks').addEventListener('click', e => {
      const b = e.target.closest('[data-forget]');
      if (!b) return;
      if (b.dataset.forget === 'yes') write('exam-papers-history', []);
      renderMocks(b.dataset.forget === 'ask');
    });
    // a star taken off stays in the list (to put it back) until the page is loaded again
    $('pg-stars').addEventListener('click', e => {
      const b = e.target.closest('[data-star]');
      if (!b) return;
      const st = read('exam-papers-stars', {}), id = b.dataset.star;
      if (id in st) delete st[id]; else st[id] = Date.now();
      write('exam-papers-stars', st);
      b.outerHTML = starBtn(id, id in st);
      $('pg-stars-go').hidden = !Object.keys(st).some(k => PAPER[k.replace(/-q\d+$/, '')]);
    });
    // results changed in another tab
    addEventListener('storage', () => { renderTopics(); renderMocks(); });
  }
  load();
})();
