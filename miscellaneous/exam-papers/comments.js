/*
 * Comments under the questions of a paper page (written by build.mjs), with the comment system of the
 * daily problems: assets/js/comment.js and the Firebase project comment-system-e4f85. Each question has
 * its own thread, problems/<paper>-<question>/comments, for example problems/gate-ma-2021-q49/comments.
 * A reader needs no account: a name and the comment (Markdown and LaTeX) are enough.
 *
 * Nothing is downloaded until the reader opens the comments. Then the Firebase, marked and DOMPurify
 * scripts and comment.js are loaded once, and the comments follow the question on the screen (paper.js
 * sends "ep-shown" each time it shows a question). The comments are shown one question at a time only,
 * not in the "all questions" view and not under the answer key.
 */
(() => {
  const paper = document.getElementById('ep-paper');
  const box = document.getElementById('ep-comments');
  if (!paper || !box) return;
  const $ = id => document.getElementById(id);
  const openBtn = $('ep-comments-open'), body = $('ep-comments-body'), msg = $('ep-comments-msg'), which = $('ep-comments-q');

  // the same scripts and versions as the daily problem page
  const SCRIPTS = [
    { src: 'https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js' },
    { src: 'https://www.gstatic.com/firebasejs/8.10.1/firebase-firestore.js' },
    { src: 'https://www.gstatic.com/firebasejs/8.10.1/firebase-auth.js' },
    { src: 'https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js',
      integrity: 'sha384-/TQbtLCAerC3jgaim+N78RZSDYV7ryeoBCVqTuzRrFec2akfBkHS7ACQ3PQhvMVi' },
    { src: 'https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js',
      integrity: 'sha384-+VfUPEb0PdtChMwmBcBmykRMDd+v6D/oFmB3rZM/puCMDYcIvF968OimRh4KQY9a' },
    { src: box.dataset.script },
  ];

  const loaded = new Set();
  function load({ src, integrity }) {
    if (loaded.has(src)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      if (integrity) { s.integrity = integrity; s.crossOrigin = 'anonymous'; }
      s.onload = () => { loaded.add(src); resolve(); };
      s.onerror = () => { s.remove(); reject(new Error(src)); };
      document.body.appendChild(s);
    });
  }

  let state = 'closed', cur = null;

  // point comment.js at the thread of question `id` (it reloads the list)
  function showThread(id) {
    if (typeof window.resetReplyForm === 'function') window.resetReplyForm();   // a reply belongs to one thread
    const list = $('commentsList');
    if (list) list.innerHTML = '<p class="ep-comments-wait">Loading comments…</p>';
    document.dispatchEvent(new CustomEvent('problemIdReady', { detail: { problemId: `${paper.dataset.paper}-${id}` } }));
  }

  async function open() {
    if (state !== 'closed') return;
    state = 'loading';
    openBtn.disabled = true;
    openBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Loading comments…';
    msg.textContent = '';
    try {
      for (const s of SCRIPTS) await load(s);   // in order: comment.js needs the others
    } catch {
      state = 'closed';
      openBtn.disabled = false;
      openBtn.innerHTML = '<i class="far fa-comments"></i> Show comments';
      msg.textContent = 'The comments could not be loaded. Please check your connection and try again.';
      return;
    }
    await new Promise(r => setTimeout(r, 0));   // let comment.js finish setting up
    state = 'open';
    openBtn.hidden = true;
    body.hidden = false;
    if (cur) showThread(cur);
  }

  document.addEventListener('ep-shown', e => {
    const { id, view } = e.detail;
    box.hidden = view !== 'one' || id === 'key';
    if (box.hidden) return;
    which.textContent = `Q.${id.slice(1)}`;
    if (id !== cur) {
      cur = id;
      if (state === 'open') showThread(id);
    }
  });

  openBtn.addEventListener('click', open);
})();
