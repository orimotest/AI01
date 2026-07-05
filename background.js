// Prompt Vault — background service worker (Manifest V3)
// Responsibilities:
//  - Context menu to save selected text as a prompt
//  - Detect the AI service from a URL (shared helper duplicated in popup.js)

const STORAGE_KEY = 'promptVault';

function detectService(url) {
  if (!url) return '';
  try {
    const host = new URL(url).hostname;
    if (host.includes('chatgpt.com') || host.includes('openai.com')) return 'ChatGPT';
    if (host.includes('gemini.google.com')) return 'Gemini';
    if (host.includes('claude.ai')) return 'Claude';
    if (host.includes('dify')) return 'Dify';
    return '';
  } catch (e) {
    return '';
  }
}

function uid() {
  return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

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

// Save a new prompt record from selected text.
async function savePromptFromSelection(text, url, title) {
  const store = await getStore();
  const now = new Date().toISOString();
  const prompt = {
    id: uid(),
    title: (title || text.slice(0, 40) || '無題のプロンプト').trim(),
    body: text || '',
    tags: [],
    service: detectService(url),
    rating: '',        // 'success' | 'ok' | 'fail' | ''
    purpose: '',
    memo: '',
    sourceUrl: url || '',
    projectId: '',
    favorite: false,
    variables: [],
    versions: [],
    aiCompat: {},
    result: '',
    createdAt: now,
    updatedAt: now
  };
  store.prompts.unshift(prompt);
  await setStore(store);
  return prompt;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'pv-save-selection',
    title: '選択テキストを Prompt Vault に保存',
    contexts: ['selection']
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'pv-save-selection' && info.selectionText) {
    await savePromptFromSelection(info.selectionText, tab && tab.url, '');
    // Notify via badge feedback
    try {
      await chrome.action.setBadgeText({ text: '✓' });
      await chrome.action.setBadgeBackgroundColor({ color: '#6d5efc' });
      setTimeout(() => chrome.action.setBadgeText({ text: '' }), 2500);
    } catch (e) { /* ignore */ }
  }
});

// Message bridge: popup asks background to insert a prompt into the active tab.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'pv-detect-service') {
    sendResponse({ service: detectService(msg.url) });
    return true;
  }
});
