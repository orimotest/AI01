// Prompt Vault — content script
// Injected into ChatGPT / Gemini / Claude. Listens for an "insert prompt" message
// from the popup and drops the text into the site's input field.

(function () {
  if (window.__promptVaultInjected) return;
  window.__promptVaultInjected = true;

  // Find the most likely composer element for each supported site.
  function findComposer() {
    const selectors = [
      '#prompt-textarea',                       // ChatGPT (contenteditable div or textarea)
      'div.ProseMirror[contenteditable="true"]',// ChatGPT / Claude ProseMirror
      'textarea[data-testid="chat-input"]',
      'rich-textarea .ql-editor',               // Gemini
      'div.ql-editor[contenteditable="true"]',  // Gemini quill
      'div[contenteditable="true"][role="textbox"]', // Claude / generic
      'textarea'                                // fallback: last visible textarea
    ];
    for (const sel of selectors) {
      const nodes = Array.from(document.querySelectorAll(sel)).filter(isVisible);
      if (nodes.length) return nodes[nodes.length - 1];
    }
    return null;
  }

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  }

  // Insert text respecting the element type. Returns true on success.
  function insertText(el, text) {
    if (!el) return false;
    el.focus();

    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const start = el.selectionStart != null ? el.selectionStart : el.value.length;
      const end = el.selectionEnd != null ? el.selectionEnd : el.value.length;
      const before = el.value.slice(0, start);
      const after = el.value.slice(end);
      // Use native setter so React picks up the change.
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')
        || Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
      const newVal = before + text + after;
      if (setter && setter.set) setter.set.call(el, newVal); else el.value = newVal;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }

    if (el.getAttribute('contenteditable') === 'true' || el.isContentEditable) {
      // Prefer execCommand for broad rich-editor compatibility (ProseMirror/Quill).
      let ok = false;
      try {
        ok = document.execCommand('insertText', false, text);
      } catch (e) { ok = false; }
      if (!ok) {
        // Fallback: append a paragraph node.
        const p = document.createElement('p');
        p.textContent = text;
        el.appendChild(p);
        ok = true;
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true }));
      return ok;
    }
    return false;
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'pv-insert-prompt') {
      const el = findComposer();
      const ok = insertText(el, msg.text || '');
      sendResponse({ ok, found: !!el });
      return true;
    }
    if (msg && msg.type === 'pv-get-selection') {
      const sel = window.getSelection ? String(window.getSelection()) : '';
      sendResponse({ selection: sel });
      return true;
    }
  });
})();
