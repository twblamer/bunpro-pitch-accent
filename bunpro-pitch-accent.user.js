// ==UserScript==
// @name         Bunpro Pitch Accent on Reveal
// @namespace    https://github.com/twblamer/bunpro-pitch-accent
// @version      1.1.1
// @description  Shows a vocab word's pitch accent on the Bunpro review screen as soon as the answer is revealed, without opening More Info.
// @author       twblamer
// @license      MIT
// @match        https://bunpro.jp/*
// @run-at       document-start
// @grant        none
// @noframes
// @homepageURL  https://github.com/twblamer/bunpro-userscripts
// @supportURL   https://github.com/twblamer/bunpro-userscripts/issues
// @downloadURL  https://raw.githubusercontent.com/twblamer/bunpro-userscripts/main/bunpro-pitch-accent.user.js
// @updateURL    https://raw.githubusercontent.com/twblamer/bunpro-userscripts/main/bunpro-pitch-accent.user.js
// ==/UserScript==

// Nothing to set up: this script has no values to edit. Its one option is
// under the gear on the card.

(function () {
  'use strict';

  if (window.__bunproPitchAccent) return;
  window.__bunproPitchAccent = true;

  const API = 'https://api.bunpro.jp/api/frontend';
  const SETTINGS_KEY = 'bunpro-pitch-accent';

  // ---------------------------------------------------------------- data

  // "vocab:816" -> { kana: "びょうき", pattern: "LLHH" }, or null when the
  // word has no pitch accent on Bunpro.
  const cache = new Map();
  const pending = new Set();
  const retryAt = new Map(); // key -> when a failed lookup may be tried again

  // Bunpro sends every word's pitch accent along with the quiz queue, so
  // the script reads it from the responses the page already receives.
  function harvest(root) {
    const stack = [[root, 0]];
    let budget = 300000;
    let found = false;
    while (stack.length && budget-- > 0) {
      const [node, depth] = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (!Array.isArray(node) && 'pitch_accent_stress' in node && node.id != null) {
        const raw = node.pitch_accent_stress;
        const pattern = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
        const key = (node.type_snake || 'vocab') + ':' + node.id;
        if (pattern && node.kana) cache.set(key, { kana: String(node.kana), pattern });
        else if (!cache.has(key)) cache.set(key, null);
        found = true;
        continue;
      }
      if (depth >= 8) continue;
      const values = Array.isArray(node) ? node : Object.values(node);
      for (const value of values) {
        if (value && typeof value === 'object') stack.push([value, depth + 1]);
      }
    }
    if (found) schedule();
  }

  const nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function') {
    window.fetch = function (...args) {
      const promise = nativeFetch.apply(this, args);
      promise.then((response) => {
        if (!response || !response.ok) return;
        if (!String(response.url).startsWith('https://api.bunpro.jp/')) return;
        if (!(response.headers.get('content-type') || '').includes('json')) return;
        response.clone().json().then(harvest, () => {});
      }, () => {});
      return promise;
    };
  }

  // Returns the entry, null when the word has none, or undefined while it
  // is being fetched. The fetch is the same one "Show Info" makes, and is
  // only needed when the script missed the quiz queue (installed mid-session).
  function lookup(type, id) {
    const key = type + ':' + id;
    if (cache.has(key)) return cache.get(key);
    if (type !== 'vocab' || pending.has(key) || Date.now() < (retryAt.get(key) || 0) || typeof nativeFetch !== 'function') return undefined;
    pending.add(key);
    nativeFetch.call(window, API + '/reviewables/vocab/' + encodeURIComponent(id), { credentials: 'include' })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then((json) => {
        harvest(json);
        if (!cache.has(key)) cache.set(key, null);
      })
      // A failure is not "no pitch accent": ask again, but not at once.
      .catch(() => retryAt.set(key, Date.now() + 30000))
      .then(() => {
        pending.delete(key);
        schedule();
      });
    return undefined;
  }

  // ------------------------------------------------------------ settings

  const settings = { overlay: false };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch (error) { /* keep the defaults */ }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (error) { /* private mode: the choice lasts for this page only */ }
  }

  // --------------------------------------------------------------- style

  const CSS = `
.bpa {
  --bpa-accent: rgb(var(--c-primary-accent, 232 88 93));
  --bpa-fg: rgb(var(--c-primary-fg, 250 250 250));
  --bpa-muted: rgb(var(--c-tertiary-fg, 145 145 145));
  --bpa-bg: rgb(var(--c-secondary-bg, 32 32 32));
  --bpa-rim: rgb(var(--c-rim, 72 72 72));
  position: absolute;
  top: 100%;
  left: 50%;
  z-index: 5;
  transform: translateX(-50%);
  font-size: 16px;
  line-height: 1;
  color: var(--bpa-fg);
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.15s ease;
}
.bpa[data-visible="true"] { opacity: 1; visibility: visible; }
.bpa-body {
  display: inline-flex;
  align-items: center;
  gap: 14px;
  box-sizing: border-box;
  height: 58px;
  padding: 0 8px 0 16px;
  background: var(--bpa-bg);
  border: 1px solid var(--bpa-rim);
  border-radius: 10px;
}
.bpa-label {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--bpa-muted);
}
.bpa-word { --bpa-mid: 7px; display: inline-flex; font-size: 24px; white-space: nowrap; }
.bpa-slot { display: inline-flex; align-items: center; gap: 10px; }
.bpa-sep { color: var(--bpa-muted); }
.bpa-raw { font-size: 12px; letter-spacing: 0.08em; color: var(--bpa-muted); }
.bpa-k { position: relative; padding: 12px 1px 8px; }
.bpa-k::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--bpa-accent);
}
.bpa-h::before { top: 0; }
.bpa-m::before { top: var(--bpa-mid); }
.bpa-l::before { bottom: 0; }
.bpa-step::after {
  content: "";
  position: absolute;
  left: -1px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--bpa-accent);
}
.bpa-step-hm::after { bottom: auto; height: calc(var(--bpa-mid) + 2px); }
.bpa-step-ml::after { top: var(--bpa-mid); }
.bpa-gear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--bpa-muted);
  opacity: 0.6;
  cursor: pointer;
}
.bpa-gear:hover, .bpa-gear[aria-expanded="true"] { opacity: 1; background: rgb(var(--c-primary-fg, 250 250 250) / 0.08); }
.bpa-gear svg { width: 16px; height: 16px; fill: currentColor; }
.bpa-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: var(--bpa-bg);
  border: 1px solid var(--bpa-rim);
  border-radius: 8px;
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.35);
  font-size: 13px;
  white-space: nowrap;
  color: var(--bpa-fg);
  cursor: pointer;
}
.bpa-menu[hidden] { display: none; }
.bpa-menu input { margin: 0; accent-color: var(--bpa-accent); cursor: pointer; }

.bpa--overlay { transform: translate(-50%, calc(-100% - 10px)); }
.bpa--overlay .bpa-label { display: none; }
.bpa--overlay .bpa-body {
  gap: 6px;
  height: 46px;
  padding: 0 6px 0 12px;
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.35);
}
.bpa--overlay .bpa-word { --bpa-mid: 6px; font-size: 20px; }
.bpa--overlay .bpa-gear { width: 24px; height: 24px; }
.bpa--overlay .bpa-menu { top: auto; bottom: calc(100% + 6px); }
.bpa--overlay .bpa-k { padding: 10px 1px 6px; }
.bpa--overlay .bpa-body::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: -5px;
  width: 8px;
  height: 8px;
  background: var(--bpa-bg);
  border-right: 1px solid var(--bpa-rim);
  border-bottom: 1px solid var(--bpa-rim);
  transform: translateX(-50%) rotate(45deg);
}
.bpa-host { position: relative; }
`;

  const GEAR_PATH = 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z';

  // ----------------------------------------------------------------- DOM

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  // One span per kana, with a line above the high ones, a line below the
  // low ones and a step where the pitch changes. Bunpro's pattern has one
  // letter per kana, small kana included ("びょうき" is "LLHH"). A few
  // phrases have a middle level ("おふろにはいる" is "LHLLMLL"), drawn as
  // a line just under the high one, clear of the kana.
  const LEVELS = { H: 'bpa-h', M: 'bpa-m', L: 'bpa-l' };
  const STEPS = { HM: 'bpa-step-hm', LM: 'bpa-step-ml' };

  function pitchWord(kana, pattern) {
    const word = el('span', 'bpa-word');
    word.lang = 'ja';
    Array.from(kana).forEach((char, index) => {
      const span = el('span', 'bpa-k ' + LEVELS[pattern[index]], char);
      if (index > 0 && pattern[index] !== pattern[index - 1]) {
        span.classList.add('bpa-step');
        const pair = [pattern[index - 1], pattern[index]].sort().join('');
        if (STEPS[pair]) span.classList.add(STEPS[pair]);
      }
      word.append(span);
    });
    word.setAttribute('aria-label', kana + ', pitch ' + pattern.split('').join(' '));
    return word;
  }

  // Bunpro's kana field can list several spellings ("ちょっと, チョッと"
  // with the one pattern "HHLL"). Each pattern is paired with the spelling
  // in the same place if it fits, else with the first one of its length.
  function readings(entry) {
    const spellings = entry.kana.split(/[\s,、，\/;]+/).filter(Boolean);
    const patterns = entry.pattern.split(/[^LMH]+/).filter(Boolean);
    const list = [];
    patterns.forEach((pattern, index) => {
      const fits = (kana) => Boolean(kana) && Array.from(kana).length === pattern.length;
      const kana = fits(spellings[index]) ? spellings[index] : spellings.find(fits);
      if (kana && !list.some((item) => item.kana === kana && item.pattern === pattern)) {
        list.push({ kana, pattern });
      }
    });
    return list;
  }

  function pitchWords(entry) {
    const fragment = document.createDocumentFragment();
    const list = readings(entry);
    list.forEach((item, index) => {
      if (index > 0) fragment.append(el('span', 'bpa-sep', '・'));
      fragment.append(pitchWord(item.kana, item.pattern));
    });
    if (!list.length) {
      // Data the script cannot draw: show it plainly instead of nothing.
      const word = el('span', 'bpa-word', entry.kana);
      word.lang = 'ja';
      fragment.append(word, el('span', 'bpa-raw', entry.pattern));
    }
    return fragment;
  }

  let box = null;
  let wordSlot = null;
  let gear = null;
  let menu = null;
  let shownKey = null;

  function buildBox() {
    if (!document.getElementById('bpa-style')) {
      const style = el('style');
      style.id = 'bpa-style';
      style.textContent = CSS;
      (document.head || document.documentElement).append(style);
    }

    box = el('div', 'bpa');
    const body = el('div', 'bpa-body');
    wordSlot = el('span', 'bpa-slot');

    gear = el('button', 'bpa-gear');
    gear.type = 'button';
    gear.title = 'Pitch accent display options';
    gear.setAttribute('aria-label', gear.title);
    gear.setAttribute('aria-expanded', 'false');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', GEAR_PATH);
    svg.append(path);
    gear.append(svg);

    menu = el('label', 'bpa-menu');
    menu.hidden = true;
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.checked = settings.overlay;
    menu.append(checkbox, 'Show above the answer instead');

    gear.addEventListener('click', () => {
      menu.hidden = !menu.hidden;
      gear.setAttribute('aria-expanded', String(!menu.hidden));
      gear.blur(); // keep Enter and Space for Bunpro's own hotkeys
    });
    checkbox.addEventListener('change', () => {
      settings.overlay = checkbox.checked;
      saveSettings();
      checkbox.blur();
      menu.hidden = true;
      gear.setAttribute('aria-expanded', 'false');
      update();
    });
    document.addEventListener('click', (event) => {
      if (menu && !menu.hidden && box && !box.contains(event.target)) {
        menu.hidden = true;
        gear.setAttribute('aria-expanded', 'false');
      }
    });

    body.append(el('span', 'bpa-label', 'Pitch Accent'), wordSlot, gear);
    box.append(body, menu);
  }

  function removeBox() {
    if (box) {
      box.remove();
      box.setAttribute('data-visible', 'false');
    }
    document.querySelectorAll('.bpa-host').forEach((node) => node.classList.remove('bpa-host'));
    shownKey = null;
  }

  function setClass(node, name, on) {
    if (node.classList.contains(name) !== on) node.classList.toggle(name, on);
  }

  // After a wrong answer Bunpro is "revealing" while the blank still holds
  // what was typed, marked in red. The answer is on screen once the red is
  // gone, or when the blank spells the answer anyway: a wrong answer that
  // starts right is completed in red ("ごう" typed, "ごうかく" shown).
  function answerShown(meta, question) {
    if (!question.querySelector('.text-incorrect')) return true;
    const blank = question.querySelector('button');
    if (!blank) return false;
    let answers = [];
    try {
      answers = JSON.parse(meta.getAttribute('data-meta-answers-array') || '[]');
    } catch (error) { /* no answers to compare with */ }
    if (!Array.isArray(answers)) return false;
    const copy = blank.cloneNode(true);
    copy.querySelectorAll('rt, rp').forEach((node) => node.remove());
    const shown = copy.textContent.replace(/\s+/g, '');
    return shown !== '' && answers.some((answer) => String(answer).replace(/\s+/g, '') === shown);
  }

  function update() {
    const meta = document.getElementById('quiz-metadata-element');
    const question = document.querySelector('#js-quiz .bp-quiz-question');
    const section = question ? question.parentElement : null;
    if (!meta || !section) {
      removeBox();
      return;
    }

    let info = null;
    try {
      info = JSON.parse(meta.getAttribute('data-meta-info') || 'null');
    } catch (error) { /* no item */ }

    const revealed = meta.getAttribute('data-meta-is-revealing') === 'true'
      && answerShown(meta, question);

    let entry = null;
    let key = null;
    if (revealed && info && info.id != null && info.type) {
      key = info.type + ':' + info.id;
      entry = lookup(String(info.type), info.id) || null;
    }

    if (!box) buildBox();

    // The card floats over the page (under the sentence, or above the
    // answer) and takes no room, so showing it moves nothing.
    if (box.parentElement !== section) section.append(box);
    setClass(box, 'bpa--overlay', settings.overlay);
    setClass(section, 'bpa-host', true);

    const nextKey = entry ? key + ':' + entry.pattern : null;
    if (nextKey !== shownKey) {
      shownKey = nextKey;
      if (entry) wordSlot.replaceChildren(pitchWords(entry));
      box.setAttribute('data-visible', String(Boolean(entry)));
      if (!entry && !menu.hidden) {
        menu.hidden = true;
        gear.setAttribute('aria-expanded', 'false');
      }
    }

    if (settings.overlay && entry) {
      const anchor = question.querySelector('button') || question;
      const a = anchor.getBoundingClientRect();
      const s = section.getBoundingClientRect();
      box.style.left = Math.round(a.left + a.width / 2 - s.left) + 'px';
      box.style.top = Math.round(a.top - s.top) + 'px';
    } else if (box.style.left || box.style.top) {
      box.style.left = '';
      box.style.top = '';
    }
  }

  // ------------------------------------------------------------ watching

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      try {
        update();
      } catch (error) {
        console.error('[Bunpro Pitch Accent]', error);
      }
    });
  }

  new MutationObserver(schedule).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'data-meta-is-revealing', 'data-meta-info'],
  });
  window.addEventListener('resize', schedule);
  schedule();
})();
