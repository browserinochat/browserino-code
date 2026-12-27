// extraBadges.js - Chatterino2-, FFZ-, BTTV- und DankChat-Badges (einmalig beim Start geladen)

(function () {
  'use strict';

  const badgesByUser = new Map(); // twitchUserId -> Array<{ title, url, source }>

  function addBadge(userId, badge) {
    const uid = String(userId || '').trim();
    if (!uid || !badge || !badge.url) return;
    let list = badgesByUser.get(uid);
    if (!list) {
      list = [];
      badgesByUser.set(uid, list);
    }
    if (list.some((b) => b.url === badge.url)) return;
    list.push(badge);
  }

  function normalizeUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    return u.startsWith('//') ? 'https:' + u : u;
  }

  async function loadChatterinoBadges() {
    try {
      const url = 'https://' + 'https://chatterino.com' + '/badges';
      const res = await fetch(url);
      if (!res.ok) return;
      const json = await res.json();
      const list = Array.isArray(json && json.badges) ? json.badges : [];
      list.forEach((b) => {
        const img = normalizeUrl(b && (b.image2 || b.image1 || b.image3));
        const title = String((b && (b.tooltip || b.name)) || 'Chatterino Badge');
        const users = Array.isArray(b && b.users) ? b.users : [];
        if (!img) return;
        users.forEach((uid) => {
          addBadge(uid, { title, url: img, source: 'Chatterino' });
        });
      });
    } catch {
      // Netzwerk- oder CORS-Fehler still abfangen
    }
  }

  async function loadFfzBadges() {
    try {
      const url = 'https://' + 'https://frankerfacez.com' + '/v1/badges/ids';
      const res = await fetch(url);
      if (!res.ok) return;
      const json = await res.json();
      const defs = new Map();
      const badges = Array.isArray(json && json.badges) ? json.badges : [];
      badges.forEach((b) => {
        if (!b || b.id == null) return;
        const urls = (b && b.urls) || {};
        const img = normalizeUrl(urls['2'] || urls['4'] || urls['1'] || b.image);
        if (!img) return;
        defs.set(String(b.id), {
          title: String(b.title || b.name || 'FFZ Badge'),
          url: img,
          source: 'FFZ'
        });
      });

      const usersObj = (json && json.users) || {};
      Object.entries(usersObj).forEach(([badgeId, uids]) => {
        const def = defs.get(String(badgeId));
        if (!def || !Array.isArray(uids)) return;
        uids.forEach((uid) => addBadge(uid, def));
      });
    } catch {
      // Netzwerk- oder CORS-Fehler still abfangen
    }
  }

  async function loadBttvBadges() {
    try {
      const url = 'https://' + 'api.betterttv.net' + '/3/cached/badges/twitch';
      const res = await fetch(url);
      if (!res.ok) return;
      const list = await res.json();
      if (!Array.isArray(list)) return;
      list.forEach((entry) => {
        const uid = entry && (entry.providerId || entry.id);
        const badge = entry && entry.badge;
        const img = normalizeUrl(badge && badge.svg);
        if (!uid || !img) return;
        addBadge(uid, {
          title: String(badge.description || badge.type || 'BTTV Badge'),
          url: img,
          source: 'BTTV'
        });
      });
    } catch {
      // Netzwerk- oder CORS-Fehler still abfangen
    }
  }

  async function loadDankChatBadges() {
    try {
      const url = 'https://' + 'flxrs.com' + '/api/badges';
      const res = await fetch(url);
      if (!res.ok) return;
      const list = await res.json();
      if (!Array.isArray(list)) return;
      list.forEach((b) => {
        const img = normalizeUrl(b && b.url);
        const title = String((b && b.type) || 'DankChat Badge');
        const users = Array.isArray(b && b.users) ? b.users : [];
        if (!img) return;
        users.forEach((uid) => {
          addBadge(uid, { title, url: img, source: 'DankChat' });
        });
      });
    } catch {
      // Netzwerk- oder CORS-Fehler still abfangen
    }
  }

  Promise.allSettled([
    loadChatterinoBadges(),
    loadFfzBadges(),
    loadBttvBadges(),
    loadDankChatBadges()
  ]);

  window.extraBadges = {
    getBadgesForUser: (uid) => badgesByUser.get(String(uid || '').trim()) || []
  };
})();
