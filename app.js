(() => {
  const DATA = window.ADHKAR;
  const $ = id => document.getElementById(id);
  const root = document.documentElement, view = $('view');
  const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

  /* ---------- storage (works in memory if storage is blocked) ---------- */
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  // The day turns over at 3am, so evening or sleep adhkar read after midnight keep their count.
  const today = () => {
    const d = new Date(Date.now() - 3 * 3600e3);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };
  let state = load('azkar.state', null);
  const freshDay = () => {
    if (state && state.day === today() && state.done) return false;
    state = { day: today(), done: {} };
    save('azkar.state', state);
    return true;
  };
  freshDay();

  const doneOf = (s, i) => Math.min((state.done[s.id] || {})[i] || 0, s.items[i].n);
  const setDone = (s, i, v) => { (state.done[s.id] ||= {})[i] = v; (state.at ||= {})[s.id] = Date.now(); save('azkar.state', state); };
  const required = s => s.items.filter(x => !x.opt).length;
  const finished = s => s.items.filter((x, i) => !x.opt && doneOf(s, i) >= x.n).length;
  // Sections said several times a day start over when the last tap was over an hour ago (i.e. an earlier prayer).
  const dropStale = () => {
    const old = DATA.filter(s => s.repeat && state.done[s.id] && Date.now() - ((state.at || {})[s.id] || 0) > 3600e3);
    old.forEach(s => delete state.done[s.id]);
    if (old.length) save('azkar.state', state);
    return old.length > 0;
  };

  /* ---------- home ---------- */
  let installEvent = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  function home() {
    delete document.body.dataset.s;
    document.title = $('title').textContent = 'أذكاري';
    $('back').hidden = $('progress').hidden = true;
    const C = 2 * Math.PI * 25;
    view.innerHTML = `<ul class="sections">${DATA.map(s => {
      const f = finished(s), n = required(s), all = f === n;
      return `<li><a class="section" data-s="${s.id}" href="#${s.id}">
        <span class="name"><b>${s.name}</b><small>${all ? (s.repeat ? 'تمت' : 'تمت اليوم') : f ? `${ar(f)} من ${ar(n)}` : n === 2 ? 'ذكران' : `${ar(n)} ذكرًا`}</small></span>
        <svg class="ring" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="25"/>
        ${f ? `<circle class="on" cx="30" cy="30" r="25" stroke-dasharray="${C * f / n} ${C}" transform="rotate(-90 30 30)"/>` : ''}
        <text x="30" y="31">${all ? '✓' : ar(n - f)}</text></svg></a></li>`;
    }).join('')}</ul>
    ${standalone() ? '' : installEvent ? '<button class="install" type="button">ثبّت التطبيق على جهازك</button>'
      : /iPhone|iPad/.test(navigator.userAgent) ? '<p class="hint">للتثبيت: افتح الصفحة في Safari، ثم زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».</p>' : ''}`;
  }

  /* ---------- one section ---------- */
  let current = null;

  // keep pause marks and verse numbers on the same line as the word before them
  const glue = t => t.replace(/ (?=[\u06D6-\u06DD])/g, '\u00A0');
  const body = x => (x.title ? `<h2>${x.title}</h2>` : '') + (x.q
    ? x.q.map(q => (q.b ? `<p class="quran basmala">${q.b}</p>` : '') + `<p class="quran">${glue(q.t)}</p>`).join('')
    : `<p class="dhikr">${x.t}</p>`) + (x.note ? `<p class="note">${x.note}</p>` : '');

  function section(s) {
    if (s.repeat && finished(s) === required(s)) state.done[s.id] = {}; // opened again: next prayer or next exit
    document.body.dataset.s = s.id;
    document.title = $('title').textContent = s.name;
    $('back').hidden = $('progress').hidden = false;
    view.innerHTML = s.items.map((x, i) => `<article class="card" data-i="${i}">${body(x)}
      <div class="foot"><span class="of"></span><button class="count" type="button"></button><button class="undo" type="button">تراجع</button></div>
    </article>`).join('') + `<div class="end" hidden><p>تقبّل الله منك</p><button class="again" type="button">ابدأ من جديد</button></div>`;
    s.items.forEach((_, i) => paint(s, i));
    summary(s);
  }

  function paint(s, i) {
    const x = s.items[i], d = doneOf(s, i), left = x.n - d, el = view.querySelector(`[data-i="${i}"]`);
    el.classList.toggle('done', !left);
    const b = el.querySelector('.count');
    b.textContent = left ? ar(left) : '✓';
    b.setAttribute('aria-label', left ? `متبقي ${ar(left)}، اضغط للعد` : 'تم');
    el.querySelector('.of').textContent = x.n === 1 ? 'مرة واحدة' : `${ar(d)} من ${ar(x.n)}`;
    el.querySelector('.undo').style.visibility = d ? 'visible' : 'hidden';
  }

  function summary(s) {
    const total = required(s), f = finished(s), pct = Math.round(100 * f / total);
    $('progress').firstElementChild.style.width = pct + '%';
    $('progress').setAttribute('aria-valuenow', pct);
    view.querySelector('.end').hidden = f < total;
  }

  const scrollTo = el => el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

  let jump = 0;
  function count(s, i) {
    const x = s.items[i], d = doneOf(s, i);
    if (d >= x.n) return;
    setDone(s, i, d + 1);
    paint(s, i); summary(s);
    const complete = d + 1 === x.n;
    navigator.vibrate?.(complete ? [30, 50, 30] : 12);
    if (!complete) return;
    let next = s.items.findIndex((y, j) => j > i && doneOf(s, j) < y.n);
    if (next < 0) next = s.items.findIndex((y, j) => doneOf(s, j) < y.n);
    $('live').textContent = next < 0 ? 'اكتملت الأذكار' : 'تم، الذكر التالي';
    // Wait a beat so the ✓ is seen, and so a fast extra tap does not land on the next card.
    clearTimeout(jump);
    jump = setTimeout(() => {
      if (current === s) scrollTo(next < 0 ? view.querySelector('.end') : view.querySelector(`[data-i="${next}"]`));
    }, 350);
  }

  /* ---------- events ---------- */
  view.addEventListener('click', e => {
    if (e.target.closest('.install')) { installEvent?.prompt(); installEvent = null; return home(); }
    if (!current) return;
    if (freshDay()) return route();
    if (e.target.closest('.again')) { state.done[current.id] = {}; save('azkar.state', state); section(current); return window.scrollTo(0, 0); }
    const card = e.target.closest('.card');
    if (!card) return;
    const i = +card.dataset.i;
    if (e.target.closest('.undo')) { clearTimeout(jump); setDone(current, i, Math.max(0, doneOf(current, i) - 1)); paint(current, i); return summary(current); }
    count(current, i);
  });

  function route() {
    dropStale();
    current = DATA.find(s => '#' + s.id === location.hash) || null;
    if (!current) { home(); return window.scrollTo(0, 0); }
    section(current);
    const next = current.items.findIndex((x, i) => doneOf(current, i) < x.n);
    if (next > 0) view.querySelector(`[data-i="${next}"]`).scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('hashchange', route);
  $('back').onclick = () => { location.hash = ''; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (freshDay() || dropStale())) route(); });

  let size = load('azkar.size', 1.5);
  const setSize = v => {
    size = Math.min(2.7, Math.max(1.1, Math.round(v * 10) / 10));
    root.style.setProperty('--size', size + 'rem'); save('azkar.size', size);
  };
  setSize(size);
  $('bigger').onclick = () => setSize(size + .2);
  $('smaller').onclick = () => setSize(size - .2);

  const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const tint = () => document.querySelector('meta[name="theme-color"]').content = dark() ? '#0d1a1c' : '#eef2f0';
  $('theme').onclick = () => {
    root.dataset.theme = dark() ? 'light' : 'dark';
    try { localStorage.setItem('azkar.theme', root.dataset.theme); } catch {}
    tint();
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', tint);
  tint();

  /* ---------- install + offline ---------- */
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; if (!current) home(); });
  addEventListener('appinstalled', () => { installEvent = null; if (!current) home(); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(err => console.error('offline setup failed', err));
    navigator.storage?.persist?.();
  }

  route();
})();
