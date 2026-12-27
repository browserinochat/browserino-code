// homiesBadges.js - Alle 3 Chatterino-Homies-Badge-Listen (exakt wie in HomiesBadges.cpp)

(function () {
  'use strict';

  const HOMIES_ENDPOINTS = [
    { name: 'list', url: 'https://chatterinohomies.com/api/badges/list' },
    { name: 'badges', url: 'https://itzalex.github.io/badges' },
    { name: 'badges2', url: 'https://itzalex.github.io/badges2' }
  ];

  const userBadges = new Map(); // userId -> Array<{ title, url }>
  let loaded = false;

  function addBadge(rawUserId, badge) {
    const uid = String(rawUserId || '').trim();
    if (!uid || !badge || !badge.url) return;
    const list = userBadges.get(uid) || [];
    if (!list.some((b) => b.url === badge.url)) {
      list.push(badge);
      userBadges.set(uid, list);
    }
  }

  function parseHomiesPayload(json) {
    if (!json || !Array.isArray(json.badges)) return;

    json.badges.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const url = entry.image2 || entry.image1 || entry.image3 || '';
      if (!url) return;
      const meta = {
        title: entry.tooltip || 'Homies Badge',
        url: String(url)
      };

      // Format Liste 1 (api/badges/list): einzelnes Feld "userId"
      if (entry.userId) {
        addBadge(entry.userId, meta);
      }

      // Format Liste 2 & 3 (itzalex.github.io/badges & badges2): Array "users"
      if (Array.isArray(entry.users)) {
        entry.users.forEach((uid) => addBadge(uid, meta));
      }
    });
  }

  async function loadHomiesBadges(forceReload = false) {
    if (loaded && !forceReload) return;
    userBadges.clear();

    await Promise.all(
      HOMIES_ENDPOINTS.map(async (src) => {
        try {
          const res = await fetch(src.url);
          if (!res.ok) {
            console.warn('Homies Badges HTTP-Fehler:', src.name, res.status);
            return;
          }
          const json = await res.json();
          parseHomiesPayload(json);
        } catch (err) {
          console.warn('Homies Badges Abruf fehlgeschlagen (evtl. CORS):', src.name, err);
        }
      })
    );

    loaded = true;
    console.log('Homies Badges geladen für Nutzer-IDs:', userBadges.size);
  }

  function getBadgesForUser(userId) {
    const uid = String(userId || '').trim();
    if (!uid) return [];
    return userBadges.get(uid) || [];
  }

  loadHomiesBadges();

  window.homiesBadges = {
    loadHomiesBadges,
    getBadgesForUser
  };
})();
