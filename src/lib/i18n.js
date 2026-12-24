// Panel translator for the language switcher.
//
// Every visible text (and placeholder/title) on the page is sent once to the
// backend (/api/i18n/translate), which translates it and saves the result.
// Text is swapped in place: only the words change, never the page structure,
// so React keeps working. When React later changes a text, the new English is
// picked up and translated too. Saved translations are also kept in this
// browser, so pages switch instantly after the first visit.
import { api } from '../api.js';

const LANG_KEY = 'mechitrakar.lang';
const CACHE_PREFIX = 'mechitrakar.i18n.';
const CACHE_LIMIT = 6000;
const ATTRS = ['placeholder', 'title'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE', 'svg', 'SVG', 'INPUT', 'IFRAME']);

export function getLanguage() {
  try {
    return localStorage.getItem(LANG_KEY) || 'en';
  } catch {
    return 'en';
  }
}

export function setLanguage(code) {
  try {
    if (code === 'en') localStorage.removeItem(LANG_KEY);
    else localStorage.setItem(LANG_KEY, code);
  } catch {
    /* ignore */
  }
}

/** Worth translating: has words, and is not an email, link, code, file name or amount. */
export function shouldTranslate(text) {
  const t = text.trim();
  if (t.length < 2 || t.length > 500) return false;
  if (!/[A-Za-z]{2,}/.test(t)) return false;
  if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(t)) return false; // email
  if (/^(https?:\/\/|www\.)\S+$/i.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t)) return false; // link / domain
  if (!/\s/.test(t) && /\d/.test(t) && /^[A-Za-z0-9_\-/#.]+$/.test(t)) return false; // SKU, order no., GSTIN
  if (/^[A-Z0-9]{2,}$/.test(t) && /\d/.test(t)) return false;
  if (!/\s/.test(t) && /\.(jpe?g|png|webp|pdf|csv|xlsx?|mp4|mov)$/i.test(t)) return false; // file name
  return true;
}

function skipped(el) {
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    if (SKIP_TAGS.has(node.tagName)) return true;
    if (node.classList?.contains('notranslate') || node.getAttribute?.('translate') === 'no') return true;
    if (node.isContentEditable) return true;
  }
  return false;
}

export function createTranslator(lang, { fetchTranslations } = {}) {
  const cacheKey = CACHE_PREFIX + lang;
  let cache;
  try {
    cache = new Map(Object.entries(JSON.parse(localStorage.getItem(cacheKey) || '{}')));
  } catch {
    cache = new Map();
  }
  const textState = new WeakMap(); // text node -> { src, out }
  const attrState = new WeakMap(); // element -> { [attr]: { src, out } }
  const failed = new Set(); // phrases that could not be translated this session
  let pending = new Set();
  let inFlight = false;
  let frame = 0;
  let saveTimer = 0;
  let observer = null;

  const fetcher =
    fetchTranslations ||
    ((texts) => api('/i18n/translate', { method: 'POST', body: { lang, texts } }).then((r) => r.translations || {}));

  const saveCache = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const entries = [...cache.entries()].slice(-CACHE_LIMIT);
        localStorage.setItem(cacheKey, JSON.stringify(Object.fromEntries(entries)));
      } catch {
        /* storage full or blocked: keep in memory only */
      }
    }, 500);
  };

  // Keep spaces around the words exactly as they were.
  const wrap = (raw, translated) => {
    const lead = raw.match(/^\s*/)[0];
    const trail = raw.match(/\s*$/)[0];
    return lead + translated + trail;
  };

  function handleText(node) {
    const value = node.nodeValue;
    const state = textState.get(node);
    if (state && value === state.out) return; // already ours
    const src = value; // new or changed English from React
    if (!shouldTranslate(src) || skipped(node.parentElement)) return;
    const key = src.trim();
    const hit = cache.get(key);
    if (hit !== undefined) {
      const out = wrap(src, hit);
      textState.set(node, { src, out });
      if (out !== value) node.nodeValue = out;
    } else if (!failed.has(key)) {
      pending.add(key);
    }
  }

  function handleAttrs(el) {
    // Inputs and text boxes: their typed value is never touched, but their
    // placeholder/title is translated like any other label.
    if (el.classList?.contains('notranslate') || el.getAttribute('translate') === 'no' || skipped(el.parentElement)) return;
    for (const attr of ATTRS) {
      const value = el.getAttribute(attr);
      if (!value) continue;
      const states = attrState.get(el) || {};
      if (states[attr] && value === states[attr].out) continue;
      if (!shouldTranslate(value)) continue;
      const key = value.trim();
      const hit = cache.get(key);
      if (hit !== undefined) {
        states[attr] = { src: value, out: wrap(value, hit) };
        attrState.set(el, states);
        el.setAttribute(attr, states[attr].out);
      } else if (!failed.has(key)) {
        pending.add(key);
      }
    }
  }

  function scan(root = document.body) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let node = walker.currentNode;
    while (node) {
      if (node.nodeType === 3) handleText(node);
      else if (node.nodeType === 1 && (node.hasAttribute('placeholder') || node.hasAttribute('title'))) handleAttrs(node);
      node = walker.nextNode();
    }
    if (pending.size && !inFlight) flush();
  }

  async function flush() {
    inFlight = true;
    const batch = [...pending].slice(0, 80);
    batch.forEach((t) => pending.delete(t));
    try {
      const result = await fetcher(batch);
      for (const t of batch) {
        if (result[t] !== undefined) cache.set(t, result[t]);
        else failed.add(t); // stays in English; tried again after a reload
      }
      saveCache();
    } catch {
      batch.forEach((t) => failed.add(t));
    } finally {
      inFlight = false;
    }
    schedule();
  }

  function schedule() {
    if (!frame) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        scan();
      });
    }
  }

  return {
    start() {
      document.documentElement.lang = lang;
      scan();
      observer = new MutationObserver(schedule);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ATTRS,
      });
    },
    stop() {
      observer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    },
    scan,
    get cacheSize() {
      return cache.size;
    },
  };
}

let active = null;
/** Start translating the panel into the saved language (no-op for English). */
export function startTranslator() {
  const lang = getLanguage();
  if (lang === 'en' || active || typeof document === 'undefined') return;
  active = createTranslator(lang);
  active.start();
}