/*
 * "Save for use without internet" on the list of papers. The service worker (sw.js) keeps a copy of what
 * the pages of the past papers load; this asks for all of it at once: every paper's page, the practice and
 * progress pages, questions.json, the files they load, and the parts of MathJax that the papers use (by
 * typesetting a hidden sample of their mathematics). What was saved, and when, is kept in this browser
 * (exam-papers-offline).
 */
(() => {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return;
  navigator.serviceWorker.register('/miscellaneous/exam-papers/sw.js').catch(() => {});
  const box = document.getElementById('ep-offline');
  if (!box) return;
  const $ = id => document.getElementById(id);
  const btn = $('ep-offline-save'), text = $('ep-offline-text');
  const KEY = 'exam-papers-offline';
  const base = new URL('.', location.href);
  const CDN = ['https://cdn.jsdelivr.net/npm/mathjax@', 'https://cdn.jsdelivr.net/npm/@mathjax/', 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/'];
  const FA = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/webfonts/';
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const mb = bytes => `${(bytes / 1048576).toFixed(1)} MB`;
  const day = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const INTRO = text.innerHTML;

  function show() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { saved = null; }
    text.innerHTML = saved
      ? `Saved on this device on ${day(saved.at)}: ${saved.papers} papers with their solutions, practice and your progress page (${mb(saved.bytes)}). They open without internet; with internet, each page you open is brought up to date. Save again to bring them all up to date at once.`
      : INTRO;
    btn.innerHTML = saved ? '<i class="fas fa-rotate"></i> Save again' : '<i class="fas fa-download"></i> Save for use without internet';
  }

  // the service worker must be looking after this page, so that what is fetched is kept
  function controlled() {
    if (navigator.serviceWorker.controller) return Promise.resolve(true);
    return new Promise(ok => {
      const t = setTimeout(() => ok(false), 15000);
      navigator.serviceWorker.addEventListener('controllerchange', () => { clearTimeout(t); ok(true); }, { once: true });
    });
  }

  // the files a page loads: style sheets, scripts, images (the site's own, and MathJax and the icons)
  function assetsOf(html, pageUrl) {
    const doc = new DOMParser().parseFromString(html, 'text/html'), out = [];
    doc.querySelectorAll('link[rel~="stylesheet"][href], link[rel~="icon"][href], script[src], img[src]').forEach(el => {
      const u = new URL(el.getAttribute(el.tagName === 'LINK' ? 'href' : 'src'), pageUrl);
      u.hash = '';
      if (u.origin === location.origin || CDN.some(c => u.href.startsWith(c))) out.push(u.href);
    });
    return out;
  }

  // typeset a sample of the papers' mathematics, so that MathJax fetches (and the service worker keeps) the
  // parts the papers use: its fonts, large brackets, matrices, cases, bold symbols, …
  function mathjaxParts() {
    return new Promise(ok => {
      const sample = document.createElement('div');
      sample.setAttribute('aria-hidden', 'true');
      sample.style.cssText = 'position: absolute; left: -9999px; top: 0; width: 600px;';
      sample.textContent = String.raw`\(\mathbb{R}\mathbb{C}\mathbb{Z}\mathbb{Q}\mathbb{N}\mathbb{F}\ \mathcal{A}\mathcal{B}\mathcal{L}\mathcal{P}\ \mathfrak{g}\mathfrak{p}\ \alpha\beta\gamma\delta\epsilon\varepsilon\theta\lambda\mu\pi\sigma\phi\varphi\omega\Gamma\Delta\Lambda\Sigma\Phi\Omega\ \boldsymbol{\alpha}\mathbf{x}\ \operatorname{tr}\det\ker\sup\inf\ \hat{x}\tilde{x}\bar{x}\overline{z}\dot{x}\vec{v}\ \|x\|\lVert y\rVert\langle x,y\rangle\lfloor x\rfloor\lceil x\rceil\ \le\ge\ne\approx\equiv\sim\cong\subseteq\subsetneq\in\notin\cap\cup\setminus\emptyset\forall\exists\neg\ \to\mapsto\Rightarrow\iff\hookrightarrow\ \infty\partial\nabla\cdots\ldots\vdots\ddots\pm\times\cdot\circ\oplus\otimes\ \dfrac{a}{b}\tfrac12\sqrt{2}\sqrt[3]{x}\binom{n}{k}\ \text{if } x\)
\[ \int_0^1\iint_D\oint_\gamma f\,dz + \sum_{n=1}^{\infty}\prod_{k} a_k + \lim_{x \to 0} \left( \frac{\sin x}{x} \right)^{2} + \left\{ \frac{a}{b} \right\} + \Bigg[ \bigg| \Big\| \]
\[ \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix} \begin{bmatrix} a & b \\ c & d \end{bmatrix} \begin{vmatrix} a & b \\ c & d \end{vmatrix} \quad f(x) = \begin{cases} x^2, & x \ge 0, \\ -x, & x < 0, \end{cases} \quad \begin{aligned} a &= b \\ &= c \end{aligned} \]`;
      document.body.append(sample);
      const done = () => { sample.remove(); ok(); };
      const go = () => window.MathJax.startup.promise.then(() => window.MathJax.typesetPromise([sample])).then(done, done);
      if (window.MathJax && window.MathJax.typesetPromise) { go(); return; }
      window.MathJax = {
        tex: { inlineMath: [['\\(', '\\)']], displayMath: [['\\[', '\\]']] },
        output: { displayOverflow: 'linebreak', linebreaks: { inline: true } },
        startup: { typeset: false },
      };
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/mathjax@4/tex-mml-chtml.js';
      s.async = true;
      s.onload = go;
      s.onerror = done;
      document.head.append(s);
      setTimeout(done, 30000);
    });
  }

  async function save() {
    btn.disabled = true;
    text.textContent = 'Getting ready…';
    if (!(await controlled())) {
      text.textContent = 'This browser did not allow the pages to be saved. Load this page again and try once more.';
      btn.disabled = false;
      return;
    }
    let bytes = 0, done = 0;
    const failed = [];
    // a file, tried three times (a slow connection may drop one)
    const get = async (url, cross) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          if (attempt) await new Promise(ok => { setTimeout(ok, 1500 * attempt); });
          const res = await fetch(url, cross ? { mode: 'cors', credentials: 'omit' } : { cache: 'no-cache' });
          if (!res.ok) throw new Error(`${res.status}`);
          const body = await res.arrayBuffer();
          bytes += body.byteLength;
          done += 1;
          return body;
        } catch (err) { if (attempt === 2) { failed.push({ url, why: String(err && err.message || err) }); done += 1; } }
      }
      return null;
    };
    try {
      const data = JSON.parse(new TextDecoder().decode(await get(new URL('questions.json', base).href)));
      const pages = ['', 'practice/', 'progress/', ...data.papers.map(p => `${p.id}/`)].map(p => new URL(p, base).href);
      const assets = new Set(['regular-400', 'solid-900', 'brands-400'].map(f => `${FA}fa-${f}.woff2`));
      const total = () => pages.length + assets.size + 1;
      for (const url of pages) {
        text.textContent = `Saving the pages: ${done} of ${total()}…`;
        const body = await get(url);
        if (body) assetsOf(new TextDecoder().decode(body), url).forEach(a => assets.add(a));
      }
      for (const url of assets) {
        text.textContent = `Saving the pages: ${done} of ${total()}…`;
        await get(url, !url.startsWith(location.origin));
      }
      text.textContent = 'Saving the mathematics fonts…';
      await mathjaxParts();
      if (failed.length) {
        const names = failed.map(f => decodeURIComponent(f.url.replace(/[?#].*$/, '').replace(/\/$/, '').split('/').pop())).join(', ');
        text.textContent = `${plural(failed.length, 'file')} of ${done} could not be saved: ${names}. Try again in a while.`;
        console.warn('Not saved for use without internet:', failed);
      } else {
        try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), papers: data.papers.length, bytes })); } catch { /* private window */ }
        show();
      }
    } catch {
      text.textContent = 'The pages could not be saved: there seems to be no internet connection. Try again later.';
    }
    btn.disabled = false;
  }

  box.hidden = false;
  show();
  btn.addEventListener('click', save);
})();
