// Module Chat Client - app.js (Komplett & fehlerfrei)

(function () {
  'use strict';

  const MAX_MESSAGES = 500;
  const TAB_ORDER_KEY = 'chatterino_tab_order_v1';
  const PINNED_KEY = 'chatterino_pinned_v1';

  const chatState = {
    activeTab: 'merged',
    hideDeleted: false,
    splits: {
      merged: {
        messages: [],
        unread: 0,
        autoScroll: true,
        channelId: 'merged',
        isMerged: true
      },
      mentions: {
        messages: [],
        unread: 0,
        autoScroll: true,
        channelId: 'mentions',
        isMerged: true,
        isMentions: true
      }
    }
  };

  const tabBar = document.getElementById('tabBar');
  const chatContainer = document.getElementById('chatContainer');
  const jumpToBottomBtn = document.getElementById('jumpToBottom');
  const settingsModal = document.getElementById('settingsModal');
  const closeModal = document.getElementById('closeModal');

  let tabRenderQueued = false;
  let scrollQueued = false;
  let draggedTabId = null;
  const liveChannels = new Map(); // login -> { title, game, viewers }

  async function refreshLiveStatuses() {
    const tc = window.twitchChat;
    if (!tc || !tc.token || !tc.clientId) return;

    const logins = Object.keys(chatState.splits).filter(
      (id) => id !== 'merged' && id !== 'mentions'
    );
    if (!logins.length) {
      liveChannels.clear();
      return;
    }

    const url = new URL('https://' + 'api.twitch.tv' + '/helix/streams');
    logins.slice(0, 100).forEach((login) => url.searchParams.append('user_login', login));

    try {
      const res = await fetch(url.toString(), {
        headers: {
          'Client-Id': tc.clientId,
          Authorization: 'Bearer ' + tc.token
        }
      });
      if (!res.ok) return;
      const json = await res.json();

      liveChannels.clear();
      (json.data || []).forEach((stream) => {
        const login = String(stream.user_login || '').toLowerCase();
        if (!login) return;
        liveChannels.set(login, {
          title: stream.title || '',
          game: stream.game_name || '',
          viewers: Number(stream.viewer_count || 0)
        });
      });

      scheduleTabBarRender();
    } catch {
      // Netzwerkfehler still abfangen, damit der Chat weiterläuft
    }
  }


  function loadPinnedMap() {
    try {
      const raw = localStorage.getItem(PINNED_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function renderPinnedBanner() {
    const banner = document.getElementById('pinnedMessageBanner');
    const authorEl = document.getElementById('pinnedMessageAuthor');
    const textEl = document.getElementById('pinnedMessageText');
    if (!banner || !authorEl || !textEl) return;

    const cfg = window.chatterinoSettings ? window.chatterinoSettings.get() : null;
    if (cfg && cfg.chat && cfg.chat.showPinButton === false) {
      banner.style.display = 'none';
      return;
    }

    const map = loadPinnedMap();
    const pinned = map[chatState.activeTab];
    if (!pinned || !pinned.text) {
      banner.style.display = 'none';
      return;
    }

    authorEl.textContent = (pinned.userName || 'Chat') + ':';
    authorEl.style.color = pinned.color || '#efeff1';
    textEl.textContent = pinned.text;
    banner.style.display = 'flex';
  }

  function pinMessageForChannel(msg) {
    const channel = String((msg && msg.channelLogin) || chatState.activeTab || '').toLowerCase();
    if (!channel || channel === 'merged' || channel === 'mentions') return;
    const map = loadPinnedMap();
    map[channel] = {
      id: msg.id || '',
      userName: msg.userName || '',
      color: msg.color || '#efeff1',
      text: msg.text || msg.systemMessage || ''
    };
    localStorage.setItem(PINNED_KEY, JSON.stringify(map));
    renderPinnedBanner();
  }

  function unpinActiveChannel() {
    const map = loadPinnedMap();
    if (map[chatState.activeTab]) {
      delete map[chatState.activeTab];
      localStorage.setItem(PINNED_KEY, JSON.stringify(map));
    }
    renderPinnedBanner();
  }

  const unpinBtn = document.getElementById('unpinMessageBtn');
  if (unpinBtn) {
    unpinBtn.addEventListener('click', unpinActiveChannel);
  }

  function formatTime(ts) {
    const d = new Date(ts || Date.now());
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function scheduleScrollToBottom() {
    if (!chatContainer || scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      const splitData = chatState.splits[chatState.activeTab];
      if (splitData && splitData.autoScroll) {
        chatContainer.scrollTop = chatContainer.scrollHeight;
      }
    });
  }

  function scheduleTabBarRender() {
    if (tabRenderQueued) return;
    tabRenderQueued = true;
    requestAnimationFrame(() => {
      tabRenderQueued = false;
      renderTabBar();
    });
  }

  function createEmoteImg(emote) {
    const img = document.createElement('img');
    img.src = emote.url;
    img.alt = emote.code || emote.text || '';
    img.title = `${emote.code || emote.text || ''} (${emote.source})`;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.style.height = '1.5em';
    img.style.verticalAlign = 'middle';
    if (emote.zeroWidth) {
      img.style.marginLeft = '-1.5em';
      img.style.pointerEvents = 'none';
    }
    return img;
  }

  function appendRichText(parent, msg) {
    const stv = window.sevenTv;
    const chunks = Array.isArray(msg.fragments)
      ? msg.fragments
      : [{ type: 'text', text: msg.text || msg.reason || '' }];

    chunks.forEach((chunk) => {
      if (chunk.type === 'emote' && chunk.url) {
        parent.appendChild(createEmoteImg(chunk));
        return;
      }

      const parts = String(chunk.text || '').split(/(\s+)/);
      parts.forEach((part) => {
        if (!part) return;
        const found =
          stv && !/^\s+$/.test(part)
            ? stv.lookupEmote(msg.channelLogin, part)
            : null;
        if (found) {
const img = createEmoteImg(found);
img.dataset.emoteCode = found.code || part;
img.dataset.emoteId = found.id ? String(found.id) : '';
img.dataset.emoteSource = found.source || '';
img.dataset.emoteUrl = img.src || '';
parent.appendChild(img);
        } else if (/^https?:\/\/\S+$/i.test(part)) {
          const match = part.match(/^(https?:\/\/[^\s<>"{}|\\^`[\]]+?)([.,!?;:)\]]*)$/i);
          const cleanUrl = match ? match[1] : part;
          const trailing = match ? match[2] : '';

          const link = document.createElement('a');
          link.href = cleanUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = cleanUrl;
          link.style.color = '#bf94ff';
          link.style.textDecoration = 'underline';
          parent.appendChild(link);

          if (trailing) {
            parent.appendChild(document.createTextNode(trailing));
          }
        } else {
          parent.appendChild(document.createTextNode(part));
        }
      });
    });
  }

  function applyDeletedStyle(row, msg) {
    row.classList.add('deleted');
    row.style.opacity = '0.5';
    row.style.textDecoration = 'line-through';
    if (!row.querySelector('.deleted-tag')) {
      const tag = document.createElement('span');
      tag.className = 'deleted-tag';
      tag.textContent = msg.deletedReason === 'user_clear' ? ' [Timeout/Ban]' : ' [gelöscht]';
      row.appendChild(tag);
    }
  }

  function matchesMentionOrHighlight(msg) {
    if (!msg || msg.deleted) return false;
    const cfg = window.chatterinoSettings ? window.chatterinoSettings.get() : null;
    const msgText = String(msg.text || msg.systemMessage || '');
    if (!msgText) return false;

    const checkOwn = !cfg || !cfg.highlights || cfg.highlights.highlightOwnName !== false;
    if (checkOwn && window.twitchChat && window.twitchChat.currentUser) {
      const ownLogin = String(window.twitchChat.currentUser.login || '').toLowerCase();
      if (ownLogin && msgText.toLowerCase().includes(ownLogin)) {
        return true;
      }
    }

    const rules =
      cfg && cfg.highlights && Array.isArray(cfg.highlights.rules)
        ? cfg.highlights.rules
        : [];
    return rules.some((rule) => {
      const phrase = String((rule && rule.phrase) || '').trim();
      if (!phrase) return false;
      return rule.caseSensitive
        ? msgText.includes(phrase)
        : msgText.toLowerCase().includes(phrase.toLowerCase());
    });
  }

  function buildMessageRow(msg, isMerged) {
    const row = document.createElement('div');
    row.className = 'message';
    row.style.lineHeight = '1.65';
    row.style.padding = '1px 0';
    row.style.contentVisibility = 'auto';
    row.style.containIntrinsicSize = '24px';
    if (msg.id) row.dataset.msgId = String(msg.id);
    if (msg.userId) row.dataset.userId = String(msg.userId);

    if (msg.isSubAlert) {
      row.style.background = 'rgba(145, 71, 255, 0.14)';
      row.style.borderLeft = '3px solid #9147ff';
      row.style.padding = '4px 8px';
      row.style.margin = '2px 0';
      if (msg.systemMessage) {
        const sysLine = document.createElement('div');
        sysLine.style.fontSize = '0.88em';
        sysLine.style.color = '#d2b8ff';
        sysLine.style.fontWeight = '600';
        sysLine.textContent = `★ ${msg.systemMessage}`;
        row.appendChild(sysLine);
      }
    }

    if (msg.reply && msg.reply.parentUserName) {
      const replyLine = document.createElement('div');
      replyLine.style.fontSize = '0.82em';
      replyLine.style.color = '#adadb8';
      replyLine.textContent = `↳ Antwort an @${msg.reply.parentUserName}: ${msg.reply.parentMessageBody}`;
      row.appendChild(replyLine);
    }

    if (msg.id && typeof window.setReplyTarget === 'function') {
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.textContent = '↩';
      replyBtn.title = 'Auf diese Nachricht antworten';
      replyBtn.style.marginRight = '4px';
      replyBtn.style.padding = '0 4px';
      replyBtn.style.fontSize = '0.8em';
      replyBtn.style.cursor = 'pointer';
      replyBtn.onclick = () => window.setReplyTarget(msg);
      row.appendChild(replyBtn);
    }

  const rowCfg = window.chatterinoSettings ? window.chatterinoSettings.get() : null;
  const pinEnabled = !rowCfg || !rowCfg.chat || rowCfg.chat.showPinButton !== false;
  if (pinEnabled && msg.channelLogin && msg.channelLogin !== 'merged' && msg.channelLogin !== 'mentions') {
    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.textContent = '📌';
    pinBtn.title = 'Nachricht oben anpinnen';
    pinBtn.style.cssText =
      'margin-right:4px;padding:0 3px;font-size:0.78em;background:transparent;border:0;cursor:pointer;opacity:0.75;';
    pinBtn.onclick = () => pinMessageForChannel(msg);
    row.appendChild(pinBtn);
  }


    const timeSpan = document.createElement('span');
    timeSpan.className = 'timestamp';
    timeSpan.textContent = `${formatTime(msg.timestamp)} `;
    row.appendChild(timeSpan);

    if (isMerged && msg.channelLogin) {
      const badge = document.createElement('span');
      badge.className = 'channel-badge';
      badge.textContent = `[${msg.channelLogin}] `;
      row.appendChild(badge);
    }

    if (window.twitchBadges && Array.isArray(msg.badges) && msg.badges.length) {
      const resolved = window.twitchBadges.resolveBadges(msg.channelLogin, msg.badges);
      resolved.forEach((b) => {
        const icon = document.createElement('img');
        icon.src = b.url;
        icon.alt = b.title;
        icon.title = b.title;
        icon.loading = 'lazy';
        icon.style.width = '1.1em';
        icon.style.height = '1.1em';
        icon.style.verticalAlign = 'middle';
        icon.style.marginRight = '3px';
        row.appendChild(icon);
      });
    }

    if (window.homiesBadges && msg.userId) {
      const hBadges = window.homiesBadges.getBadgesForUser(msg.userId);
      hBadges.forEach((b) => {
        const icon = document.createElement('img');
        icon.src = b.url;
        icon.alt = b.title;
        icon.title = b.title + ' (Homies)';
        icon.loading = 'lazy';
        icon.style.width = '1.1em';
        icon.style.height = '1.1em';
        icon.style.verticalAlign = 'middle';
        icon.style.marginRight = '3px';
        icon.onerror = () => icon.remove();
        row.appendChild(icon);
      });
    }
    const extraBadgesOn =
      !rowCfg || !rowCfg.chat || rowCfg.chat.showExtraBadges !== false;
    if (extraBadgesOn && window.extraBadges && msg.userId) {
      window.extraBadges.getBadgesForUser(msg.userId).forEach((b) => {
        const icon = document.createElement('img');
        icon.src = b.url;
        icon.alt = b.title;
        icon.title = b.title + ' (' + b.source + ')';
        icon.loading = 'lazy';
        icon.style.cssText =
          'width:1.1em;height:1.1em;vertical-align:middle;margin-right:3px;';
        icon.onerror = () => icon.remove();
        row.appendChild(icon);
      });
    }

 if (window.customBadges && msg.userId) {
   window.customBadges.getBadgesForUser(msg.userId).forEach((b) => {
     const icon = document.createElement('img');
     icon.src = b.url;
     icon.alt = b.title;
     icon.title = b.title + ' (Browserino)';
     icon.style.cssText = 'width:1.1em;height:1.1em;vertical-align:middle;margin-right:3px;';
     row.appendChild(icon);
   });
 }

    const pronounsOn =
      !rowCfg || !rowCfg.chat || rowCfg.chat.showPronouns !== false;
    if (pronounsOn && window.twitchPronouns && msg.userName) {
      const pronounBadge = document.createElement('span');
      pronounBadge.style.cssText =
        'display:none;font-size:0.78em;padding:0 4px;margin-right:4px;border-radius:3px;border:1px solid #3f3f46;color:#c8c8d0;background:#232328;vertical-align:middle;';
      row.appendChild(pronounBadge);

      window.twitchPronouns.ensureUserPronoun(msg.userName, (label) => {
        pronounBadge.textContent = label;
        pronounBadge.style.display = 'inline-block';
      });
    }

    if (msg.userName) {
      const userSpan = document.createElement('span');
      userSpan.className = 'username';
      userSpan.style.cursor = 'pointer';
      userSpan.style.display = 'inline-block';
      userSpan.style.fontWeight = '700';
      userSpan.style.color = msg.color || '#9147ff';
      userSpan.textContent = `${msg.userName}: `;
      row.appendChild(userSpan);

      const paintsEnabled =
        !rowCfg || !rowCfg.emotes || rowCfg.emotes.enable7tvPaints !== false;
      if (paintsEnabled && window.sevenTvCosmetics && msg.userId) {
        window.sevenTvCosmetics.ensureUserCosmetics(msg.userId, ({ paint, badge }) => {
          if (paint) {
            window.sevenTvCosmetics.applyPaintToElement(userSpan, paint);
          }
          if (badge && userSpan.parentNode === row) {
            const bImg = document.createElement('img');
            bImg.src = badge.url;
            bImg.alt = badge.title;
            bImg.title = badge.title + ' (7TV)';
            bImg.style.cssText =
              'width:1.1em;height:1.1em;vertical-align:middle;margin-right:3px;';
            row.insertBefore(bImg, userSpan);
          }
        });
      }

    }

    appendRichText(row, msg);

    if (msg.deleted) {
      applyDeletedStyle(row, msg);
    }

    const cfg = window.chatterinoSettings ? window.chatterinoSettings.get() : null;
    if (cfg && cfg.highlights && !msg.deleted) {
      const msgText = String(msg.text || msg.systemMessage || '');
      let matchedColor = null;
      let shouldBeep = false;

      if (cfg.highlights.highlightOwnName && window.twitchChat && window.twitchChat.currentUser) {
        const ownLogin = String(window.twitchChat.currentUser.login || '').toLowerCase();
        if (ownLogin && msgText.toLowerCase().includes(ownLogin)) {
          matchedColor = '#ff4f4d';
        }
      }

      const rules = Array.isArray(cfg.highlights.rules) ? cfg.highlights.rules : [];
      for (const rule of rules) {
        const phrase = String((rule && rule.phrase) || '').trim();
        if (!phrase) continue;
        const hit = rule.caseSensitive
          ? msgText.includes(phrase)
          : msgText.toLowerCase().includes(phrase.toLowerCase());
        if (hit) {
          matchedColor = rule.color || '#9147ff';
          if (rule.sound) shouldBeep = true;
          break;
        }
      }

      if (matchedColor) {
        row.style.borderLeft = '3px solid ' + matchedColor;
        row.style.background = matchedColor + '26';
        row.style.paddingLeft = '6px';

        if (shouldBeep && !msg.historical && !msg._beeped) {
          msg._beeped = true;
          try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
              const ctx = new AudioCtx();
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.value = 660;
              gain.gain.value = 0.06;
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.12);
            }
          } catch {
            // Audio ggf. vor erstem Klick blockiert
          }
        }
      }
    }

    return row;
  }

  function isSystemTabVisible(tabId) {
    const cfg = window.chatterinoSettings ? window.chatterinoSettings.get() : null;
    if (tabId === 'merged') {
      return !cfg || !cfg.chat || cfg.chat.showMergedTab !== false;
    }
    if (tabId === 'mentions') {
      return !cfg || !cfg.chat || cfg.chat.showMentionsTab !== false;
    }
    return true;
  }

  function getOrderedTabIds() {
    const keys = Object.keys(chatState.splits).filter(isSystemTabVisible);
    let saved = [];
    try {
      const raw = JSON.parse(localStorage.getItem(TAB_ORDER_KEY) || '[]');
      if (Array.isArray(raw)) saved = raw;
    } catch {
      saved = [];
    }
    const ordered = saved.filter((id) => keys.includes(id));
    keys.forEach((id) => {
      if (!ordered.includes(id)) ordered.push(id);
    });
    return ordered;
  }

  function renderTabBar() {
    if (!tabBar) return;
    tabBar.innerHTML = '';

    getOrderedTabIds().forEach((tabId) => {
      const splitData = chatState.splits[tabId];
      if (!splitData) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tabBar-btn';
      btn.draggable = true;
      btn.dataset.tabId = tabId;
      btn.style.display = 'inline-flex';
      btn.style.alignItems = 'center';
      btn.style.gap = '5px';

      const unread = splitData.unread || 0;
      const baseLabel = tabId === 'mentions' ? '@Mentions' : tabId;
      const liveInfo = liveChannels.get(tabId);
      if (liveInfo && tabId !== 'merged' && tabId !== 'mentions') {
        const liveDot = document.createElement('span');
        liveDot.title =
          'LIVE' +
          (liveInfo.game ? ' • ' + liveInfo.game : '') +
          (liveInfo.viewers ? ' (' + liveInfo.viewers + ')' : '') +
          (liveInfo.title ? '\n' + liveInfo.title : '');
        liveDot.style.cssText =
          'width:7px;height:7px;border-radius:50%;background:#eb0400;display:inline-block;flex-shrink:0;';
        btn.appendChild(liveDot);
      }

      const labelSpan = document.createElement('span');
      labelSpan.textContent = unread > 0 ? `${baseLabel} (${unread})` : baseLabel;
      btn.appendChild(labelSpan);

      if (tabId !== 'merged' && tabId !== 'mentions') {
        const closeIcon = document.createElement('span');
        closeIcon.textContent = '×';
        closeIcon.title = `#${tabId} schließen`;
        closeIcon.style.cssText = 'opacity:0.65;font-weight:700;padding:0 2px;cursor:pointer;';
        closeIcon.addEventListener('mouseenter', () => {
          closeIcon.style.opacity = '1';
          closeIcon.style.color = '#ff8a8a';
        });
        closeIcon.addEventListener('mouseleave', () => {
          closeIcon.style.opacity = '0.65';
          closeIcon.style.color = '';
        });
        closeIcon.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof deleteChannel === 'function') {
            deleteChannel(tabId);
          } else if (typeof window.removeChannel === 'function') {
            window.removeChannel(tabId);
          }
        });
        btn.appendChild(closeIcon);
      }

      btn.onclick = () => {
        splitData.unread = 0;
        chatState.activeTab = tabId;
        renderTabBar();
        renderChatContainer();
      };

      btn.addEventListener('dragstart', (e) => {
        draggedTabId = tabId;
        btn.style.opacity = '0.45';
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', tabId);
        }
      });

      btn.addEventListener('dragend', () => {
        draggedTabId = null;
        btn.style.opacity = '';
      });

      btn.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      });

      btn.addEventListener('drop', (e) => {
        e.preventDefault();
        const fromId = draggedTabId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
        if (!fromId || fromId === tabId) return;

        const order = getOrderedTabIds();
        const fromIdx = order.indexOf(fromId);
        const toIdx = order.indexOf(tabId);
        if (fromIdx === -1 || toIdx === -1) return;

        order.splice(fromIdx, 1);
        order.splice(toIdx, 0, fromId);
        localStorage.setItem(TAB_ORDER_KEY, JSON.stringify(order));
        renderTabBar();
      });

      if (tabId === chatState.activeTab) {
        btn.classList.add('active');
      }

      let touchHoldTimer = null;
      let touchDragging = false;
      let touchMoved = false;
      let touchStartX = 0;
      let touchStartY = 0;

      btn.addEventListener(
        'touchstart',
        (e) => {
          if (!e.touches || e.touches.length !== 1) return;
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
          touchDragging = false;
          touchMoved = false;

          clearTimeout(touchHoldTimer);
          touchHoldTimer = setTimeout(() => {
            touchDragging = true;
            btn.style.opacity = '0.5';
            btn.style.outline = '1px solid #4a90e2';
            if (navigator.vibrate) navigator.vibrate(15);
          }, 220);
        },
        { passive: true }
      );

      btn.addEventListener(
        'touchmove',
        (e) => {
          if (!e.touches || e.touches.length !== 1) return;
          const dx = Math.abs(e.touches[0].clientX - touchStartX);
          const dy = Math.abs(e.touches[0].clientY - touchStartY);

          if (!touchDragging) {
            if (dx > 8 || dy > 8) {
              clearTimeout(touchHoldTimer);
            }
            return;
          }

          touchMoved = true;
          e.preventDefault();
        },
        { passive: false }
      );

      btn.addEventListener('touchend', (e) => {
        clearTimeout(touchHoldTimer);
        if (!touchDragging) return;

        touchDragging = false;
        btn.style.opacity = '';
        btn.style.outline = '';

        const touch = e.changedTouches && e.changedTouches[0];
        if (!touch || !touchMoved) return;

        const targetEl = document.elementFromPoint(touch.clientX, touch.clientY);
        const targetBtn = targetEl && targetEl.closest ? targetEl.closest('.tabBar-btn') : null;
        const toId = targetBtn && targetBtn.dataset ? targetBtn.dataset.tabId : null;
        if (!toId || toId === tabId) return;

        const order = getOrderedTabIds();
        const fromIdx = order.indexOf(tabId);
        const toIdx = order.indexOf(toId);
        if (fromIdx === -1 || toIdx === -1) return;

        order.splice(fromIdx, 1);
        order.splice(toIdx, 0, tabId);
        localStorage.setItem(TAB_ORDER_KEY, JSON.stringify(order));
        renderTabBar();
      });

      btn.addEventListener('touchcancel', () => {
        clearTimeout(touchHoldTimer);
        touchDragging = false;
        btn.style.opacity = '';
        btn.style.outline = '';
      });

      tabBar.appendChild(btn);
    });
  }

  function renderChatContainer() {
    if (!chatContainer) return;
    chatContainer.innerHTML = '';

    const splitData = chatState.splits[chatState.activeTab];
    if (!splitData) return;

    const frag = document.createDocumentFragment();
    splitData.messages.forEach((msg) => {
      if (msg.deleted && chatState.hideDeleted) return;
      frag.appendChild(buildMessageRow(msg, Boolean(splitData.isMerged)));
    });
    chatContainer.appendChild(frag);

    renderPinnedBanner();
    if (splitData.autoScroll) {
      scheduleScrollToBottom();
    }
  }

  function appendToActiveDom(msg, isMerged) {
    if (!chatContainer) return;
    if (msg.deleted && chatState.hideDeleted) return;

    chatContainer.appendChild(buildMessageRow(msg, isMerged));
    while (chatContainer.children.length > MAX_MESSAGES) {
      chatContainer.removeChild(chatContainer.firstElementChild);
    }
    scheduleScrollToBottom();
  }

  function addMessage(splitId, message) {
    const id = String(splitId || 'merged').toLowerCase();
    if (!chatState.splits[id]) {
      chatState.splits[id] = { messages: [], unread: 0, autoScroll: true, channelId: id };
    }

    const target = chatState.splits[id];
    target.messages.push(message);
    if (target.messages.length > MAX_MESSAGES) {
      target.messages.shift();
    }

    if (id !== 'merged' && id !== 'mentions' && chatState.splits.merged) {
      chatState.splits.merged.messages.push(message);
      if (chatState.splits.merged.messages.length > MAX_MESSAGES) {
        chatState.splits.merged.messages.shift();
      }
    }

    if (chatState.activeTab === id) {
      appendToActiveDom(message, false);
    } else {
      target.unread = (target.unread || 0) + 1;
    }

    if (id !== 'merged' && id !== 'mentions' && chatState.splits.merged) {
      if (chatState.activeTab === 'merged') {
        appendToActiveDom(message, true);
      } else {
        chatState.splits.merged.unread = (chatState.splits.merged.unread || 0) + 1;
      }
    }

    if (id !== 'mentions' && chatState.splits.mentions && matchesMentionOrHighlight(message)) {
      const mentionsSplit = chatState.splits.mentions;
      mentionsSplit.messages.push(message);
      if (mentionsSplit.messages.length > MAX_MESSAGES) {
        mentionsSplit.messages.shift();
      }
      if (chatState.activeTab === 'mentions') {
        appendToActiveDom(message, true);
      } else {
        mentionsSplit.unread = (mentionsSplit.unread || 0) + 1;
      }
    }

    scheduleTabBarRender();
  }

  function markMessageDeleted(splitId, predicate, reason = 'single') {
    [splitId, 'merged', 'mentions'].forEach((key) => {
      const splitData = chatState.splits[key];
      if (!splitData) return;
      splitData.messages.forEach((msg) => {
        if (predicate(msg)) {
          msg.deleted = true;
          msg.deletedReason = reason;
          if (chatState.activeTab === key && chatContainer && msg.id) {
            const el = chatContainer.querySelector(`[data-msg-id="${CSS.escape(String(msg.id))}"]`);
            if (el) {
              if (chatState.hideDeleted) el.remove();
              else applyDeletedStyle(el, msg);
            }
          }
        }
      });
    });
  }

  function addChannel(rawName) {
    const login = String(rawName || '').trim().replace(/^#/, '').toLowerCase();
    if (!login || login === 'merged' || login === 'mentions') return;

    if (!chatState.splits[login]) {
      chatState.splits[login] = {
        messages: [],
        unread: 0,
        autoScroll: true,
        channelId: login
      };
    }

    chatState.activeTab = login;
    renderTabBar();
    renderChatContainer();
refreshLiveStatuses();
  }

  if (chatContainer) {
    chatContainer.addEventListener('click', (e) => {
      const userEl = e.target.closest('.username');
      if (!userEl) return;
      const row = userEl.closest('.message');
      if (!row) return;

      const msgId = row.dataset.msgId;
      const splitData = chatState.splits[chatState.activeTab];
      const msg =
        splitData && Array.isArray(splitData.messages)
          ? splitData.messages.find((m) => String(m.id) === String(msgId))
          : null;

      if (msg && typeof window.openUserCard === 'function') {
        window.openUserCard(msg);
      }
    });

    chatContainer.addEventListener(
      'scroll',
      () => {
        const splitData = chatState.splits[chatState.activeTab];
        if (!splitData) return;
        const dist = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight;
        splitData.autoScroll = dist < 48;
        if (jumpToBottomBtn) {
          jumpToBottomBtn.classList.toggle('active', !splitData.autoScroll);
        }
      },
      { passive: true }
    );
  }

  if (jumpToBottomBtn) {
    jumpToBottomBtn.addEventListener('click', () => {
      const splitData = chatState.splits[chatState.activeTab];
      if (splitData) splitData.autoScroll = true;
      scheduleScrollToBottom();
      jumpToBottomBtn.classList.remove('active');
    });
  }

  if (closeModal && settingsModal) {
    closeModal.addEventListener('click', () => settingsModal.classList.add('hidden'));
  }

  try {
    const saved = JSON.parse(localStorage.getItem('chatterino_channels_v1') || '[]');
    if (Array.isArray(saved)) {
      saved.forEach((ch) => {
        const login = String(ch || '').trim().toLowerCase();
        if (login && login !== 'merged' && login !== 'mentions' && !chatState.splits[login]) {
          chatState.splits[login] = {
            messages: [],
            unread: 0,
            autoScroll: true,
            channelId: login
          };
        }
      });
    }
  } catch {
    // gespeicherte Liste ignorieren, falls ungültig
  }

  window.addMessage = addMessage;
  window.markMessageDeleted = markMessageDeleted;
  window.addChannel = addChannel;
  window.getActiveTab = () => chatState.activeTab;
  window.getSplitData = (id) => chatState.splits[id] || null;
  window.removeChannel = (login) => {
    delete chatState.splits[login];
    if (chatState.activeTab === login) chatState.activeTab = 'merged';
    renderTabBar();
    renderChatContainer();
  };

  window.addEventListener('chatterino:settings-changed', () => {
    const visible = getOrderedTabIds();
    if (!isSystemTabVisible(chatState.activeTab) && visible.length) {
      chatState.activeTab = visible[0];
    }
    renderTabBar();
    renderChatContainer();
  });
  function buildEmotePageUrl(source, id, code, imgUrl) {
    const src = String(source || '').toLowerCase();
    const cleanId = String(id || '').trim();
    const cleanCode = encodeURIComponent(String(code || '').trim());

    if (src.includes('7tv') && cleanId) {
      return 'https://' + '7tv.app' + '/emotes/' + encodeURIComponent(cleanId);
    }
    if (src.includes('bttv') && cleanId) {
      return 'https://' + 'betterttv.com' + '/emotes/' + encodeURIComponent(cleanId);
    }
    if (src.includes('ffz') && cleanId) {
      return 'https://' + 'frankerfacez.com' + '/emoticon/' + encodeURIComponent(cleanId);
    }
    if (src.includes('twitch') && cleanId) {
      return (
        'https://' +
        'static-cdn.jtvnw.net' +
        '/emoticons/v2/' +
        encodeURIComponent(cleanId) +
        '/default/dark/3.0'
      );
    }
    if (src.includes('7tv')) {
      return 'https://' + '7tv.app' + '/emotes?query=' + cleanCode;
    }
    return imgUrl || '';
  }

  let emoteMenuEl = null;

  function closeEmoteMenu() {
    if (emoteMenuEl) emoteMenuEl.style.display = 'none';
  }

  function openEmoteMenu(imgEl) {
    if (!emoteMenuEl) {
      emoteMenuEl = document.createElement('div');
      emoteMenuEl.id = 'emoteActionMenu';
      emoteMenuEl.style.cssText =
        'position:fixed;z-index:10050;min-width:190px;max-width:250px;padding:10px;background:#18181b;color:#efeff1;border:1px solid #3a3a44;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,0.65);font-size:12px;display:none;flex-direction:column;gap:8px;';
      document.body.appendChild(emoteMenuEl);
    }

    const code = imgEl.dataset.emoteCode || '';
    const id = imgEl.dataset.emoteId || '';
    const source = imgEl.dataset.emoteSource || 'Emote';
    const imgUrl = imgEl.dataset.emoteUrl || imgEl.src || '';
    const pageUrl = buildEmotePageUrl(source, id, code, imgUrl);

    emoteMenuEl.innerHTML = '';

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;gap:10px;';

    const bigPreview = document.createElement('img');
    bigPreview.src = imgUrl;
    bigPreview.alt = code;
    bigPreview.style.cssText = 'width:48px;height:48px;object-fit:contain;flex-shrink:0;';

    const meta = document.createElement('div');
    const nameEl = document.createElement('div');
    nameEl.style.cssText = 'font-weight:700;word-break:break-word;';
    nameEl.textContent = code;
    const srcEl = document.createElement('div');
    srcEl.style.cssText = 'color:#9e9ea8;font-size:11px;';
    srcEl.textContent = source.toUpperCase();
    meta.append(nameEl, srcEl);
    head.append(bigPreview, meta);
    emoteMenuEl.appendChild(head);

    if (pageUrl) {
      const openLink = document.createElement('a');
      openLink.href = pageUrl;
      openLink.target = '_blank';
      openLink.rel = 'noopener noreferrer';
      openLink.textContent =
        source.toLowerCase().includes('twitch')
          ? 'Großbild öffnen ↗'
          : 'Auf ' + source.toUpperCase() + ' öffnen ↗';
      openLink.style.cssText =
        'display:block;padding:5px 8px;background:#2b2b33;color:#bf94ff;text-decoration:none;border-radius:4px;text-align:center;';
      openLink.addEventListener('click', (e) => {
        const opener = window.__TAURI__ && window.__TAURI__.opener;
        if (opener && typeof opener.openUrl === 'function') {
          e.preventDefault();
          opener.openUrl(pageUrl).catch(() => {});
        }
        closeEmoteMenu();
      });
      emoteMenuEl.appendChild(openLink);
    }

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.textContent = 'Emote-Name kopieren';
    copyBtn.style.cssText =
      'padding:5px 8px;background:#232328;color:#efeff1;border:1px solid #3a3a44;border-radius:4px;cursor:pointer;';
    copyBtn.onclick = () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      closeEmoteMenu();
    };
    emoteMenuEl.appendChild(copyBtn);

    const rect = imgEl.getBoundingClientRect();
    const left = Math.min(window.innerWidth - 220, Math.max(8, rect.left));
    const top = Math.min(window.innerHeight - 170, Math.max(8, rect.bottom + 6));
    emoteMenuEl.style.left = left + 'px';
    emoteMenuEl.style.top = top + 'px';
    emoteMenuEl.style.display = 'flex';
  }

  const chatElForEmotes = document.getElementById('chatContainer');
  if (chatElForEmotes) {
    chatElForEmotes.addEventListener('click', (e) => {
      const target = e.target;
      if (target && target.tagName === 'IMG' && target.dataset && target.dataset.emoteCode) {
        e.stopPropagation();
        openEmoteMenu(target);
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (emoteMenuEl && emoteMenuEl.style.display === 'flex' && !emoteMenuEl.contains(e.target)) {
      closeEmoteMenu();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeEmoteMenu();
  });

  renderTabBar();
  renderChatContainer();
  setTimeout(refreshLiveStatuses, 1500);
  setInterval(refreshLiveStatuses, 60000);

})();

