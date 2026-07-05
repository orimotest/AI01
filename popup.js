// Prompt Vault — popup logic
'use strict';

const STORAGE_KEY = 'promptVault';

const RATING_LABEL = { success: '成功', ok: '微妙', fail: '失敗' };

// ---------- storage helpers ----------
async function getStore() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const store = data[STORAGE_KEY] || {};
  store.prompts = store.prompts || [];
  store.projects = store.projects || [];
  store.snippets = store.snippets || [];
  store.settings = store.settings || { theme: 'system' };
  return store;
}
async function setStore(store) {
  await chrome.storage.local.set({ [STORAGE_KEY]: store });
}
function uid() {
  return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}
function detectService(url) {
  if (!url) return '';
  try {
    const host = new URL(url).hostname;
    if (host.includes('chatgpt.com') || host.includes('openai.com')) return 'ChatGPT';
    if (host.includes('gemini.google.com')) return 'Gemini';
    if (host.includes('claude.ai')) return 'Claude';
    if (host.includes('dify')) return 'Dify';
  } catch (e) { /* ignore */ }
  return '';
}

// ---------- state ----------
let state = {
  prompts: [],
  search: '',
  filterService: '',
  filterRating: '',
  editingId: null
};

// ---------- DOM refs ----------
const $ = (id) => document.getElementById(id);
const listEl = $('list');
const emptyEl = $('emptyState');
const countEl = $('count');

// ---------- theme ----------
async function initTheme() {
  const store = await getStore();
  let theme = store.settings.theme || 'system';
  applyTheme(theme);
}
function applyTheme(theme) {
  let effective = theme;
  if (theme === 'system') {
    effective = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', effective);
}
async function toggleTheme() {
  const store = await getStore();
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const next = cur === 'dark' ? 'light' : 'dark';
  store.settings.theme = next;
  await setStore(store);
  applyTheme(next);
}

// ---------- rendering ----------
function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function matchesFilters(p) {
  if (state.filterService && p.service !== state.filterService) return false;
  if (state.filterRating) {
    if (state.filterRating === 'favorite') { if (!p.favorite) return false; }
    else if (p.rating !== state.filterRating) return false;
  }
  if (state.search) {
    const q = state.search.toLowerCase();
    const hay = [p.title, p.body, p.memo, p.purpose, p.service, (p.tags || []).join(' ')]
      .join(' ').toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function formatDate(iso) {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')}`;
  } catch (e) { return ''; }
}

function render() {
  const items = state.prompts.filter(matchesFilters);
  countEl.textContent = `${items.length} 件`;
  listEl.innerHTML = '';

  if (state.prompts.length === 0) {
    emptyEl.classList.remove('hidden');
    listEl.classList.add('hidden');
    return;
  }
  emptyEl.classList.add('hidden');
  listEl.classList.remove('hidden');

  if (items.length === 0) {
    const div = document.createElement('div');
    div.className = 'empty';
    div.innerHTML = '<p class="empty-sub">条件に一致するプロンプトはありません。</p>';
    listEl.appendChild(div);
    return;
  }

  for (const p of items) {
    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.id = p.id;

    const tags = (p.tags || []).slice(0, 4).map(t => `<span class="tag">#${escapeHtml(t)}</span>`).join(' ');
    const ratingBadge = p.rating
      ? `<span class="badge rating-${p.rating}">${RATING_LABEL[p.rating] || ''}</span>` : '';
    const serviceBadge = p.service ? `<span class="badge service">${escapeHtml(p.service)}</span>` : '';
    const fav = p.favorite
      ? '<svg class="card-fav" viewBox="0 0 24 24" width="16" height="16"><path d="M12 3l2.6 5.3 5.8.9-4.2 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.6 9.7l5.8-.9z" fill="currentColor"/></svg>'
      : '';

    card.innerHTML = `
      <div class="card-top">
        <div class="card-title">${escapeHtml(p.title || '無題のプロンプト')}</div>
        ${fav}
      </div>
      <div class="card-body">${escapeHtml(p.body)}</div>
      <div class="card-meta">
        ${serviceBadge}${ratingBadge}
        <span class="badge">${formatDate(p.updatedAt || p.createdAt)}</span>
        ${tags}
      </div>
      <div class="card-actions">
        <button class="mini-btn accent" data-act="copy">コピー</button>
        <button class="mini-btn" data-act="insert">入力欄へ挿入</button>
        <button class="mini-btn" data-act="edit">編集</button>
      </div>`;

    // card click (not on buttons) -> edit
    card.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) { openEditor(p.id); return; }
      e.stopPropagation();
      const act = btn.dataset.act;
      if (act === 'copy') copyPrompt(p);
      else if (act === 'insert') insertPrompt(p);
      else if (act === 'edit') openEditor(p.id);
    });

    listEl.appendChild(card);
  }
}

// ---------- actions ----------
async function copyPrompt(p) {
  try {
    await navigator.clipboard.writeText(p.body || '');
    toast('コピーしました');
  } catch (e) {
    // fallback
    const ta = document.createElement('textarea');
    ta.value = p.body || '';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast('コピーしました');
  }
}

async function insertPrompt(p) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) { toast('アクティブなタブがありません'); return; }
  const supported = /chatgpt\.com|openai\.com|gemini\.google\.com|claude\.ai/.test(tab.url || '');
  if (!supported) { toast('対応サイト(ChatGPT/Gemini/Claude)で使えます'); return; }
  chrome.tabs.sendMessage(tab.id, { type: 'pv-insert-prompt', text: p.body || '' }, (resp) => {
    if (chrome.runtime.lastError || !resp) { toast('挿入に失敗（ページを再読込してみてください）'); return; }
    if (resp.ok) { toast('入力欄へ挿入しました'); window.close(); }
    else if (!resp.found) toast('入力欄が見つかりませんでした');
    else toast('挿入に失敗しました');
  });
}

// ---------- editor ----------
function openEditor(id) {
  state.editingId = id || null;
  const isEdit = !!id;
  $('editorTitle').textContent = isEdit ? 'プロンプトを編集' : 'プロンプトを保存';
  $('editorDelete').classList.toggle('hidden', !isEdit);

  let p = { title:'', body:'', service:'', rating:'', purpose:'', tags:[], memo:'', result:'', favorite:false };
  if (isEdit) p = state.prompts.find(x => x.id === id) || p;

  $('fTitle').value = p.title || '';
  $('fBody').value = p.body || '';
  $('fService').value = p.service || '';
  $('fRating').value = p.rating || '';
  $('fPurpose').value = p.purpose || '';
  $('fTags').value = (p.tags || []).join(', ');
  $('fMemo').value = p.memo || '';
  $('fResult').value = p.result || '';
  $('fFavorite').checked = !!p.favorite;

  $('editor').classList.remove('hidden');
  setTimeout(() => $('fTitle').focus(), 50);
}
function closeEditor() {
  $('editor').classList.add('hidden');
  state.editingId = null;
}
async function saveEditor() {
  const body = $('fBody').value.trim();
  if (!body) { toast('本文を入力してください'); $('fBody').focus(); return; }

  const store = await getStore();
  const now = new Date().toISOString();
  const tags = $('fTags').value.split(',').map(s => s.trim()).filter(Boolean);

  const fields = {
    title: $('fTitle').value.trim() || body.slice(0, 40),
    body,
    service: $('fService').value,
    rating: $('fRating').value,
    purpose: $('fPurpose').value.trim(),
    tags,
    memo: $('fMemo').value.trim(),
    result: $('fResult').value.trim(),
    favorite: $('fFavorite').checked,
    updatedAt: now
  };

  const wasEdit = !!state.editingId;
  if (state.editingId) {
    const idx = store.prompts.findIndex(x => x.id === state.editingId);
    if (idx >= 0) store.prompts[idx] = Object.assign(store.prompts[idx], fields);
  } else {
    // auto-record service from active tab if not chosen
    let service = fields.service;
    if (!service) {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        service = detectService(tab && tab.url);
        fields.service = service;
        var sourceUrl = (tab && tab.url) || '';
      } catch (e) { /* ignore */ }
    }
    store.prompts.unshift({
      id: uid(),
      variables: [], versions: [], aiCompat: {}, projectId: '',
      sourceUrl: typeof sourceUrl !== 'undefined' ? sourceUrl : '',
      createdAt: now,
      ...fields
    });
  }
  await setStore(store);
  state.prompts = store.prompts;
  closeEditor();
  render();
  toast(wasEdit ? '更新しました' : '保存しました');
}
async function deleteEditor() {
  if (!state.editingId) return;
  if (!confirm('このプロンプトを削除しますか？')) return;
  const store = await getStore();
  store.prompts = store.prompts.filter(x => x.id !== state.editingId);
  await setStore(store);
  state.prompts = store.prompts;
  closeEditor();
  render();
  toast('削除しました');
}

// ---------- export / import ----------
function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
async function exportJson() {
  const store = await getStore();
  download(`prompt-vault_${stamp()}.json`, JSON.stringify(store, null, 2), 'application/json');
  toast('JSON をエクスポートしました');
  closeMenu();
}
async function exportMarkdown() {
  const store = await getStore();
  let md = `# Prompt Vault エクスポート\n\n> ${new Date().toLocaleString('ja-JP')} 時点 / ${store.prompts.length} 件\n\n`;
  for (const p of store.prompts) {
    md += `## ${p.title || '無題'}\n\n`;
    const meta = [];
    if (p.service) meta.push(`**AI**: ${p.service}`);
    if (p.rating) meta.push(`**評価**: ${RATING_LABEL[p.rating] || p.rating}`);
    if (p.purpose) meta.push(`**用途**: ${p.purpose}`);
    if (p.favorite) meta.push('★お気に入り');
    if ((p.tags || []).length) meta.push(`**タグ**: ${p.tags.map(t => '#' + t).join(' ')}`);
    if (meta.length) md += meta.join(' / ') + '\n\n';
    md += '**プロンプト:**\n\n```\n' + (p.body || '') + '\n```\n\n';
    if (p.memo) md += `**メモ:** ${p.memo}\n\n`;
    if (p.result) md += '**返答・結果:**\n\n```\n' + p.result + '\n```\n\n';
    if (p.sourceUrl) md += `出典: ${p.sourceUrl}\n\n`;
    md += `<sub>作成: ${formatDate(p.createdAt)} / 更新: ${formatDate(p.updatedAt)}</sub>\n\n---\n\n`;
  }
  download(`prompt-vault_${stamp()}.md`, md, 'text/markdown');
  toast('Markdown をエクスポートしました');
  closeMenu();
}
function importJson(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(reader.result);
      const incoming = Array.isArray(parsed) ? parsed
        : (parsed.prompts || []);
      if (!Array.isArray(incoming)) throw new Error('形式が不正です');
      const store = await getStore();
      const existingIds = new Set(store.prompts.map(p => p.id));
      let added = 0;
      for (const p of incoming) {
        if (!p || !p.body) continue;
        const rec = { ...p };
        if (!rec.id || existingIds.has(rec.id)) rec.id = uid();
        rec.tags = rec.tags || [];
        rec.createdAt = rec.createdAt || new Date().toISOString();
        rec.updatedAt = rec.updatedAt || rec.createdAt;
        store.prompts.unshift(rec);
        existingIds.add(rec.id);
        added++;
      }
      // merge projects/snippets if present
      if (parsed.projects && Array.isArray(parsed.projects)) {
        store.projects = store.projects.concat(parsed.projects);
      }
      await setStore(store);
      state.prompts = store.prompts;
      render();
      toast(`${added} 件をインポートしました`);
    } catch (e) {
      toast('インポート失敗: ' + e.message);
    }
    closeMenu();
  };
  reader.readAsText(file);
}

// ---------- menu ----------
function toggleMenu() { $('menu').classList.toggle('hidden'); }
function closeMenu() { $('menu').classList.add('hidden'); }

// ---------- toast ----------
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

// ---------- init ----------
async function init() {
  await initTheme();
  const store = await getStore();
  state.prompts = store.prompts;
  render();

  // search
  $('searchInput').addEventListener('input', (e) => {
    state.search = e.target.value;
    $('clearSearch').classList.toggle('hidden', !state.search);
    render();
  });
  $('clearSearch').addEventListener('click', () => {
    state.search = '';
    $('searchInput').value = '';
    $('clearSearch').classList.add('hidden');
    render();
  });
  $('filterService').addEventListener('change', (e) => { state.filterService = e.target.value; render(); });
  $('filterRating').addEventListener('change', (e) => { state.filterRating = e.target.value; render(); });

  // new / editor
  $('newBtn').addEventListener('click', () => openEditor(null));
  $('editorClose').addEventListener('click', closeEditor);
  $('editorCancel').addEventListener('click', closeEditor);
  $('editorSave').addEventListener('click', saveEditor);
  $('editorDelete').addEventListener('click', deleteEditor);
  $('editor').addEventListener('click', (e) => { if (e.target.id === 'editor') closeEditor(); });

  // theme + menu
  $('themeToggle').addEventListener('click', toggleTheme);
  $('menuToggle').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
  document.addEventListener('click', (e) => {
    if (!$('menu').classList.contains('hidden') && !e.target.closest('#menu') && !e.target.closest('#menuToggle')) {
      closeMenu();
    }
  });

  // export/import
  $('menuExportJson').addEventListener('click', exportJson);
  $('menuExportMd').addEventListener('click', exportMarkdown);
  $('menuImport').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) importJson(f);
    e.target.value = '';
  });

  // keyboard
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('editor').classList.contains('hidden')) closeEditor();
      else closeMenu();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !$('editor').classList.contains('hidden')) {
      saveEditor();
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
