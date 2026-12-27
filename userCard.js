// userCard.js - Usercard beim Klick auf einen Nutzernamen inkl. Mod-Aktionen & Verlauf

(function () {
  'use strict';

  const HELIX_BASE = 'https://' + 'api.twitch.tv' + '/helix';
  let cardEl = null;

  function ensureCardElement() {
    if (cardEl) return cardEl;
    cardEl = document.createElement('aside');
    cardEl.id = 'userCardPopup';
    cardEl.style.cssText = [
      'position:fixed',
      'right:16px',
      'bottom:58px',
      'width:340px',
      'max-width:calc(100vw - 32px)',
      'max-height:60vh',
      'display:none',
      'flex-direction:column',
      'background:#18181b',
      'color:#efeff1',
      'border:1px solid #3a3a44',
      'border-radius:8px',
      'box-shadow:0 8px 28px rgba(0,0,0,0.55)',
      'z-index:9999',
      'overflow:hidden',
      'font-size:13px'
    ].join(';');
    document.body.appendChild(cardEl);
    return cardEl;
  }

  function closeUserCard() {
    if (cardEl) cardEl.style.display = 'none';
  }

  function formatTime(ts) {
    const d = new Date(ts || Date.now());
    return (
      String(d.getHours()).padStart(2, '0') +
      ':' +
      String(d.getMinutes()).padStart(2, '0')
    );
  }

  async function resolveBroadcasterId(channelLogin) {
    const tc = window.twitchChat;
    if (!tc || !tc.token || !tc.clientId || !channelLogin) return null;
    const user = await tc.fetchUser(channelLogin).catch(() => null);
    return user ? user.id : null;
  }

  async function deleteSingleMessage(channelLogin, messageId, statusEl) {
    const cleanMsgId = String(messageId || '').trim();
    if (!cleanMsgId) {
      if (statusEl) statusEl.textContent = 'Fehler: Leere messageId abgelehnt.';
      return;
    }

    const tc = window.twitchChat;
    if (!tc || !tc.token || !tc.clientId || !tc.currentUser) {
      if (statusEl) statusEl.textContent = 'Bitte zuerst mit Twitch einloggen.';
      return;
    }

    const bId = await resolveBroadcasterId(channelLogin);
    if (!bId) {
      if (statusEl) statusEl.textContent = 'Kanal-ID konnte nicht geladen werden.';
      return;
    }

    const url =
      HELIX_BASE +
      '/moderation/chat?broadcaster_id=' +
      encodeURIComponent(bId) +
      '&moderator_id=' +
      encodeURIComponent(tc.currentUser.id) +
      '&message_id=' +
      encodeURIComponent(cleanMsgId);

    const res = await fetch(url, {
      method: 'DELETE',
      headers: {
        'Client-Id': tc.clientId,
        Authorization: 'Bearer ' + tc.token
      }
    });

    if (!res.ok) {
      if (statusEl) statusEl.textContent = 'Löschen fehlgeschlagen (HTTP ' + res.status + ').';
      return;
    }

    if (typeof window.markMessageDeleted === 'function') {
      window.markMessageDeleted(channelLogin, (m) => m.id === cleanMsgId, 'single');
    }
    if (statusEl) statusEl.textContent = 'Nachricht gelöscht.';
  }

  async function runBanOrTimeout(channelLogin, targetUserId, durationSeconds, statusEl) {
    const tc = window.twitchChat;
    if (!tc || !tc.token || !tc.clientId || !tc.currentUser) {
      if (statusEl) statusEl.textContent = 'Bitte zuerst mit Twitch einloggen.';
      return;
    }
    if (!targetUserId) {
      if (statusEl) statusEl.textContent = 'Keine Twitch-User-ID für diesen Nutzer vorhanden.';
      return;
    }

    const bId = await resolveBroadcasterId(channelLogin);
    if (!bId) {
      if (statusEl) statusEl.textContent = 'Kanal-ID konnte nicht geladen werden.';
      return;
    }

    const url =
      HELIX_BASE +
      '/moderation/bans?broadcaster_id=' +
      encodeURIComponent(bId) +
      '&moderator_id=' +
      encodeURIComponent(tc.currentUser.id);

    const bodyData = { user_id: String(targetUserId) };
    if (typeof durationSeconds === 'number' && durationSeconds > 0) {
      bodyData.duration = durationSeconds;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Client-Id': tc.clientId,
        Authorization: 'Bearer ' + tc.token
      },
      body: JSON.stringify({ data: bodyData })
    });

    if (!res.ok) {
      if (statusEl) statusEl.textContent = 'Mod-Aktion fehlgeschlagen (HTTP ' + res.status + ').';
      return;
    }

    if (typeof window.markMessageDeleted === 'function') {
      window.markMessageDeleted(
        channelLogin,
        (m) => String(m.userId) === String(targetUserId),
        'user_clear'
      );
    }
    if (statusEl) {
      statusEl.textContent = durationSeconds
        ? 'Timeout (' + durationSeconds + 's) ausgeführt.'
        : 'Nutzer gebannt.';
    }
  }

  async function runUnban(channelLogin, targetUserId, statusEl) {
    const tc = window.twitchChat;
    if (!tc || !tc.token || !tc.clientId || !tc.currentUser || !targetUserId) {
      if (statusEl) statusEl.textContent = 'Login oder User-ID fehlt.';
      return;
    }

    const bId = await resolveBroadcasterId(channelLogin);
    if (!bId) {
      if (statusEl) statusEl.textContent = 'Kanal-ID konnte nicht geladen werden.';
      return;
    }

    const url =
      HELIX_BASE +
      '/moderation/bans?broadcaster_id=' +
      encodeURIComponent(bId) +
      '&moderator_id=' +
      encodeURIComponent(tc.currentUser.id) +
      '&user_id=' +
      encodeURIComponent(targetUserId);

    const res = await fetch(url, {
      method: 'DELETE',
      headers: {
        'Client-Id': tc.clientId,
        Authorization: 'Bearer ' + tc.token
      }
    });

    if (!res.ok) {
      if (statusEl) statusEl.textContent = 'Unban fehlgeschlagen (HTTP ' + res.status + ').';
      return;
    }
    if (statusEl) statusEl.textContent = 'Unban ausgeführt.';
  }

  function makeActionBtn(label, bg, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText =
      'padding:4px 7px;border:1px solid #46464f;border-radius:4px;color:#fff;cursor:pointer;font-size:12px;background:' +
      bg;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function openUserCard(msg) {
    if (!msg) return;
    const card = ensureCardElement();
    card.innerHTML = '';

    const channelLogin = String(msg.channelLogin || '').toLowerCase();
    const targetUserId = msg.userId || '';
    const targetName = msg.userName || 'Unbekannt';

    // Kopfzeile
    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;align-items:center;gap:8px;padding:8px 10px;background:#23232a;border-bottom:1px solid #3a3a44;';

    const titleWrap = document.createElement('div');
    titleWrap.style.flex = '1';

    const nameEl = document.createElement('div');
    nameEl.style.fontWeight = '700';
    nameEl.style.fontSize = '14px';
    const stv = window.sevenTv;
    const paint = msg.paint || (stv && stv.getPaintForUser(targetUserId));
    if (stv && paint) {
      Object.assign(nameEl.style, stv.paintToCss(paint, msg.color || '#9147ff'));
    } else {
      nameEl.style.color = msg.color || '#9147ff';
    }
    nameEl.textContent = targetName;
    titleWrap.appendChild(nameEl);

    const subEl = document.createElement('div');
    subEl.style.fontSize = '11px';
    subEl.style.color = '#adadb8';
    subEl.textContent = '#' + channelLogin + (targetUserId ? ' • ID: ' + targetUserId : '');
    titleWrap.appendChild(subEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.style.cssText =
      'background:transparent;border:0;color:#efeff1;font-size:18px;cursor:pointer;padding:0 4px;';
    closeBtn.addEventListener('click', closeUserCard);

    header.appendChild(titleWrap);
    header.appendChild(closeBtn);
    card.appendChild(header);

    // Statuszeile
    const statusEl = document.createElement('div');
    statusEl.style.cssText =
      'padding:4px 10px;font-size:11px;color:#d2b8ff;background:#141417;border-bottom:1px solid #2a2a32;min-height:16px;';
    statusEl.textContent = 'Mod-Aktionen (erfordern Mod-/Broadcaster-Rechte in #' + channelLogin + ')';

    // Mod-Buttons
    const modBar = document.createElement('div');
    modBar.style.cssText =
      'display:flex;flex-wrap:wrap;gap:5px;padding:8px 10px;border-bottom:1px solid #2f2f35;';
    modBar.appendChild(
      makeActionBtn('TO 1m', '#3a3a44', () => runBanOrTimeout(channelLogin, targetUserId, 60, statusEl))
    );
    modBar.appendChild(
      makeActionBtn('TO 10m', '#3a3a44', () => runBanOrTimeout(channelLogin, targetUserId, 600, statusEl))
    );
    modBar.appendChild(
      makeActionBtn('TO 1h', '#3a3a44', () => runBanOrTimeout(channelLogin, targetUserId, 3600, statusEl))
    );
    modBar.appendChild(
      makeActionBtn('Ban', '#7f1d1d', () => {
        if (window.confirm(targetName + ' in #' + channelLogin + ' dauerhaft bannen?')) {
          runBanOrTimeout(channelLogin, targetUserId, 0, statusEl);
        }
      })
    );
    modBar.appendChild(
      makeActionBtn('Unban', '#1f4e3d', () => runUnban(channelLogin, targetUserId, statusEl))
    );
    card.appendChild(modBar);
    card.appendChild(statusEl);

    // Letzte Nachrichten dieses Nutzers im Kanal (inkl. gelöschter Zeilen)
    const listWrap = document.createElement('div');
    listWrap.style.cssText = 'overflow-y:auto;padding:8px 10px;display:flex;flex-direction:column;gap:5px;';

    const splitData =
      typeof window.getSplitData === 'function' ? window.getSplitData(channelLogin) : null;
    const userMsgs = (splitData && Array.isArray(splitData.messages) ? splitData.messages : [])
      .filter((m) =>
        targetUserId
          ? String(m.userId) === String(targetUserId)
          : String(m.userName || '').toLowerCase() === targetName.toLowerCase()
      )
      .slice(-30)
      .reverse();

    if (!userMsgs.length) {
      const empty = document.createElement('div');
      empty.style.color = '#adadb8';
      empty.textContent = 'Keine weiteren Nachrichten im aktuellen Puffer.';
      listWrap.appendChild(empty);
    } else {
      userMsgs.forEach((m) => {
        const item = document.createElement('div');
        item.style.cssText =
          'display:flex;align-items:flex-start;gap:6px;padding-bottom:4px;border-bottom:1px solid #26262c;';

        const txt = document.createElement('span');
        txt.style.flex = '1';
        txt.style.wordBreak = 'break-word';
        txt.textContent = '[' + formatTime(m.timestamp) + '] ' + (m.text || m.systemMessage || '');
        if (m.deleted) {
          txt.style.opacity = '0.5';
          txt.style.textDecoration = 'line-through';
        }
        item.appendChild(txt);

        if (m.id && !m.deleted) {
          const delBtn = makeActionBtn('🗑', '#4a1d24', () =>
            deleteSingleMessage(channelLogin, m.id, statusEl)
          );
          delBtn.title = 'Diese Nachricht löschen';
          item.appendChild(delBtn);
        }

        listWrap.appendChild(item);
      });
    }

    card.appendChild(listWrap);
    card.style.display = 'flex';
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeUserCard();
  });

  window.openUserCard = openUserCard;
  window.closeUserCard = closeUserCard;
})();
