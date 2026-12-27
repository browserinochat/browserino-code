// pronouns.js - Twitch Chat Pronouns (Alejo API) mit Sitzungs-Cache

(function () {
  'use strict';

  const PRONOUNS_API = 'https://' + 'pronouns.alejo.io' + '/api';
  const displayMap = new Map(); // id -> display (z. B. "sheher" -> "She/Her")
  const userCache = new Map(); // login -> string | null
  const pending = new Map(); // login -> Array<callback>

  async function loadPronounDefinitions() {
    try {
      const res = await fetch(PRONOUNS_API + '/pronouns');
      if (!res.ok) return;
      const list = await res.json();
      if (!Array.isArray(list)) return;
      list.forEach((item) => {
        if (item && item.name) {
          displayMap.set(String(item.name), String(item.display || item.name));
        }
      });
    } catch {
      // Netzwerk- oder CORS-Fehler still abfangen
    }
  }

  function ensureUserPronoun(rawLogin, callback) {
    const login = String(rawLogin || '').trim().toLowerCase();
    if (!login) return;

    if (userCache.has(login)) {
      const cached = userCache.get(login);
      if (cached && typeof callback === 'function') callback(cached);
      return;
    }

    if (pending.has(login)) {
      if (typeof callback === 'function') pending.get(login).push(callback);
      return;
    }

    pending.set(login, typeof callback === 'function' ? [callback] : []);

    fetch(PRONOUNS_API + '/users/' + encodeURIComponent(login))
      .then((res) => (res.ok ? res.json() : null))
      .then((list) => {
        const entry = Array.isArray(list) ? list[0] : list;
        const pronounId = entry && entry.pronoun_id ? String(entry.pronoun_id) : '';
        const label = pronounId ? displayMap.get(pronounId) || pronounId : null;
        userCache.set(login, label);
        const queue = pending.get(login) || [];
        pending.delete(login);
        if (label) queue.forEach((fn) => fn(label));
      })
      .catch(() => {
        userCache.set(login, null);
        pending.delete(login);
      });
  }

  loadPronounDefinitions();

  window.twitchPronouns = {
    ensureUserPronoun,
    getPronoun: (login) => userCache.get(String(login || '').trim().toLowerCase()) || null
  };
})();
