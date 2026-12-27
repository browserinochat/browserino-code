// extraEmotes.js - BetterTTV (BTTV) & FrankerFaceZ (FFZ) Emotes

(function () {
  'use strict';

  const BTTV_API = 'https://' + 'api.betterttv.net' + '/3';
  const BTTV_CDN = 'https://' + 'cdn.betterttv.net' + '/emote';
  const FFZ_API = 'https://' + 'https://frankerfacez.com' + '/v1';

  const globalExtra = new Map(); // code -> Emote
  const channelExtra = new Map(); // channelLogin -> Map<code, Emote>

  function makeBttvEmote(item) {
    if (!item || !item.id || !item.code) return null;
    const ext = item.imageType === 'gif' ? 'gif' : 'webp';
    return {
      code: item.code,
      url: `${BTTV_CDN}/${item.id}/2x.${ext}`,
      source: 'bttv',
      zeroWidth: false
    };
  }

  function makeFfzEmote(item) {
    if (!item || !item.name || !item.urls) return null;
    const rawUrl = item.urls['2'] || item.urls['1'] || item.urls['4'];
    if (!rawUrl) return null;
    const url = rawUrl.startsWith('//') ? 'https:' + rawUrl : rawUrl;
    return {
      code: item.name,
      url,
      source: 'ffz',
      zeroWidth: false
    };
  }

  async function loadGlobalExtraEmotes() {
    // BTTV Global
    try {
      const res = await fetch(`${BTTV_API}/cached/emotes/global`);
      if (res.ok) {
        const list = await res.json();
        (Array.isArray(list) ? list : []).forEach((item) => {
          const emote = makeBttvEmote(item);
          if (emote) globalExtra.set(emote.code, emote);
        });
      }
    } catch {
      // Netzwerkfehler still abfangen
    }

    // FFZ Global
    try {
      const res = await fetch(`${FFZ_API}/set/global`);
      if (res.ok) {
        const json = await res.json();
        const defaultSets = Array.isArray(json.default_sets) ? json.default_sets : [];
        const sets = json.sets || {};
        defaultSets.forEach((setId) => {
          const emoticons = (sets[setId] && sets[setId].emoticons) || [];
          emoticons.forEach((item) => {
            const emote = makeFfzEmote(item);
            if (emote) globalExtra.set(emote.code, emote);
          });
        });
      }
    } catch {
      // Netzwerkfehler still abfangen
    }
  }

  async function loadChannelExtraEmotes(channelLogin, twitchUserId) {
    const login = String(channelLogin || '').toLowerCase();
    if (!login || !twitchUserId) return;

    const map = channelExtra.get(login) || new Map();

    // BTTV Kanal- & Shared-Emotes
    try {
      const res = await fetch(`${BTTV_API}/cached/users/twitch/${encodeURIComponent(twitchUserId)}`);
      if (res.ok) {
        const json = await res.json();
        const combined = []
          .concat(Array.isArray(json.channelEmotes) ? json.channelEmotes : [])
          .concat(Array.isArray(json.sharedEmotes) ? json.sharedEmotes : []);
        combined.forEach((item) => {
          const emote = makeBttvEmote(item);
          if (emote) map.set(emote.code, emote);
        });
      }
    } catch {
      // Kanal hat ggf. kein BTTV-Profil
    }

    // FFZ Kanal-Emotes
    try {
      const res = await fetch(`${FFZ_API}/room/id/${encodeURIComponent(twitchUserId)}`);
      if (res.ok) {
        const json = await res.json();
        const sets = json.sets || {};
        Object.values(sets).forEach((setObj) => {
          const emoticons = (setObj && setObj.emoticons) || [];
          emoticons.forEach((item) => {
            const emote = makeFfzEmote(item);
            if (emote) map.set(emote.code, emote);
          });
        });
      }
    } catch {
      // Kanal hat ggf. kein FFZ-Profil
    }

    channelExtra.set(login, map);
  }

  // In window.sevenTv einklinken, damit app.js und Tab-Autocomplete automatisch alle Quellen nutzen
  if (window.sevenTv) {
    const prevLookup = window.sevenTv.lookupEmote;
    const prevCodes = window.sevenTv.getEmoteCodes;

    window.sevenTv.lookupEmote = (channelLogin, word) => {
      const fromSevenTv = prevLookup ? prevLookup(channelLogin, word) : null;
      if (fromSevenTv) return fromSevenTv;
      const chMap = channelExtra.get(String(channelLogin || '').toLowerCase());
      return (chMap && chMap.get(word)) || globalExtra.get(word) || null;
    };

    window.sevenTv.getEmoteCodes = (channelLogin) => {
      const codes = new Set(prevCodes ? prevCodes(channelLogin) : []);
      globalExtra.forEach((_, code) => codes.add(code));
      const chMap = channelExtra.get(String(channelLogin || '').toLowerCase());
      if (chMap) {
        chMap.forEach((_, code) => codes.add(code));
      }
      return Array.from(codes);
    };
  }

  loadGlobalExtraEmotes();

  window.extraEmotes = {
    loadGlobalExtraEmotes,
    loadChannelExtraEmotes
  };
})();
