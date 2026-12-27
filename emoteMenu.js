// emoteMenu.js - Live Emote-Vorschlagsliste wie in Chatterino (":emote" oder direkt tippen)

(function () {
  'use strict';

  const HELIX_BASE = 'https://' + 'api.twitch.tv' + '/helix';
  const twitchEmotes = new Map(); // code -> { code, url, source: 'twitch' }
  let twitchLoaded = false;

  let popupEl = null;
  let items = [];
  let selectedIndex = 0;
  let replaceStart = 0;
  let replaceEnd = 0;

  async function loadUserTwitchEmotes() {
    if (twitchLoaded) return;
    const tc = window.twitchChat;
    if (!tc || !tc.token || !tc.clientId || !tc.currentUser) return;

    try {
      const url =
        HELIX_BASE +
        '/chat/emotes/user?user_id=' +
        encodeURIComponent(tc.currentUser.id);
      const res = await fetch(url, {
        headers: {
          'Client-Id': tc.clientId,
          Authorization: 'Bearer ' + tc.token
        }
      });
      if (!res.ok) return;
      const json = await res.json();
      twitchEmotes.clear();
      (json.data || []).forEach((em) => {
        if (!em || !em.name || !em.id) return;
        const isAnim = Array.isArray(em.format) && em.format.includes('animated');
        const fmt = isAnim ? 'animated' : 'static';
        twitchEmotes.set(em.name, {
          code: em.name,
          url:
            'https://' +
            'static-cdn.jtvnw.net' +
            '/emoticons/v2/' +
            em.id +
            '/' +
            fmt +
            '/dark/2.0',
          source: 'twitch'
        });
      });
      twitchLoaded = true;
    } catch {
      // Netzwerkfehler still abfangen
    }
  }

  function ensurePopup() {
    if (popupEl) return popupEl;
    popupEl = document.createElement('div');
    popupEl.id = 'emoteSuggestPopup';
    popupEl.style.cssText = [
      'position:fixed',
      'left:10px',
      'bottom:50px',
      'width:320px',
      'max-width:calc(100vw - 20px)',
      'max-height:260px',
      'overflow-y:auto',
      'display:none',
      'flex-direction:column',
      'background:#18181b',
      'color:#efeff1',
      'border:1px solid #3a3a44',
      'border-radius:6px',
      'box-shadow:0 8px 24px rgba(0,0,0,0.6)',
      'z-index:9998',
      'font-size:13px'
    ].join(';');
    document.body.appendChild(popupEl);
    return popupEl;
  }

  function hidePopup() {
    items = [];
    selectedIndex = 0;
    if (popupEl) popupEl.style.display = 'none';
  }

  function getActiveChannel() {
    const active =
      typeof window.getActiveTab === 'function' ? window.getActiveTab() : '';
    if (active && active !== 'merged') return active;
    const sel = document.getElementById('targetChannelSelect');
    return (sel && sel.value) || '';
  }

  function collectMatches(rawQuery, colonMode) {
    const q = rawQuery.toLowerCase();
    const channel = getActiveChannel();
    const seen = new Map();

    // 7TV + BTTV + FFZ (über window.sevenTv)
    if (window.sevenTv && typeof window.sevenTv.getEmoteCodes === 'function') {
      window.sevenTv.getEmoteCodes(channel).forEach((code) => {
        if (q && !code.toLowerCase().includes(q)) return;
        const meta = window.sevenTv.lookupEmote(channel, code);
        if (meta && meta.url) {
          seen.set(code, meta);
        }
      });
    }

    // Eigene / freigeschaltete Twitch-Emotes
    twitchEmotes.forEach((meta, code) => {
      if (q && !code.toLowerCase().includes(q)) return;
      if (!seen.has(code)) seen.set(code, meta);
    });

    const list = Array.from(seen.values());
    list.sort((a, b) => {
      const aStarts = q ? (a.code.toLowerCase().startsWith(q) ? 0 : 1) : 0;
      const bStarts = q ? (b.code.toLowerCase().startsWith(q) ? 0 : 1) : 0;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.code.length - b.code.length || a.code.localeCompare(b.code);
    });

    return colonMode ? list.slice(0, 25) : list.slice(0, 12);
  }

  function insertSelected(input) {
    const picked = items[selectedIndex];
    if (!picked || !input) return;
    const before = input.value.slice(0, replaceStart);
    const after = input.value.slice(replaceEnd);
    const insertText = picked.code + ' ';
    input.value = before + insertText + after;
    const nextPos = before.length + insertText.length;
    input.setSelectionRange(nextPos, nextPos);
    hidePopup();
    input.focus();
  }

  function renderPopup(input) {
    const popup = ensurePopup();
    popup.innerHTML = '';
    if (!items.length) {
      hidePopup();
      return;
    }

    items.forEach((em, idx) => {
      const row = document.createElement('div');
      row.style.cssText = [
        'display:flex',
        'align-items:center',
        'gap:8px',
        'padding:5px 8px',
        'cursor:pointer',
        'background:' + (idx === selectedIndex ? '#9147ff44' : 'transparent')
      ].join(';');

      const img = document.createElement('img');
      img.src = em.url;
      img.alt = em.code;
      img.style.cssText = 'width:22px;height:22px;object-fit:contain;flex-shrink:0;';

      const codeEl = document.createElement('span');
      codeEl.textContent = em.code;
      codeEl.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';

      const srcEl = document.createElement('span');
      srcEl.textContent = em.source || '';
      srcEl.style.cssText = 'font-size:11px;color:#adadb8;';

      row.addEventListener('mouseenter', () => {
        selectedIndex = idx;
        renderPopup(input);
      });
      row.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectedIndex = idx;
        insertSelected(input);
      });

      row.append(img, codeEl, srcEl);
      popup.appendChild(row);
    });

    const rect = input.getBoundingClientRect();
    popup.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 328)) + 'px';
    popup.style.bottom = Math.max(46, window.innerHeight - rect.top + 6) + 'px';
    popup.style.display = 'flex';
  }

  function updateFromInput(input) {
    loadUserTwitchEmotes();

    const pos = input.selectionStart || 0;
    const textUpToCursor = input.value.slice(0, pos);
    const wordStart = textUpToCursor.lastIndexOf(' ') + 1;
    const token = textUpToCursor.slice(wordStart);

    // Modus 1: ":emote" (wie in Chatterino, schon ab ":" oder ":k")
    const colonMode = token.startsWith(':');
    const query = colonMode ? token.slice(1) : token;

    // Ohne Doppelpunkt erst ab 2 Zeichen aufklappen, damit normales Tippen ruhig bleibt
    if (!colonMode && query.length < 2) {
      hidePopup();
      return;
    }

    replaceStart = wordStart;
    replaceEnd = pos;
    items = collectMatches(query, colonMode);
    selectedIndex = 0;
    renderPopup(input);
  }

  function bindInput() {
    const input = document.getElementById('chatMessageInput');
    if (!input) return;

    input.addEventListener('input', () => updateFromInput(input));
    input.addEventListener('blur', () => setTimeout(hidePopup, 120));

    // Capture-Phase, damit Enter/Tab/Pfeile zuerst die offene Emote-Liste bedienen
    input.addEventListener(
      'keydown',
      (e) => {
        if (!popupEl || popupEl.style.display !== 'flex' || !items.length) return;

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopImmediatePropagation();
          selectedIndex = (selectedIndex + 1) % items.length;
          renderPopup(input);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopImmediatePropagation();
          selectedIndex = (selectedIndex - 1 + items.length) % items.length;
          renderPopup(input);
        } else if (e.key === 'Tab' || e.key === 'Enter') {
          e.preventDefault();
          e.stopImmediatePropagation();
          insertSelected(input);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          hidePopup();
        }
      },
      true
    );
  }

  bindInput();
  window.emoteMenu = { loadUserTwitchEmotes, hidePopup };
})();
