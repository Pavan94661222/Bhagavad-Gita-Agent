/* ═══════════════════════════════════════════════════════════════
   Bhagavad Gita Agent — frontend
   Tabs: Today · Seek · Library · Saved · Reflect  (+ Breathe tool)
   ═══════════════════════════════════════════════════════════════ */

const state = {
  config: null,
  stats: null,
  votd: null,
  favorites: [],
  journal: [],
  history: [],
  library: [],
  view: 'today',
  activeMood: null,
  reflectOptions: {}
};

const verseIndex = new Map();

function $(sel) { return document.querySelector(sel); }
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

async function api(path, options = {}) {
  const base = window.__API_BASE__ || '';
  const res = await fetch(base + path, { headers: { 'Content-Type': 'application/json' }, ...options });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.success === false) throw new Error(payload.error || `Request failed (${res.status})`);
  return payload;
}

let toastTimer;
function toast(message, kind = 'info') {
  const el = $('#toast');
  const icon = kind === 'error' ? '⚠️' : kind === 'warn' ? 'ℹ️' : '✅';
  el.textContent = `${icon}  ${message}`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function rememberVerse(verse) {
  if (verse && verse.id) verseIndex.set(verse.id, verse);
  return verse;
}
function getVerse(id) { return verseIndex.get(id); }

/* ── formatting helpers ─────────────────────────────────────── */
function prettyDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
function prettyTime(iso) {
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function shortText(text, max = 90) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}
function verseLabel(verse) {
  return `Chapter ${verse.chapter}, Verse ${verse.verse}`;
}
function moodMeta(key) {
  return (state.config?.moods || []).find(m => m.key === key) || { key, label: key, emoji: '•' };
}

/* ── verse card ─────────────────────────────────────────────── */
function verseCardHTML(verse, opts = {}) {
  rememberVerse(verse);
  const saved = state.favorites.some(f => f.id === verse.id);
  const topics = (verse.topics || []).slice(0, 4).map(t => `<span class="tag">${esc(t)}</span>`).join('');
  const note = opts.note ? `<p class="text-xs text-[#a16207] mb-3"><i class="fa-solid fa-circle-info mr-1"></i>${esc(opts.note)}</p>` : '';

  return `
  <article class="surface verse-card p-6 md:p-8 fade-in">
    ${note}
    <div class="flex items-center justify-between gap-3 flex-wrap mb-5">
      <span class="inline-flex items-center gap-2 bg-[#fff7ec] border border-[#f6e3c4] text-[#92400e] rounded-full px-3 py-1 text-xs font-semibold">
        <i class="fa-solid fa-book-open-reader"></i> ${esc(verseLabel(verse))}
      </span>
      <div class="flex flex-wrap gap-1">${topics}</div>
    </div>

    <p class="sloka-text text-center">${esc(verse.sloka)}</p>
    <p class="text-center text-sm italic text-[#a1846a] mt-3 mb-6">${esc(verse.transliteration)}</p>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="surface-flat p-5">
        <h3 class="text-sm font-semibold text-[#92400e] mb-2 flex items-center gap-2">
          <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-[10px] flex items-center justify-center">EN</span>English
        </h3>
        <p class="text-sm leading-relaxed text-[#4b3621] mb-3">${esc(verse.english.translation)}</p>
        <p class="text-xs leading-relaxed text-[#7a5b3c]">${esc(verse.english.explanation)}</p>
      </div>
      <div class="surface-flat p-5">
        <h3 class="text-sm font-semibold text-[#92400e] mb-2 flex items-center gap-2">
          <span class="w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-[10px] flex items-center justify-center">ಕ</span>ಕನ್ನಡ
        </h3>
        <p class="kn text-sm leading-relaxed text-[#4b3621] mb-3">${esc(verse.kannada.translation)}</p>
        <p class="kn text-xs leading-relaxed text-[#7a5b3c]">${esc(verse.kannada.explanation)}</p>
      </div>
    </div>

    ${verse.action ? `
    <div class="mt-5 rounded-2xl bg-[#fffbeb] border border-[#fde68a] p-4 flex gap-3">
      <i class="fa-solid fa-lightbulb text-amber-500 mt-0.5"></i>
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-wide text-[#a16207]">Try this today</p>
        <p class="text-sm text-[#78350f]">${esc(verse.action)}</p>
      </div>
    </div>` : ''}

    <div class="flex flex-wrap gap-2 mt-6 pt-5 border-t border-[#f1e0c6]">
      <button class="btn btn-ghost" data-act="listen" data-id="${esc(verse.id)}"><i class="fa-solid fa-volume-high"></i> Listen</button>
      <button class="btn btn-ghost ${saved ? 'is-active' : ''}" data-act="fav" data-id="${esc(verse.id)}">
        <i class="fa-${saved ? 'solid' : 'regular'} fa-bookmark"></i> ${saved ? 'Saved' : 'Save'}
      </button>
      <button class="btn btn-ghost" data-act="copy" data-id="${esc(verse.id)}"><i class="fa-regular fa-copy"></i> Copy</button>
      <button class="btn btn-ghost" data-act="share" data-id="${esc(verse.id)}"><i class="fa-brands fa-whatsapp"></i> Share</button>
      <button class="btn btn-ghost" data-act="send" data-id="${esc(verse.id)}"><i class="fa-solid fa-paper-plane"></i> Send to me</button>
      ${opts.removable ? `<button class="btn btn-ghost ml-auto !text-red-600" data-act="unfav" data-id="${esc(verse.id)}"><i class="fa-regular fa-trash-can"></i> Remove</button>` : ''}
    </div>
  </article>`;
}

function libraryCardHTML(verse) {
  rememberVerse(verse);
  const topics = (verse.topics || []).slice(0, 3).map(t => `<span class="tag">${esc(t)}</span>`).join('');
  return `
  <article class="surface p-5 flex flex-col hover:shadow-lg transition cursor-pointer" data-act="open" data-id="${esc(verse.id)}">
    <div class="flex items-center justify-between gap-2 mb-3">
      <span class="text-xs font-semibold text-[#92400e]">${esc(verseLabel(verse))}</span>
      <div class="flex gap-1 flex-wrap justify-end">${topics}</div>
    </div>
    <p class="gita text-[#78350f] mb-3" style="white-space:pre-line">${esc(shortText(verse.sloka, 70))}</p>
    <p class="text-xs text-[#7a5b3c] flex-1">${esc(shortText(verse.english.translation, 120))}</p>
    <span class="text-xs text-amber-700 font-medium mt-4">Read in full <i class="fa-solid fa-arrow-right ml-1"></i></span>
  </article>`;
}

function emptyStateHTML(icon, title, text) {
  return `
  <div class="surface p-10 text-center">
    <div class="w-16 h-16 rounded-full bg-[#fff7ec] flex items-center justify-center mx-auto mb-4">
      <i class="fa-solid ${icon} text-2xl text-amber-500"></i>
    </div>
    <h3 class="font-semibold mb-1">${esc(title)}</h3>
    <p class="text-sm text-[#7a5b3c] max-w-md mx-auto">${esc(text)}</p>
  </div>`;
}

function skeletonCard() {
  return `
  <div class="surface p-8 space-y-4">
    <div class="skeleton h-5 w-40"></div>
    <div class="skeleton h-16 w-3/4 mx-auto"></div>
    <div class="skeleton h-4 w-1/2 mx-auto"></div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="skeleton h-28"></div>
      <div class="skeleton h-28"></div>
    </div>
  </div>`;
}

/* ── rendering ──────────────────────────────────────────────── */
function renderStats() {
  const s = state.stats;
  if (!s) return;
  $('#streakBadge').textContent = s.streak;

  const cards = [
    { icon: 'fa-fire', value: s.streak, label: 'Day streak' },
    { icon: 'fa-book-open', value: s.versesRead, label: 'Verses received' },
    { icon: 'fa-bookmark', value: s.favorites, label: 'Saved verses' },
    { icon: 'fa-pen-fancy', value: s.journalEntries, label: 'Reflections' }
  ];
  $('#statsStrip').innerHTML = cards.map(c => `
    <div class="surface px-4 py-3 flex items-center gap-3">
      <div class="w-9 h-9 rounded-xl bg-[#fff7ec] flex items-center justify-center text-amber-600"><i class="fa-solid ${c.icon}"></i></div>
      <div>
        <div class="text-lg font-semibold leading-none">${c.value}</div>
        <div class="text-[11px] uppercase tracking-wide text-[#a1846a]">${c.label}</div>
      </div>
    </div>`).join('');

  $('#checkinStatus').textContent = s.checkedInToday
    ? `Checked in today ${moodMeta(s.todayMood).emoji}`
    : 'Not checked in yet';
  $('#checkinStatus').className = s.checkedInToday ? 'tag !bg-green-50 !text-green-700 !border-green-200' : 'tag';

  renderMoodChart();
}

function renderMoodChart() {
  const days = state.stats?.last7 || [];
  $('#moodChart').innerHTML = days.map(day => {
    const meta = day.mood ? moodMeta(day.mood) : null;
    const label = new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
    return `
    <div class="flex items-center gap-3">
      <span class="text-xs text-[#a1846a] w-24 shrink-0">${esc(label)}</span>
      <div class="flex-1 h-8 rounded-full bg-[#faf1e4] flex items-center px-3">
        <span class="text-xs ${meta ? 'text-[#78350f]' : 'text-[#c2a68a]'}">
          ${meta ? `${meta.emoji} ${esc(meta.label)}` : 'No check-in'}
        </span>
      </div>
    </div>`;
  }).join('') || '<p class="text-sm text-[#7a5b3c]">No check-ins yet.</p>';
}

function renderMoodChips() {
  $('#moodChips').innerHTML = (state.config?.moods || []).map(m => `
    <button class="chip ${state.activeMood === m.key ? 'active' : ''}" data-act="mood" data-mood="${esc(m.key)}">
      ${m.emoji} ${esc(m.label)}
    </button>`).join('');
}

function renderSeekChips() {
  $('#seekChips').innerHTML = (state.config?.chips || []).map(c => `
    <button class="chip" data-act="seek-chip" data-topic="${esc(c.key)}">${esc(c.label)}</button>`).join('');
}

function renderVotd() {
  if (!state.votd) { $('#votdCard').innerHTML = skeletonCard(); return; }
  $('#votdDate').textContent = prettyDate(`${state.votdDate}T00:00:00`);
  $('#votdCard').innerHTML = verseCardHTML(state.votd);
}

function renderLibrary() {
  const items = state.library;
  $('#libCount').textContent = `${items.length} verse${items.length === 1 ? '' : 's'} shown`;
  $('#libGrid').innerHTML = items.length ? items.map(libraryCardHTML).join('')
    : emptyStateHTML('fa-magnifying-glass', 'No verses matched', 'Try a feeling like "anger", a word like "peace", or a reference like "2.47".');
}

function renderFavorites() {
  $('#savedCount').textContent = state.favorites.length;
  state.favorites.forEach(rememberVerse);
  $('#savedGrid').innerHTML = state.favorites.length
    ? state.favorites.map(v => verseCardHTML(v, { removable: true })).join('')
    : emptyStateHTML('fa-bookmark', 'Nothing saved yet', 'Tap “Save” on any verse to keep it here for the days you need it.');
}

function renderHistory() {
  const items = state.history.slice(0, 12);
  $('#seekHistory').innerHTML = items.length ? items.map(item => {
    rememberVerse(item.data);
    return `
    <button class="surface-flat w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-[#fffaf2] transition" data-act="open" data-id="${esc(item.data.id)}">
      <i class="fa-solid fa-clock-rotate-left text-amber-500"></i>
      <span class="flex-1 min-w-0">
        <span class="block text-sm font-medium truncate">${esc(verseLabel(item.data))} · ${esc(shortText(item.topic || 'Daily Motivation', 40))}</span>
        <span class="block text-xs text-[#a1846a]">${esc(shortText(item.data.english.translation, 80))}</span>
      </span>
      <i class="fa-solid fa-chevron-right text-xs text-[#c2a68a]"></i>
    </button>`;
  }).join('') : '<p class="text-sm text-[#7a5b3c]">No guidance requested yet.</p>';
}

function renderJournal() {
  $('#journalList').innerHTML = state.journal.length ? state.journal.map(entry => `
    <div class="surface p-5 fade-in">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-sm font-semibold">${esc(entry.verseRef || 'General reflection')}</p>
          <p class="text-xs text-[#a1846a]">${esc(prettyTime(entry.timestamp))}${entry.mood ? ` · felt ${esc(moodMeta(entry.mood).label)}` : ''}</p>
        </div>
        <button class="btn btn-ghost btn-sm !text-red-600" data-act="delete-journal" data-id="${esc(entry.id)}"><i class="fa-regular fa-trash-can"></i></button>
      </div>
      <p class="text-sm text-[#4b3621] mt-3 whitespace-pre-line">${esc(entry.text)}</p>
      ${entry.verseId && verseIndex.has(entry.verseId) ? `<button class="btn btn-ghost btn-sm mt-3" data-act="open" data-id="${esc(entry.verseId)}"><i class="fa-solid fa-book-open"></i> Re-read the verse</button>` : ''}
    </div>`).join('')
    : emptyStateHTML('fa-pen-fancy', 'Your journal is empty', 'A single honest line a day builds a record of your own growth.');
}

function renderReflectOptions() {
  const groups = [
    { label: 'Saved verses', items: state.favorites.map(v => ({ verse: v, key: `fav:${v.id}` })) },
    { label: 'Recent guidance', items: state.history.slice(0, 10).map(h => ({ verse: h.data, key: `hist:${h.id}` })) },
    { label: 'Library', items: state.library.map(v => ({ verse: v, key: `lib:${v.id}` })) }
  ];

  state.reflectOptions = {};
  $('#reflectVerse').innerHTML = groups.map(group => {
    if (!group.items.length) return '';
    const options = group.items.map(({ verse, key }) => {
      state.reflectOptions[key] = { verseId: verse.id, verseRef: verseLabel(verse) };
      return `<option value="${esc(key)}">${esc(verseLabel(verse))} — ${esc(shortText(verse.english.translation, 55))}</option>`;
    }).join('');
    return `<optgroup label="${esc(group.label)}">${options}</optgroup>`;
  }).join('');

  const currentMood = state.stats?.todayMood || '';
  $('#reflectMood').innerHTML = `<option value="">Mood (optional)</option>` +
    (state.config?.moods || []).map(m => `<option value="${esc(m.key)}" ${currentMood === m.key ? 'selected' : ''}>${m.emoji} ${esc(m.label)}</option>`).join('');
}

function renderAll() {
  renderStats();
  if (state.view === 'library') renderLibrary();
  if (state.view === 'saved') renderFavorites();
  if (state.view === 'reflect') { renderReflectOptions(); renderJournal(); }
  if (state.view === 'seek') renderHistory();
}

/* ── actions ────────────────────────────────────────────────── */
async function toggleFavorite(verse) {
  const { favorited } = await api('/api/favorites', { method: 'POST', body: JSON.stringify({ verse }) });
  await refreshFavorites();
  toast(favorited ? 'Saved to your collection' : 'Removed from saved');
  renderVotd();
  if (state.view === 'library') renderLibrary();
  if (state.view === 'seek') renderHistory();
}

async function refreshFavorites() {
  state.favorites = (await api('/api/favorites')).data;
  await refreshStats();
}

async function refreshStats() {
  state.stats = (await api('/api/stats')).data;
  renderStats();
}

function speak(verse) {
  if (!('speechSynthesis' in window)) return toast('This browser cannot read text aloud.', 'error');
  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    return toast('Stopped');
  }
  const parts = [
    { text: verse.sloka, lang: 'hi-IN' },
    { text: verse.english.translation, lang: 'en-IN' },
    { text: verse.kannada.translation, lang: 'kn-IN' }
  ];
  parts.forEach(part => {
    const utterance = new SpeechSynthesisUtterance(String(part.text).replace(/\n/g, ' '));
    utterance.lang = part.lang;
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  });
  toast('Reading the verse aloud — Sanskrit, English, then Kannada');
}

async function copyVerse(verse) {
  try {
    await navigator.clipboard.writeText(`${verseLabel(verse)}\n${verse.sloka}\n\nEN: ${verse.english.translation}\nಕನ್ನಡ: ${verse.kannada.translation}`);
    toast('Copied to clipboard');
  } catch {
    toast('Could not copy — please select the text manually.', 'error');
  }
}

function shareVerse(verse) {
  window.open(`https://wa.me/?text=${encodeURIComponent(verse.whatsappMessage)}`, '_blank');
}

async function sendVerse(verse) {
  toast('Sending to your WhatsApp…');
  try {
    const result = await api('/api/send-whatsapp', { method: 'POST', body: JSON.stringify({ message: verse.whatsappMessage }) });
    toast(result.delivered ? 'Sent to your WhatsApp' : 'n8n is not running — message not delivered', result.delivered ? 'info' : 'warn');
  } catch (error) {
    toast(`Delivery failed: ${error.message}`, 'error');
  }
}

function openDetail(id) {
  const verse = getVerse(id);
  if (!verse) return;
  $('#detailTitle').textContent = verseLabel(verse);
  $('#detailBody').innerHTML = verseCardHTML(verse);
  $('#detailModal').classList.remove('hidden');
}

/* ── daily check-in ─────────────────────────────────────────── */
async function checkIn(mood) {
  state.activeMood = mood;
  renderMoodChips();
  try {
    const result = await api('/api/checkin', { method: 'POST', body: JSON.stringify({ mood }) });
    state.stats = result.stats;
    rememberVerse(result.data);
    renderStats();
    $('#checkinResult').innerHTML = `
      ${verseCardHTML(result.data, { note: `Chosen for the feeling: ${moodMeta(mood).emoji} ${moodMeta(mood).label}` })}
      <p class="text-center text-sm mt-4 text-[#7a5b3c]">
        🔥 ${result.stats.streak} day${result.stats.streak === 1 ? '' : 's'} in a row — come back tomorrow to keep it alive.
      </p>`;
    toast(`Checked in — ${result.stats.streak} day streak`);
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* ── AI seek ────────────────────────────────────────────────── */
async function seek(topic) {
  const result = $('#seekResult');
  const button = $('#seekBtn');
  const query = (topic ?? $('#seekInput').value).trim();

  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Seeking…';
  result.innerHTML = skeletonCard();

  try {
    const response = await api('/api/generate-sloka', { method: 'POST', body: JSON.stringify({ topic: query }) });
    rememberVerse(response.data);
    result.innerHTML = verseCardHTML(response.data, {
      note: `Personalised guidance for: “${shortText(query || 'Daily Motivation', 60)}”`
    });
    await Promise.all([loadHistory(), refreshStats()]);
  } catch (error) {
    result.innerHTML = emptyStateHTML('fa-triangle-exclamation', 'The AI service did not respond', error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-dharmachakra"></i> Get Wisdom';
  }
}

/* ── data loading ───────────────────────────────────────────── */
async function loadConfig() { state.config = (await api('/api/config')); }
async function loadVotd() {
  const response = await api('/api/verse-of-the-day');
  state.votd = rememberVerse(response.data);
  state.votdDate = response.date;
}
async function loadLibrary(query = '') {
  const response = await api(`/api/library${query ? `?q=${encodeURIComponent(query)}` : ''}`);
  state.library = response.data;
}
async function loadHistory() { state.history = (await api('/api/history')).data; renderHistory(); }
async function loadJournal() { state.journal = (await api('/api/journal')).data; renderJournal(); }
async function loadFavorites() { state.favorites = (await api('/api/favorites')).data; renderFavorites(); }

/* ── view switching ─────────────────────────────────────────── */
function showView(view) {
  state.view = view;
  document.querySelectorAll('.view').forEach(section => section.classList.add('hidden'));
  $(`#view-${view}`).classList.remove('hidden');
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.view === view));
  renderAll();
}

/* ── breathe tool ───────────────────────────────────────────── */
const breathe = { timer: null, cycles: 0, running: false, step: 0 };
const BREATHE_STEPS = [
  { text: 'Breathe in…', cls: 'in' },
  { text: 'Hold', cls: 'in' },
  { text: 'Breathe out…', cls: 'out' },
  { text: 'Hold', cls: 'out' }
];

function breatheStep() {
  const step = BREATHE_STEPS[breathe.step % BREATHE_STEPS.length];
  const circle = $('#breatheCircle');
  circle.classList.remove('in', 'out');
  circle.classList.add(step.cls);
  $('#breathePhase').textContent = step.text;
  if (breathe.step % BREATHE_STEPS.length === 3) {
    breathe.cycles++;
    $('#breatheCycles').textContent = breathe.cycles;
  }
  breathe.step++;
}

function stopBreathe() {
  clearInterval(breathe.timer);
  breathe.running = false;
  $('#breatheCircle').classList.remove('in', 'out');
  $('#breathePhase').textContent = 'Ready';
  $('#breatheToggle').innerHTML = '<i class="fa-solid fa-play"></i> Begin';
}

function toggleBreathe() {
  if (breathe.running) return stopBreathe();
  breathe.running = true;
  breathe.step = 0;
  $('#breatheToggle').innerHTML = '<i class="fa-solid fa-pause"></i> Pause';
  breatheStep();
  breathe.timer = setInterval(breatheStep, 4000);
}

/* ── event wiring ───────────────────────────────────────────── */
document.addEventListener('click', async event => {
  const trigger = event.target.closest('[data-act]');
  if (!trigger) return;
  const { act, id, mood, topic } = trigger.dataset;

  try {
    if (act === 'open') return openDetail(id);
    if (act === 'mood') return checkIn(mood);
    if (act === 'seek-chip') { $('#seekInput').value = topic; return seek(topic); }
    if (act === 'fav') return toggleFavorite(getVerse(id));
    if (act === 'unfav') {
      await api(`/api/favorites/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshFavorites();
      renderVotd();
      return toast('Removed from saved');
    }
    if (act === 'listen') return speak(getVerse(id));
    if (act === 'copy') return copyVerse(getVerse(id));
    if (act === 'share') return shareVerse(getVerse(id));
    if (act === 'send') return sendVerse(getVerse(id));
    if (act === 'delete-journal') {
      await api(`/api/journal/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await Promise.all([loadJournal(), refreshStats()]);
      return toast('Reflection deleted');
    }
  } catch (error) {
    toast(error.message, 'error');
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => showView(btn.dataset.view)));

  $('#seekBtn').addEventListener('click', () => seek());
  $('#seekInput').addEventListener('keydown', e => { if (e.key === 'Enter') seek(); });

  let libTimer;
  $('#libSearch').addEventListener('input', e => {
    clearTimeout(libTimer);
    libTimer = setTimeout(async () => {
      await loadLibrary(e.target.value.trim().toLowerCase());
      renderLibrary();
    }, 220);
  });

  $('#reflectSave').addEventListener('click', async () => {
    const text = $('#reflectText').value.trim();
    if (!text) return toast('Write a line first — even one sentence counts.', 'warn');
    const chosen = state.reflectOptions[$('#reflectVerse').value];
    try {
      await api('/api/journal', {
        method: 'POST',
        body: JSON.stringify({
          verseId: chosen?.verseId,
          verseRef: chosen?.verseRef,
          mood: $('#reflectMood').value,
          text
        })
      });
      $('#reflectText').value = '';
      await Promise.all([loadJournal(), refreshStats()]);
      toast('Reflection saved');
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  $('#clearHistory').addEventListener('click', async () => {
    if (!state.history.length) return toast('Nothing to clear', 'warn');
    await Promise.all(state.history.map(item => api(`/api/history/${encodeURIComponent(item.id)}`, { method: 'DELETE' })));
    await Promise.all([loadHistory(), refreshStats()]);
    toast('History cleared');
  });

  $('#detailClose').addEventListener('click', () => $('#detailModal').classList.add('hidden'));
  $('#detailModal').addEventListener('click', e => { if (e.target.id === 'detailModal') $('#detailModal').classList.add('hidden'); });

  $('#breatheOpen').addEventListener('click', () => $('#breatheModal').classList.remove('hidden'));
  $('#breatheClose').addEventListener('click', () => { stopBreathe(); $('#breatheModal').classList.add('hidden'); });
  $('#breatheModal').addEventListener('click', e => { if (e.target.id === 'breatheModal') { stopBreathe(); $('#breatheModal').classList.add('hidden'); } });
  $('#breatheToggle').addEventListener('click', toggleBreathe);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      $('#detailModal').classList.add('hidden');
      $('#breatheModal').classList.add('hidden');
      stopBreathe();
    }
  });

  $('#headerDate').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('#votdCard').innerHTML = skeletonCard();
  $('#libGrid').innerHTML = skeletonCard();

  try {
    await loadConfig();
    renderMoodChips();
    renderSeekChips();

    await Promise.all([loadVotd(), loadLibrary(), loadFavorites(), loadJournal(), loadHistory(), refreshStats()]);

    renderVotd();
    renderLibrary();
    renderJournal();
    renderReflectOptions();
    if (state.stats?.checkedInToday) await checkIn(state.stats.todayMood);
  } catch (error) {
    toast(`Could not load: ${error.message}`, 'error');
  }
});
