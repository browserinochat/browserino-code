// customBadges.js - Eigene Badges mit manueller Admin-Prüfung

(function () {
  'use strict';

  const API_BASE =
    'https://' + 'browserino-badges.browserino.workers.dev' + '/api/badges';

  const userBadges = new Map();

  async function loadCustomBadges(forceFresh = false) {
    try {
      const url = forceFresh ? API_BASE + '?t=' + Date.now() : API_BASE;
      const res = await fetch(url);
      if (!res.ok) return;
      const json = await res.json();
      userBadges.clear();
      const users = (json && json.users) || {};
      Object.entries(users).forEach(([uid, list]) => {
        if (Array.isArray(list)) userBadges.set(String(uid), list);
      });
    } catch {
      // Läuft auch ohne API-Worker weiter
    }
  }

  async function uploadBadge(file, title, targetUserId) {
    const tc = window.twitchChat;
    if (!tc || !tc.token) throw new Error('Bitte zuerst mit Twitch einloggen.');
    if (!file || file.size > 32 * 1024) {
      throw new Error('Datei darf maximal 32 KB groß sein (PNG, WebP oder GIF).');
    }

    const imageUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
      reader.readAsDataURL(file);
    });

    const res = await fetch(API_BASE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + tc.token
      },
      body: JSON.stringify({ title, imageUrl, targetUserId })
    });
    if (!res.ok) throw new Error(await res.text());
    const result = await res.json();
    if (result.status === 'approved') {
      await loadCustomBadges();
    }
    return result;
  }

  async function fetchPending() {
    const tc = window.twitchChat;
    if (!tc || !tc.token) return { isAdmin: false, pending: [] };
    const res = await fetch(API_BASE + '/pending', {
      headers: { Authorization: 'Bearer ' + tc.token }
    });
    if (res.status === 403 || res.status === 401) {
      return { isAdmin: false, pending: [] };
    }
    if (!res.ok) throw new Error('Warteschlange konnte nicht geladen werden.');
    return res.json();
  }

  async function approveBadge(id) {
    const tc = window.twitchChat;
    if (!tc || !tc.token) throw new Error('Login erforderlich.');
    const res = await fetch(API_BASE + '/approve', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + tc.token
      },
      body: JSON.stringify({ id })
    });
    if (!res.ok) throw new Error(await res.text());
    await loadCustomBadges();
  }

  async function rejectBadge(id) {
    const tc = window.twitchChat;
    if (!tc || !tc.token) throw new Error('Login erforderlich.');
    const res = await fetch(API_BASE + '/reject', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + tc.token
      },
      body: JSON.stringify({ id })
    });
    if (!res.ok) throw new Error(await res.text());
  }

  async function deleteBadgesForUser(userId) {
    const tc = window.twitchChat;
    if (!tc || !tc.token) throw new Error('Login erforderlich.');
    const q = userId ? '?userId=' + encodeURIComponent(userId) : '';
    const res = await fetch(API_BASE + q, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + tc.token }
    });
    if (!res.ok) throw new Error(await res.text());
    await loadCustomBadges();
  }

  loadCustomBadges();

  window.customBadges = {
    loadCustomBadges,
    uploadBadge,
    fetchPending,
    approveBadge,
    rejectBadge,
    deleteBadgesForUser,
    getBadgesForUser: (uid) => userBadges.get(String(uid || '').trim()) || []
  };
})();
(function pingDailyUsage() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('browserino_ping_day') === today) return;
    let id = localStorage.getItem('browserino_client_id');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
      localStorage.setItem('browserino_client_id', id);
    }
    fetch(API_BASE.replace(/\/api\/badges$/, '/api/ping'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    })
      .then((r) => {
        if (r.ok) localStorage.setItem('browserino_ping_day', today);
      })
      .catch(() => {});
  } catch {
    // Speicher ggf. blockiert
  }
})();
