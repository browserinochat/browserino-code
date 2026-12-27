// sevenTvCosmetics.js - 7TV v4 GraphQL Name-Paints & Badges mit Sitzungs-Cache

(function () {
  'use strict';

  const GQL_URL = 'https://' + '7tv.io' + '/v4/gql';
  const cacheByTwitchId = new Map(); // twitchId -> { paint, badge }
  const pendingByTwitchId = new Map(); // twitchId -> Array<callback>

  const STYLE_FIELDS = `
    style {
      activePaint {
        id
        name
        data {
          layers {
            ty {
              __typename
              ... on PaintLayerTypeSingleColor {
                color { hex }
              }
              ... on PaintLayerTypeLinearGradient {
                angle
                repeating
                stops {
                  at
                  color { hex }
                }
              }
              ... on PaintLayerTypeRadialGradient {
                repeating
                shape
                stops {
                  at
                  color { hex }
                }
              }
              ... on PaintLayerTypeImage {
                images {
                  url
                  scale
                }
              }
            }
          }
          shadows {
            color { hex }
            offsetX
            offsetY
            blur
          }
        }
      }
      activeBadge {
        id
        name
        description
        images {
          url
          scale
        }
      }
    }
  `;

  function parseV4Paint(activePaint) {
    if (!activePaint || !activePaint.data) return null;
    const layers = Array.isArray(activePaint.data.layers) ? activePaint.data.layers : [];
    const bgParts = [];

    layers.forEach((layer) => {
      const ty = layer && layer.ty;
      if (!ty || !ty.__typename) return;

      if (ty.__typename === 'PaintLayerTypeLinearGradient' && Array.isArray(ty.stops) && ty.stops.length >= 2) {
        const stops = ty.stops
          .map((s) => {
            const hex = s && s.color && s.color.hex;
            if (!hex) return '';
            const at = typeof s.at === 'number' ? `${Math.round(s.at * 1000) / 10}%` : '';
            return at ? `${hex} ${at}` : hex;
          })
          .filter(Boolean);
        if (stops.length >= 2) {
          const angle = typeof ty.angle === 'number' ? ty.angle : 90;
          const prefix = ty.repeating ? 'repeating-' : '';
          bgParts.push(`${prefix}linear-gradient(${angle}deg, ${stops.join(', ')})`);
        }
      } else if (ty.__typename === 'PaintLayerTypeRadialGradient' && Array.isArray(ty.stops) && ty.stops.length >= 2) {
        const stops = ty.stops
          .map((s) => {
            const hex = s && s.color && s.color.hex;
            if (!hex) return '';
            const at = typeof s.at === 'number' ? `${Math.round(s.at * 1000) / 10}%` : '';
            return at ? `${hex} ${at}` : hex;
          })
          .filter(Boolean);
        if (stops.length >= 2) {
          const shape = String(ty.shape || 'circle').toLowerCase();
          const prefix = ty.repeating ? 'repeating-' : '';
          bgParts.push(`${prefix}radial-gradient(${shape}, ${stops.join(', ')})`);
        }
      } else if (ty.__typename === 'PaintLayerTypeImage' && Array.isArray(ty.images) && ty.images.length) {
        const best = ty.images.find((i) => i && i.url);
        if (best) bgParts.push(`url("${best.url}")`);
      } else if (ty.__typename === 'PaintLayerTypeSingleColor' && ty.color && ty.color.hex) {
        bgParts.push(`linear-gradient(90deg, ${ty.color.hex}, ${ty.color.hex})`);
      }
    });

    if (!bgParts.length) return null;

    const shadows = Array.isArray(activePaint.data.shadows)
      ? activePaint.data.shadows
          .map((sh) => {
            const hex = sh && sh.color && sh.color.hex;
            if (!hex) return '';
            return `drop-shadow(${Number(sh.offsetX || 0)}px ${Number(sh.offsetY || 0)}px ${Number(sh.blur || 0)}px ${hex})`;
          })
          .filter(Boolean)
      : [];

    return {
      name: String(activePaint.name || '7TV Paint'),
      backgroundImage: bgParts.join(', '),
      filter: shadows.join(' ')
    };
  }

  function parseV4Badge(activeBadge) {
    if (!activeBadge || !Array.isArray(activeBadge.images) || !activeBadge.images.length) {
      return null;
    }
    const picked =
      activeBadge.images.find((i) => i && i.scale === 2 && i.url) ||
      activeBadge.images.find((i) => i && i.url);
    if (!picked) return null;
    return {
      id: String(activeBadge.id || ''),
      title: String(activeBadge.description || activeBadge.name || '7TV Badge'),
      url: String(picked.url)
    };
  }

  async function gqlRequest(query, variables) {
    const res = await fetch(GQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables })
    });
    if (!res.ok) {
      return { errors: [{ message: 'HTTP ' + res.status }] };
    }
    return res.json();
  }

  function ensureUserCosmetics(rawTwitchId, callback) {
    const twitchId = String(rawTwitchId || '').trim();
    if (!twitchId) return;

    if (cacheByTwitchId.has(twitchId)) {
      const cached = cacheByTwitchId.get(twitchId);
      if (typeof callback === 'function') callback(cached);
      return;
    }

    if (pendingByTwitchId.has(twitchId)) {
      if (typeof callback === 'function') pendingByTwitchId.get(twitchId).push(callback);
      return;
    }

    pendingByTwitchId.set(twitchId, typeof callback === 'function' ? [callback] : []);

    const query = `
      query ($pid: String!) {
        users {
          userByConnection(platform: TWITCH, platformId: $pid) {
            id
            ${STYLE_FIELDS}
          }
        }
      }
    `;

    gqlRequest(query, { pid: twitchId })
      .then((json) => {
        const user = json && json.data && json.data.users && json.data.users.userByConnection;
        const style = user && user.style;
        const result = {
          paint: parseV4Paint(style && style.activePaint),
          badge: parseV4Badge(style && style.activeBadge)
        };
        cacheByTwitchId.set(twitchId, result);
        const queue = pendingByTwitchId.get(twitchId) || [];
        pendingByTwitchId.delete(twitchId);
        queue.forEach((fn) => fn(result));
      })
      .catch(() => {
        const empty = { paint: null, badge: null };
        cacheByTwitchId.set(twitchId, empty);
        pendingByTwitchId.delete(twitchId);
      });
  }

  function applyPaintToElement(el, paint) {
    if (!el || !paint || !paint.backgroundImage) return;
    el.style.backgroundImage = paint.backgroundImage;
    el.style.backgroundSize = '100% 100%';
    el.style.backgroundClip = 'text';
    el.style.webkitBackgroundClip = 'text';
    el.style.color = 'transparent';
    el.style.webkitTextFillColor = 'transparent';
    if (paint.filter) {
      el.style.filter = paint.filter;
    }
  }

  async function debugBy7tvId(id) {
    const query = `
      query ($id: Id!) {
        users {
          user(id: $id) {
            id
            ${STYLE_FIELDS}
          }
        }
      }
    `;
    const json = await gqlRequest(query, { id: String(id) });
    const user = json && json.data && json.data.users && json.data.users.user;
    return {
      rawErrors: json && json.errors ? json.errors : null,
      paint: parseV4Paint(user && user.style && user.style.activePaint),
      badge: parseV4Badge(user && user.style && user.style.activeBadge)
    };
  }

  window.sevenTvCosmetics = {
    ensureUserCosmetics,
    applyPaintToElement,
    debugBy7tvId
  };
})();
