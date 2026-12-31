/*
 * The page of a paper (written by build.mjs). Shows one question at a time, with the list of questions
 * beside it (on a phone, behind the button between the arrows), or all the questions on one page (for
 * this visit only). The topic menu narrows the list, and Previous and Next go through that
 * topic only. The address ends in #q14 for question 14, so a question can be linked to. The arrow keys
 * go to the previous and next question.
 * MathJax typesets a question when it is first shown and a solution when it is first opened, so that
 * long formulas are broken to fit the width they are shown at.
 * Each question can be tried once: choose the options (or type the number) and check the answer; the
 * solution then opens, right or wrong. The options come in a new order at each visit (lettered (A), (B), …
 * from the top), so that trying again after a reload means reading them again. When the answer is checked
 * or the solution opened, they slide back to the order of the paper, whose letters the solution, the answer
 * key and the comments use. A solution opened before the answer is checked ends the try. The result is kept
 * with those of the practice page (exam-papers-results), and shown as a tick or a cross in the list.
 * Without this script every question is shown, and the list links to them.
 */
(() => {
  // a copy of the page for use without internet (sw.js)
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/miscellaneous/exam-papers/sw.js').catch(() => { /* not allowed here */ });
  const paper = document.getElementById('ep-paper');
  const done = () => document.documentElement.classList.remove('ep-wait');
  if (!paper) { done(); return; }
  const $ = id => document.getElementById(id);
  const side = $('ep-side'), list = $('ep-list'), bar = $('ep-bar'), pager = $('ep-pager');
  const where = $('ep-where'), topicMenu = $('ep-topic'), about = $('ep-about');
  const viewBtns = [...paper.querySelectorAll('[data-act="view"]')], solBtns = [...paper.querySelectorAll('[data-act="sols"]')];
  const main = $('ep-main'), key = $('key');
  const cards = [...paper.querySelectorAll('.ep-qcard')];
  const sections = [...paper.querySelectorAll('.ep-section')];
  const links = [...list.querySelectorAll('a[data-id]')];
  const groups = [...list.querySelectorAll('.ep-list-group')];
  const sols = [...paper.querySelectorAll('.ep-sol')];
  const isCard = id => cards.some(c => c.id === id);

  let view = 'one', topic = '', cur = cards[0].id;
  // the page always opens one question at a time; "all on one page" lasts for this visit only
  try { localStorage.removeItem('exam-papers-view'); } catch { /* private window */ }
  const fromHash = () => { const id = decodeURIComponent(location.hash.slice(1)); return id === 'key' || isCard(id) ? id : null; };
  cur = fromHash() || cur;

  // your results (here and on the practice page): a tick or a cross beside the question
  const RESULTS = 'exam-papers-results';
  let record = {};
  try { record = JSON.parse(localStorage.getItem(RESULTS)) || {}; } catch { record = {}; }
  links.forEach(a => { const r = record[`${paper.dataset.paper}-${a.dataset.id}`]; if (r === 0 || r === 1) a.dataset.res = r; });
  function remember(card, right) {
    record[`${paper.dataset.paper}-${card.id}`] = right ? 1 : 0;
    try { localStorage.setItem(RESULTS, JSON.stringify(record)); } catch { /* private window */ }
    const a = links.find(x => x.dataset.id === card.id);
    if (a) a.dataset.res = right ? 1 : 0;
  }

  // stars: questions to come back to, kept in this browser (with those starred on the practice page) and
  // listed on the progress page
  const STARS = 'exam-papers-stars';
  const readStars = () => { try { return JSON.parse(localStorage.getItem(STARS)) || {}; } catch { return {}; } };
  const starId = card => `${paper.dataset.paper}-${card.id}`;
  function paintStar(card, on) {
    const b = card.querySelector('[data-star]');
    if (!b) return;
    b.hidden = false;
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Starred (see your progress page). Click to remove the star.' : 'Star this question to come back to it';
    b.firstElementChild.className = `${on ? 'fas' : 'far'} fa-star`;
  }
  function toggleStar(card) {
    const st = readStars(), id = starId(card);
    if (id in st) delete st[id]; else st[id] = Date.now();
    try { localStorage.setItem(STARS, JSON.stringify(st)); } catch { /* private window */ }
    paintStar(card, id in st);
  }
  { const st = readStars(); cards.forEach(card => paintStar(card, starId(card) in st)); }

  // ---------------------------------------------------------------- trying a question
  const HELP = {
    mcq: 'Choose one option, then check your answer.',
    msq: 'One or more options are correct: choose all of them, then check your answer.',
    nat: 'Type a number (such as 3, −2, 0.75 or 3/4), then check your answer.',
  };
  // "-2", "0.75", "3/4", "−1.5" → number; '' → null; anything else → NaN
  function parseNum(text) {
    const t = String(text).trim().replace(/[−–]/g, '-').replace(/\s+/g, '');
    if (!t) return null;
    const m = t.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\/(\d+\.?\d*|\.\d+)$/);
    if (m) { const d = parseFloat(m[2]); return d ? parseFloat(m[1]) / d : NaN; }
    return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(t) ? parseFloat(t) : NaN;
  }
  const marksText = n => `${n} mark${n === 1 ? '' : 's'}`;
  const verdict = (card, kind, html) => {
    const v = card.querySelector('.ep-verdict');
    if (kind) v.dataset.kind = kind; else delete v.dataset.kind;
    v.innerHTML = html;
  };

  // the options of a card in a random order, lettered (or numbered, in CSIR NET) from the top
  const LETTERS = [...(paper.dataset.letters || 'ABCD')];
  const reletter = (box, opts) => opts.forEach((o, i) => { o.querySelector('.ep-letter').textContent = `(${LETTERS[i]})`; box.append(o); });
  function shuffleOptions(card) {
    const box = card.querySelector('.ep-opts');
    if (!box) return;
    const opts = [...box.querySelectorAll('.ep-opt')];
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    reletter(box, opts);
  }
  // back to the order of the paper, whose letters the solution, the answer key and the comments use. The
  // options slide to their places, so that one can see where the chosen one went.
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  function paperOrder(card) {
    const box = card.querySelector('.ep-opts');
    if (!box) return;
    const opts = [...box.querySelectorAll('.ep-opt')], k = o => Number(o.querySelector('input').value);
    if (opts.every((o, i) => k(o) === i)) return;
    const before = new Map(opts.map(o => [o, o.getBoundingClientRect().top]));
    reletter(box, opts.sort((a, b) => k(a) - k(b)));
    if (still.matches || card.hidden) return;
    opts.forEach(o => {
      const dy = before.get(o) - o.getBoundingClientRect().top;
      if (dy) o.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2, .7, .3, 1)' });
    });
  }
  // the try is over: no more changes, and the solution opens
  function close(card) {
    card.dataset.tried = '1';
    card.querySelectorAll('.ep-opts input, .ep-nat input').forEach(i => { i.disabled = true; });
    card.querySelector('[data-check]').hidden = true;
  }

  function check(card) {
    const type = card.dataset.type, marks = Number(card.dataset.marks), ans = card.dataset.answer;
    const sol = card.querySelector('.ep-sol');
    // the official key gives everyone the marks: there is no answer to check against
    if (ans === 'mta') {
      paperOrder(card);
      close(card);
      verdict(card, 'info', '<i class="fas fa-circle-info"></i> The official key gives every candidate the marks for this question (marks to all).');
      sol.open = true;
      return;
    }
    let right;
    if (type === 'nat') {
      const input = card.querySelector('.ep-nat input'), x = parseNum(input.value);
      if (x == null) { verdict(card, 'info', 'Type a number first.'); input.focus(); return; }
      if (Number.isNaN(x)) { verdict(card, 'err', 'This is not a number. Type, for example, 3, −2, 0.75 or 3/4.'); input.focus(); return; }
      // a value, a range lo:hi, or several of these joined by | when the official key accepts any of them
      right = ans.split('|').some(a => {
        if (a.includes(':')) { const [lo, hi] = a.split(':').map(Number); return x >= lo - 1e-12 && x <= hi + 1e-12; }
        const v = Number(a); return Math.abs(x - v) <= 1e-9 * Math.max(1, Math.abs(v));
      });
      input.dataset.mark = right ? 'right' : 'wrong';
    } else {
      const inputs = [...card.querySelectorAll('.ep-opts input')];
      const chosen = inputs.filter(i => i.checked).map(i => Number(i.value));
      if (!chosen.length) { verdict(card, 'info', type === 'mcq' ? 'Choose an option first.' : 'Choose one or more options first.'); return; }
      const want = ans.split(',').map(Number);
      right = type === 'mcq' ? want.includes(chosen[0]) : chosen.length === want.length && chosen.every(k => want.includes(k));
      inputs.forEach(i => { if (i.checked) i.closest('.ep-opt').dataset.mark = want.includes(Number(i.value)) ? 'right' : 'wrong'; });
      paperOrder(card);
    }
    close(card);
    if (right) verdict(card, 'ok', `<i class="fas fa-circle-check"></i> Right: +${marksText(marks)}.`);
    else {
      const loss = card.dataset.loss ? ` In the exam this costs ${card.dataset.loss === '1/3' ? '1/3 mark' : `${card.dataset.loss} marks`}.` : '';
      verdict(card, 'err', `<i class="fas fa-circle-xmark"></i> Not right.${loss}`);
    }
    remember(card, right);
    sol.open = true;
  }

  // a solution opened before the answer is checked: the options go back to the order of the paper, and the
  // try is over until the page is loaded again
  function peeked(card) {
    if (card.dataset.tried) return;
    paperOrder(card);
    close(card);
    verdict(card, 'info', '<i class="fas fa-eye"></i> The solution is open, so this try is not marked. Load the page again to try the question afresh.');
  }

  cards.forEach(card => {
    shuffleOptions(card);
    card.querySelector('.ep-try').hidden = false;
    verdict(card, '', HELP[card.dataset.type]);
  });

  // ---------------------------------------------------------------- MathJax: typeset what is shown, once
  let queue = Promise.resolve();
  async function mathjax() {
    for (let i = 0; i < 150 && !(window.MathJax && window.MathJax.typesetPromise); i++) await new Promise(r => setTimeout(r, 100));
    const mj = window.MathJax;
    if (!mj || !mj.typesetPromise) return null;
    await mj.startup.promise;
    return mj;
  }
  function typesetShown(root = document) {
    const els = [...root.querySelectorAll('.tl-lead, .ep-q, .ep-opts, .ep-solution')]
      .filter(e => !e.dataset.mj && !e.closest('[hidden], details:not([open])'));
    if (!els.length) return;
    els.forEach(e => { e.dataset.mj = '1'; });
    queue = queue.then(mathjax).then(mj => mj && mj.typesetPromise(els)).catch(() => { /* leave the TeX as text */ });
  }

  // ---------------------------------------------------------------- showing
  const order = () => (topic ? cards.filter(c => c.dataset.topic === topic).map(c => c.id) : [...cards.map(c => c.id), 'key']);
  const label = id => (id === 'key' ? 'Answer key' : `Q.${id.slice(1)}`);
  const caret = ' <i class="fas fa-caret-down ep-caret" aria-hidden="true"></i>';

  function render() {
    paper.dataset.view = view;
    const one = view === 'one';
    cards.forEach(c => { c.hidden = one ? c.id !== cur : Boolean(topic) && c.dataset.topic !== topic; });
    key.hidden = one ? cur !== 'key' : Boolean(topic);
    sections.forEach(s => { s.hidden = !s.querySelector('.ep-qcard:not([hidden])'); });
    links.forEach(a => {
      a.hidden = Boolean(topic) && (a.dataset.id === 'key' || a.dataset.topic !== topic);
      if (one && a.dataset.id === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    groups.forEach(g => { g.hidden = !g.querySelector('a:not([hidden])'); });

    const seq = order(), i = seq.indexOf(cur), n = topic ? seq.length : seq.length - 1;
    const prev = i > 0 ? seq[i - 1] : null, next = i >= 0 && i < seq.length - 1 ? seq[i + 1] : null;
    const topicName = topic ? topicMenu.selectedOptions[0].textContent.replace(/\s*\(\d+\)$/, '') : '';
    where.innerHTML = one
      ? (cur === 'key' ? '<b>Answer key</b>' : `<b>${label(cur)}</b><span class="ep-count"> · ${i + 1} of ${n}${topic ? ` in ${topicName}` : ''}</span>`) + caret
      : `Go to a question${caret}`;
    paper.querySelectorAll('[data-go="prev"]').forEach(b => { b.disabled = !prev; b.dataset.to = prev || ''; });
    paper.querySelectorAll('[data-go="next"]').forEach(b => { b.disabled = !next; b.dataset.to = next || ''; });
    pager.hidden = !one;
    const [pb, nb] = pager.querySelectorAll('button');
    pb.innerHTML = prev ? `<i class="fas fa-arrow-left"></i> ${label(prev)}` : '<i class="fas fa-arrow-left"></i> Previous';
    nb.innerHTML = next ? `${label(next)} <i class="fas fa-arrow-right"></i>` : 'Next <i class="fas fa-arrow-right"></i>';
    pb.hidden = !prev;
    nb.hidden = !next;
    viewBtns.forEach(b => { b.innerHTML = one ? '<i class="fas fa-list"></i> All questions on one page' : '<i class="far fa-square"></i> One question at a time'; });
    solLabels();

    // keep the current question in sight in the list
    const a = one && links.find(x => x.dataset.id === cur);
    if (a && list.scrollHeight > list.clientHeight) {
      const top = a.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top + a.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top - list.clientHeight / 3;
    }
    typesetShown(document);
    document.dispatchEvent(new CustomEvent('ep-shown', { detail: { id: cur, view } }));   // for comments.js
  }

  // the height of the site's fixed header: the bar sticks under it
  let headerH = 60;
  function measureHeader() {
    const h = document.querySelector('.sl-header');
    headerH = h && getComputedStyle(h).position === 'fixed' ? h.offsetHeight : 0;
    paper.style.setProperty('--ep-top', `${headerH}px`);
  }

  // bring the top of the question into view if it is above the screen (or always, with force)
  function toTop(force = false) {
    const y = paper.getBoundingClientRect().top + window.scrollY - headerH;
    if (force || window.scrollY > y + 2) window.scrollTo(0, Math.max(0, y));
  }

  function solLabels() {
    const open = sols.every(d => d.open);
    solBtns.forEach(b => { b.innerHTML = open ? '<i class="fas fa-eye-slash"></i> Hide all solutions' : '<i class="fas fa-eye"></i> Show all solutions'; });
  }

  // on a phone the list drops down under the bar, wherever the bar is on the screen
  const narrow = window.matchMedia('(max-width: 1023.98px)');
  function placeList() {
    if (!side.hasAttribute('data-open') || !narrow.matches) { side.style.top = side.style.maxHeight = ''; return; }
    const b = bar.getBoundingClientRect().bottom;
    side.style.top = `${Math.round(b + 4)}px`;
    side.style.maxHeight = `${Math.round(window.innerHeight - b - 16)}px`;
  }
  function openList() {
    side.setAttribute('data-open', '');
    where.setAttribute('aria-expanded', 'true');
    placeList();
    const a = links.find(x => x.dataset.id === cur);
    if (a && narrow.matches) side.scrollTop = Math.max(0, a.offsetTop - side.clientHeight / 2);
  }
  function closeList() { side.removeAttribute('data-open'); where.setAttribute('aria-expanded', 'false'); placeList(); }

  function go(id, { scroll = true } = {}) {
    if (!id || (id !== 'key' && !isCard(id))) return;
    if (topic && (id === 'key' || $(id).dataset.topic !== topic)) { topic = ''; topicMenu.value = ''; }
    cur = id;
    closeList();
    render();
    if (view === 'one') { if (scroll) toTop(); } else if (scroll) $(id).scrollIntoView();
    history.replaceState(null, '', `#${id}`);
  }

  // ---------------------------------------------------------------- wiring
  paper.addEventListener('click', e => {
    const tryBtn = e.target.closest('[data-check]');
    if (tryBtn) { check(tryBtn.closest('.ep-qcard')); return; }
    const star = e.target.closest('[data-star]');
    if (star) { toggleStar(star.closest('.ep-qcard')); return; }
    const step = e.target.closest('[data-go]');
    if (step && step.dataset.to) { go(step.dataset.to); return; }
    const a = e.target.closest('a[href^="#"]');
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      const id = a.getAttribute('href').slice(1);
      if (id === 'key' || isCard(id)) { e.preventDefault(); go(id); }
    }
  });
  where.addEventListener('click', () => { if (side.hasAttribute('data-open')) closeList(); else openList(); });
  // a tap outside the open list, or Escape, closes it
  document.addEventListener('click', e => {
    if (side.hasAttribute('data-open') && !side.contains(e.target) && !where.contains(e.target)) closeList();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && side.hasAttribute('data-open')) { closeList(); where.focus(); }
  });
  window.addEventListener('scroll', placeList, { passive: true });
  window.addEventListener('resize', () => { measureHeader(); placeList(); });
  topicMenu.addEventListener('change', () => {
    topic = topicMenu.value;
    if (topic && (cur === 'key' || $(cur).dataset.topic !== topic)) cur = order()[0];
    if (!topic && view === 'one') closeList();
    render();
    if (view === 'one') toTop();
    history.replaceState(null, '', `#${cur}`);
  });
  viewBtns.forEach(b => b.addEventListener('click', () => {
    view = view === 'one' ? 'all' : 'one';
    closeList();
    render();
    if (view === 'all') $(cur).scrollIntoView(); else toTop();
  }));
  solBtns.forEach(b => b.addEventListener('click', () => {
    const open = !sols.every(d => d.open);
    sols.forEach(d => { d.open = open; });
    closeList();
    render();
  }));
  // on a phone the introduction is cut to three lines, with a button for the rest
  if (about) {
    about.dataset.clamp = '';
    if (about.scrollHeight > about.clientHeight + 2) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'ep-more';
      more.textContent = 'More about this paper';
      more.addEventListener('click', () => { delete about.dataset.clamp; more.remove(); });
      about.after(more);
    } else delete about.dataset.clamp;
  }
  paper.addEventListener('toggle', e => {
    if (!e.target.matches || !e.target.matches('.ep-sol')) return;
    solLabels();
    if (e.target.open) { peeked(e.target.closest('.ep-qcard')); typesetShown(e.target); }
  }, true);
  paper.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.matches('.ep-nat input')) return;
    e.preventDefault();
    if (!e.target.disabled) check(e.target.closest('.ep-qcard'));
  });
  window.addEventListener('hashchange', () => { const id = fromHash(); if (id) go(id); });
  document.addEventListener('keydown', e => {
    if (view !== 'one' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.target.closest && e.target.closest('input, select, textarea, [contenteditable], mjx-container')) return;
    const b = paper.querySelector(`.ep-bar [data-go="${e.key === 'ArrowLeft' ? 'prev' : 'next'}"]`);
    if (b && b.dataset.to) { e.preventDefault(); go(b.dataset.to); }
  });

  paper.classList.add('ep-js');
  bar.hidden = false;
  measureHeader();
  render();
  done();
  // A link to a question: show the top of the paper with the question. Until the page has loaded the
  // browser keeps jumping to the linked element itself, so put it back each time, unless the reader has
  // started to scroll.
  if (fromHash()) {
    const place = () => { if (view === 'one') toTop(true); else $(cur).scrollIntoView(); };
    place();
    if (view === 'one' && document.readyState !== 'complete') {
      let reader = false;
      const stop = () => { reader = true; };
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(t => window.addEventListener(t, stop, { once: true, passive: true }));
      const keep = () => { if (!reader) place(); };
      window.addEventListener('scroll', keep, { passive: true });
      window.addEventListener('load', () => { keep(); setTimeout(() => { keep(); window.removeEventListener('scroll', keep); }, 300); }, { once: true });
    }
  }
})();
