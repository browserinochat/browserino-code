// sevenTv.js - 7TV Emotes, 7TV Name-Paints & Twitch Emote Fragments

(function () {
  'use strict';

  const API_BASE = 'https://' + '7tv.io' + '/v3';
  const CDN_BASE = 'https://' + 'cdn.7tv.app';
  const EVENTS_WS = 'wss://' + 'events.7tv.io' + '/v3';
  const TWITCH_EMOTE_CDN = 'https://' + 'static-cdn.jtvnw.net' + '/emoticons/v2';


  const globalEmotes = new Map();
  const channelEmotes = new Map();
  const userPaints = new Map();
  const pendingPaints = new Map();
  let loggedSamplePaint = false;

  function argbToRgba(num) {
    if (typeof num !== 'number') return 'transparent';
    const unsigned = num >>> 0;
    const r = (unsigned >>> 24) & 255;
    const g = (unsigned >>> 16) & 255;
    const b = (unsigned >>> 8) & 255;
    const a = (unsigned & 255) / 255;
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }

  function colorValueToCss(val) {
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (typeof val === 'number') return argbToRgba(val);
    return 'transparent';
  }

  function extractPaintFromUserJson(json) {
    const user = json && json.user ? json.user : json;
    if (!user || typeof user !== 'object') return null;

    if (user.style && user.style.paint && typeof user.style.paint === 'object') {
      return user.style.paint.data || user.style.paint;
    }

    const paintId = user.style && user.style.paint_id;
    const cosmetics = Array.isArray(user.cosmetics) ? user.cosmetics : [];
    const paintCosmetic =
      cosmetics.find(
        (c) => c && c.kind === 'PAINT' && (!paintId || c.id === paintId) && c.selected !== false
      ) || cosmetics.find((c) => c && c.kind === 'PAINT');

    if (paintCosmetic) {
      return paintCosmetic.data || paintCosmetic;
    }
    return null;
  }

  function storePaint(uid, json) {
    const paint = extractPaintFromUserJson(json);
    userPaints.set(String(uid), paint);
    if (paint && !loggedSamplePaint) {
      loggedSamplePaint = true;
      console.log('7TV Paint erkannt:', paint);
    }
    return paint;
  }

  function extractEmoteEntry(item) {
    const data = item && item.data ? item.data : item;
    if (!data || !data.id) return null;
    const name = item.name || data.name;
    if (!name) return null;
    const flags = Number(data.flags || 0);
    const zeroWidth = (flags & 256) === 256;
    const hostUrl =
      data.host && data.host.url
        ? data.host.url.startsWith('//')
          ? 'https:' + data.host.url
          : data.host.url
        : `${CDN_BASE}/emote/${data.id}`;

    return {
      code: name,
      url: `${hostUrl}/2x.webp`,
      source: '7tv',
      zeroWidth
    };
  }

  async function loadGlobalEmotes() {
    try {
      const res = await fetch(`${API_BASE}/emote-sets/global`);
      if (!res.ok) return;
      const json = await res.json();
      globalEmotes.clear();
      (json.emotes || []).forEach((item) => {
        const entry = extractEmoteEntry(item);
        if (entry) globalEmotes.set(entry.code, entry);
      });
    } catch {
      // Netzwerkfehler still abfangen
    }
  }

  async function loadChannelEmotes(channelLogin, twitchUserId) {
    const login = String(channelLogin || '').toLowerCase();
    if (!login || !twitchUserId) return;
    try {
      const res = await fetch(`${API_BASE}/users/twitch/${encodeURIComponent(twitchUserId)}`);
      if (!res.ok) return;
      const json = await res.json();

      storePaint(twitchUserId, json);

      const map = new Map();
      const emotes = (json.emote_set && json.emote_set.emotes) || [];
      emotes.forEach((item) => {
        const entry = extractEmoteEntry(item);
        if (entry) map.set(entry.code, entry);
      });
      channelEmotes.set(login, map);
    } catch {
      // Kanal hat ggf. kein 7TV-Profil
    }
  }

  function ensureUserPaint(twitchUserId, callback) {
    const uid = String(twitchUserId || '').trim();
    if (!uid) return;

    if (userPaints.has(uid)) {
      const cached = userPaints.get(uid);
      if (cached && typeof callback === 'function') callback(cached);
      return;
    }

    if (pendingPaints.has(uid)) {
      if (typeof callback === 'function') pendingPaints.get(uid).push(callback);
      return;
    }

    pendingPaints.set(uid, typeof callback === 'function' ? [callback] : []);

    fetch(`${API_BASE}/users/twitch/${encodeURIComponent(uid)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const paint = storePaint(uid, json);
        const queue = pendingPaints.get(uid) || [];
        pendingPaints.delete(uid);
        if (paint) {
          queue.forEach((fn) => fn(paint));
        }
      })
      .catch(() => {
        userPaints.set(uid, null);
        pendingPaints.delete(uid);
      });
  }

  function paintToCss(rawPaint, fallbackColor = '#9147ff') {
    const paint = rawPaint && rawPaint.data ? rawPaint.data : rawPaint;
    if (!paint || typeof paint !== 'object') {
      return { color: fallbackColor };
    }

    const stops = Array.isArray(paint.stops)
      ? paint.stops.map((s) => `${colorValueToCss(s.color)} ${Math.round((s.at || 0) * 100)}%`)
      : [];

    const fnName = String(paint.function || '').toUpperCase();
    let bg = '';
    if (fnName === 'LINEAR_GRADIENT' && stops.length) {
      const angle = typeof paint.angle === 'number' ? paint.angle : 90;
      const fn = paint.repeat ? 'repeating-linear-gradient' : 'linear-gradient';
      bg = `${fn}(${angle}deg, ${stops.join(', ')})`;
    } else if (fnName === 'RADIAL_GRADIENT' && stops.length) {
      const fn = paint.repeat ? 'repeating-radial-gradient' : 'radial-gradient';
      bg = `${fn}(circle, ${stops.join(', ')})`;
    } else if (fnName === 'URL' && paint.image_url) {
      bg = `url("${paint.image_url}")`;
    } else if (typeof paint.color === 'number' || typeof paint.color === 'string') {
      return { color: colorValueToCss(paint.color) };
    }

    if (!bg) {
      return { color: fallbackColor };
    }

    const shadows = Array.isArray(paint.shadows)
      ? paint.shadows
          .map(
            (sh) =>
              `drop-shadow(${sh.x_offset || 0}px ${sh.y_offset || 0}px ${sh.radius || 0}px ${colorValueToCss(sh.color)})`
          )
          .join(' ')
      : '';

    return {
      backgroundImage: bg,
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      color: 'transparent',
      filter: shadows || 'none'
    };
  }

  function buildTwitchFragments(fragments) {
    if (!Array.isArray(fragments)) return null;
    return fragments.map((frag) => {
      if (frag.type === 'emote' && frag.emote && frag.emote.id) {
        const isAnimated = Array.isArray(frag.emote.format) && frag.emote.format.includes('animated');
        const fmt = isAnimated ? 'animated' : 'static';
        return {
          type: 'emote',
          text: frag.text,
          url: `${TWITCH_EMOTE_CDN}/${frag.emote.id}/${fmt}/dark/2.0`,
          source: 'twitch',
          zeroWidth: false
        };
      }
      return { type: 'text', text: frag.text || '' };
    });
  }

  function connectLiveEvents() {
    try {
      const ws = new WebSocket(EVENTS_WS);
      ws.onmessage = (evt) => {
        const msg = JSON.parse(evt.data);
        if (msg.op !== 0 || !msg.d) return;
        if (msg.t === 'cosmetic.create' && msg.d.object && msg.d.object.kind === 'PAINT') {
          const p = msg.d.object.data;
          if (p && p.id) userPaints.set(p.id, p);
        }
      };
    } catch {
      // Live-Updates sind optional
    }
  }

  loadGlobalEmotes();
  connectLiveEvents();

  window.sevenTv = {
    loadGlobalEmotes,
    loadChannelEmotes,
    ensureUserPaint,
    paintToCss,
    buildTwitchFragments,
    getPaintForUser: (userId) => userPaints.get(String(userId || '')) || null,
    getEmoteCodes: (channelLogin) => {
      const codes = new Set(globalEmotes.keys());
      const chMap = channelEmotes.get(String(channelLogin || '').toLowerCase());
      if (chMap) {
        chMap.forEach((_, code) => codes.add(code));
      }
      return Array.from(codes);
    },
    lookupEmote: (channelLogin, word) => {
      const chMap = channelEmotes.get(String(channelLogin || '').toLowerCase());
      return (chMap && chMap.get(word)) || globalEmotes.get(word) || null;
    }
  };
})();
