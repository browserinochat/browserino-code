
(function () {
  'use strict';

  const HELIX_BASE = 'https://' + 'api.twitch.tv' + '/helix';
  const globalMap = new Map();
  const channelMaps = new Map(); 
  let globalLoaded = false;

  function indexBadgeSets(targetMap, sets) {
    (sets || []).forEach((set) => {
      const setId = set.set_id;
      (set.versions || []).forEach((v) => {
        const url = v.image_url_2x || v.image_url_1x || v.image_url_4x;
        if (!url) return;
        targetMap.set(`${setId}/${v.id}`, {
          title: v.title || setId,
          url
        });
      });
    });
  }

  async function loadGlobalBadges() {
    if (globalLoaded) return;
    const tc = window.twitchChat;
    if (!tc || !tc.token || !tc.clientId) return;

    try {
      const res = await fetch(`${HELIX_BASE}/chat/badges/global`, {
        headers: {
          'Client-Id': tc.clientId,
          Authorization: 'Bearer ' + tc.token
        }
      });
      if (!res.ok) return;
      const json = await res.json();
      globalMap.clear();
      indexBadgeSets(globalMap, json.data);
      globalLoaded = true;
    } catch
  }

  async function loadChannelBadges(channelLogin, broadcasterId) {
    const login = String(channelLogin || '').toLowerCase();
    const tc = window.twitchChat;
    if (!login || !broadcasterId || !tc || !tc.token || !tc.clientId) return;

    await loadGlobalBadges();

    try {
      const res = await fetch(
        `${HELIX_BASE}/chat/badges?broadcaster_id=${encodeURIComponent(broadcasterId)}`,
        {
          headers: {
            'Client-Id': tc.clientId,
            Authorization: 'Bearer ' + tc.token
          }
        }
      );
      if (!res.ok) return;
      const json = await res.json();
      const map = new Map();
      indexBadgeSets(map, json.data);
      channelMaps.set(login, map);
    } catch {
    
    }
  }

  function parseIrcBadges(rawTag) {
    if (!rawTag) return [];
    return String(rawTag)
      .split(',')
      .map((entry) => {
        const slash = entry.indexOf('/');
        if (slash === -1) return null;
        return {
          set_id: entry.slice(0, slash),
          id: entry.slice(slash + 1),
          info: ''
        };
      })
      .filter(Boolean);
  }

  function resolveBadges(channelLogin, badgeList) {
    if (!Array.isArray(badgeList) || !badgeList.length) return [];
    const chMap = channelMaps.get(String(channelLogin || '').toLowerCase());

    return badgeList
      .map((b) => {
        const setId = b.set_id || b.setId;
        const versionId = b.id;
        if (!setId || versionId === undefined || versionId === null) return null;
        const key = `${setId}/${versionId}`;
        const found = (chMap && chMap.get(key)) || globalMap.get(key);
        if (!found) return null;
        const months = setId === 'subscriber' && b.info ? ` (${b.info} Mon.)` : '';
        return {
          setId,
          title: `${found.title}${months}`,
          url: found.url
        };
      })
      .filter(Boolean);
  }

  window.twitchBadges = {
    loadGlobalBadges,
    loadChannelBadges,
    parseIrcBadges,
    resolveBadges
  };
})();
