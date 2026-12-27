// twitch.js - Twitch OAuth, Helix Chat API & Robotty Recent Messages

(function () {
  'use strict';

  const TOKEN_KEY = 'chatterino_twitch_token_v1';
  const CLIENT_ID_KEY = 'chatterino_twitch_client_id_v1';
  const DEFAULT_CLIENT_ID = 'ijy5rds87qhfeyoxo284eueaan5lnv';
  const SCOPES = [
    'user:read:chat',
    'user:write:chat',
    'moderator:manage:chat_messages',
    'moderator:manage:banned_users',
    'channel:read:redemptions'
  ];

  function parseIrcTags(rawTags) {
    const tags = {};
    if (!rawTags) return tags;
    rawTags.split(';').forEach((pair) => {
      const idx = pair.indexOf('=');
      if (idx === -1) return;
      const key = pair.slice(0, idx);
      const val = pair
        .slice(idx + 1)
        .replace(/\\s/g, ' ')
        .replace(/\\:/g, ';')
        .replace(/\\\\/g, '\\');
      tags[key] = val;
    });
    return tags;
  }

  function parseRobottyLine(line, fallbackChannel) {
    let rest = String(line || '');
    let tags = {};
    if (rest.startsWith('@')) {
      const spaceIdx = rest.indexOf(' ');
      if (spaceIdx === -1) return null;
      tags = parseIrcTags(rest.slice(1, spaceIdx));
      rest = rest.slice(spaceIdx + 1);
    }

    const privMatch = rest.match(/^:([^!]+)![^ ]+ PRIVMSG #([^ ]+) :(.*)$/);
    if (privMatch) {
      const login = privMatch[1];
      const channelLogin = (privMatch[2] || fallbackChannel).toLowerCase();
      const text = privMatch[3];
      return {
        type: 'message',
        data: {
          id: tags.id || `rm-${Date.now()}-${Math.random()}`,
          channelLogin,
          userId: tags['user-id'] || '',
          userName: tags['display-name'] || login,
          color: tags.color || '#9147ff',
          badges: window.twitchBadges ? window.twitchBadges.parseIrcBadges(tags.badges) : [],
          text,
          reply: tags['reply-parent-msg-id']
            ? {
                parentMessageId: tags['reply-parent-msg-id'],
                parentUserName: tags['reply-parent-display-name'] || tags['reply-parent-user-login'] || '',
                parentMessageBody: tags['reply-parent-msg-body'] || ''
              }
            : null,
          timestamp: Number(tags['rm-received-ts'] || tags['tmi-sent-ts'] || Date.now()),
          historical: true
        }
      };
    }
    const noticeMatch = rest.match(/USERNOTICE #([^ ]+)(?: :(.*))?$/);
    if (noticeMatch) {
      const msgId = tags['msg-id'] || '';
      const allowed = [
        'sub',
        'resub',
        'subgift',
        'submysterygift',
        'giftpaidupgrade',
        'primepaidupgrade'
      ];
      if (allowed.includes(msgId)) {
        return {
          type: 'message',
          data: {
            id: tags.id || `un-${Date.now()}-${Math.random()}`,
            channelLogin: (noticeMatch[1] || fallbackChannel).toLowerCase(),
            userId: tags['user-id'] || '',
            userName: tags['display-name'] || tags.login || '',
            color: tags.color || '#9147ff',
            badges: window.twitchBadges ? window.twitchBadges.parseIrcBadges(tags.badges) : [],
            systemMessage: tags['system-msg'] || msgId,
            text: noticeMatch[2] || '',
            isSubAlert: true,
            timestamp: Number(tags['rm-received-ts'] || tags['tmi-sent-ts'] || Date.now()),
            historical: true
          }
        };
      }
    }

    const clearMsgMatch = rest.match(/CLEARMSG #([^ ]+)/);
    if (clearMsgMatch && tags['target-msg-id']) {
      return {
        type: 'delete_single',
        channelLogin: (clearMsgMatch[1] || fallbackChannel).toLowerCase(),
        messageId: tags['target-msg-id']
      };
    }

    const clearChatMatch = rest.match(/CLEARCHAT #([^ ]+)(?: :([^ ]+))?/);
    if (clearChatMatch) {
      return {
        type: 'clear_chat',
        channelLogin: (clearChatMatch[1] || fallbackChannel).toLowerCase(),
        targetUserId: tags['target-user-id'] || null
      };
    }

    return null;
  }

  class TwitchChat {
    constructor(clientId, scopes, redirectUri) {
      this.clientId = clientId || localStorage.getItem(CLIENT_ID_KEY) || DEFAULT_CLIENT_ID;
      this.scopes = scopes || SCOPES;
      this.redirectUri = redirectUri || window.location.origin;
      this.token = localStorage.getItem(TOKEN_KEY) || null;
      this.currentUser = null;
    }

    setClientId(clientId) {
      this.clientId = String(clientId || '').trim();
      localStorage.setItem(CLIENT_ID_KEY, this.clientId);
    }

    startLogin() {
      if (!this.clientId) {
        const entered = window.prompt('Bitte deine öffentliche Twitch Client-ID eingeben:');
        if (!entered || !entered.trim()) return;
        this.setClientId(entered.trim());
      }

      const authUrl = new URL('https://' + 'id.twitch.tv' + '/oauth2/authorize');
      authUrl.searchParams.set('client_id', this.clientId);
      authUrl.searchParams.set('redirect_uri', this.redirectUri);
      authUrl.searchParams.set('response_type', 'token');
      authUrl.searchParams.set('scope', this.scopes.join(' '));
      window.location.href = authUrl.toString();
    }

    consumeTokenFromHash() {
      if (!window.location.hash || !window.location.hash.includes('access_token=')) {
        return false;
      }
      const params = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = params.get('access_token');
      if (!accessToken) return false;

      this.token = accessToken;
      localStorage.setItem(TOKEN_KEY, accessToken);
      window.history.replaceState(null, '', this.redirectUri);
      return true;
    }

    logout() {
      this.token = null;
      this.currentUser = null;
      localStorage.removeItem(TOKEN_KEY);
    }

    async fetchUser(login) {
      const url = new URL('https://' + 'api.twitch.tv' + '/helix/users');
      if (login) url.searchParams.set('login', login.toLowerCase());

      const res = await fetch(url.toString(), {
        headers: {
          'Client-Id': this.clientId,
          Authorization: 'Bearer ' + this.token
        }
      });
      if (!res.ok) throw new Error('Twitch Users API Fehler (' + res.status + ')');
      const json = await res.json();
      const user = json.data && json.data[0] ? json.data[0] : null;
      if (!login && user) this.currentUser = user;
      return user;
    }

    async sendMessage(broadcasterId, senderId, message, replyParentMessageId) {
      const payload = {
        broadcaster_id: broadcasterId,
        sender_id: senderId || (this.currentUser && this.currentUser.id),
        message
      };
      if (replyParentMessageId) {
        payload.reply_parent_message_id = replyParentMessageId;
      }

      const res = await fetch('https://' + 'api.twitch.tv' + '/helix/chat/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Client-Id': this.clientId,
          Authorization: 'Bearer ' + this.token
        },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Senden fehlgeschlagen (' + res.status + ')');
      return res.json();
    }

    async getChatHistory(channelLogin, limit = 500) {
      const clean = String(channelLogin || '').trim().replace(/^#/, '').toLowerCase();
      if (!clean) return [];

      const url = new URL(
        'https://' + 'recent-messages.robotty.de' + '/api/v2/recent-messages/' + encodeURIComponent(clean)
      );
      url.searchParams.set('limit', String(limit));

      const res = await fetch(url.toString());
      if (!res.ok) throw new Error('Robotty History Fehler (' + res.status + ')');
      const json = await res.json();
      if (!json || !Array.isArray(json.messages)) return [];

      const events = json.messages
        .map((line) => parseRobottyLine(line, clean))
        .filter(Boolean);

      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      const filtered = events.filter(
        (ev) => ev.type !== 'message' || !ev.data.timestamp || ev.data.timestamp >= cutoff
      );

      if (typeof window.addMessage === 'function') {
        filtered.forEach((ev) => {
          if (ev.type === 'message') {
            window.addMessage(clean, ev.data);
          } else if (ev.type === 'delete_single' && typeof window.markMessageDeleted === 'function') {
            window.markMessageDeleted(clean, (m) => m.id === ev.messageId, 'single');
          } else if (ev.type === 'clear_chat' && typeof window.markMessageDeleted === 'function') {
            if (ev.targetUserId) {
              window.markMessageDeleted(clean, (m) => m.userId === ev.targetUserId, 'user_clear');
            } else {
              window.markMessageDeleted(clean, () => true, 'room_clear');
            }
          }
        });
      }

      return filtered;
    }
  }

  function mountLoginButton(twitch) {
    const host = document.getElementById('tabBar') || document.body;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'twitchLoginBtn';
    btn.className = 'tabBar-btn twitch-login-btn';
    btn.style.marginLeft = 'auto';

    function updateLabel() {
      if (twitch.currentUser) {
        btn.textContent = 'Twitch: ' + twitch.currentUser.display_name + ' (Logout)';
      } else if (twitch.token) {
        btn.textContent = 'Twitch verbunden (Logout)';
      } else {
        btn.textContent = 'Twitch Login';
      }
    }

    btn.addEventListener('click', () => {
      if (twitch.token) {
        twitch.logout();
        updateLabel();
      } else {
        twitch.startLogin();
      }
    });

    updateLabel();
    host.appendChild(btn);
    return updateLabel;
  }

  const twitch = new TwitchChat();
  twitch.consumeTokenFromHash();
  const refreshLoginBtn = mountLoginButton(twitch);

  if (twitch.token && twitch.clientId) {
    twitch
      .fetchUser()
      .then(() => refreshLoginBtn())
      .catch(() => {
        twitch.logout();
        refreshLoginBtn();
      });
  }

  window.twitchChat = twitch;
  window.onChannelAdded = (login) => {
    twitch.getChatHistory(login, 500).catch(() => {});
  };
})();
