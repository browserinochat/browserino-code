// settings.js - Vollständiger Chatterino-Settings-Tab (localStorage + Live-CSS + JSON-Backup)

(function () {
  'use strict';

  const STORAGE_KEY = 'chatterino_settings_v1';

  const DEFAULT_SETTINGS = {
    general: {
      language: 'de',
      fontFamily: 'sans-serif',
      uiZoomPercent: 100,
      fontSizePx: 13,
      lineHeight: 1.55,
      theme: 'dark',
      showTimestamps: true,
      timestampFormat: 'HH:MM',
      alternatingRows: true,
      showMessageSeparators: false,
      maxMessagesPerSplit: 500,
      pauseScrollOnHover: false,
      showScrollToBottomButton: true
    },
    chat: {
      showBadges: true,
      showHomiesBadges: true,
   showExtraBadges: true,
      boldUsernames: true,
      colorizeMentions: true,
      showDeletedMessages: true,
      deletedStyle: 'dimmed-strikethrough',
      showReplies: true,
      showSubAlerts: true,
      showPinButton: true,
      showMergedTab: true,
      showMentionsTab: true,
    showPronouns: true,
      enableTabAutocomplete: true,
      keepInputHistory: true,
      allowDuplicateMessages: false
    },
    emotes: {
      enableTwitchEmotes: true,
      enable7tvEmotes: true,
      enable7tvZeroWidth: true,
      enable7tvPaints: true,
      enableBttvEmotes: true,
      enableFfzEmotes: true,
      animateEmotes: true,
      emoteScale: 1.0
    },
    highlights: {
      highlightOwnName: true,
      rules: [] // { phrase, color, sound, caseSensitive, isRegex }
    },
    ignores: {
      ignoredUsers: [],
      ignoredPhrases: [],
      hideBotCommands: false
    },
    moderation: {
      showHoverModButtons: true,
      hoverTimeoutSeconds: 600,
      confirmBeforeBan: true,
      logModActions: true
    },
    account: {
      autoConnectOnLoad: true
    }
  };

  const THEMES = {
    dark: { bg: '#0e0e10', panel: '#18181b', border: '#2f2f35', text: '#efeff1', altRow: 'rgba(255,255,255,0.025)' },
    'pitch-black': { bg: '#000000', panel: '#0b0b0d', border: '#222226', text: '#f5f5f7', altRow: 'rgba(255,255,255,0.03)' },
    slate: { bg: '#161b22', panel: '#1f2630', border: '#344050', text: '#e6edf3', altRow: 'rgba(255,255,255,0.035)' }
  };

  function mergeDeep(base, patch) {
    const out = Array.isArray(base) ? base.slice() : { ...base };
    if (!patch || typeof patch !== 'object') return out;
    Object.keys(base).forEach((key) => {
      if (!(key in patch)) return;
      const bVal = base[key];
      const pVal = patch[key];
      if (bVal && typeof bVal === 'object' && !Array.isArray(bVal)) {
        out[key] = mergeDeep(bVal, pVal);
      } else if (Array.isArray(bVal)) {
        out[key] = Array.isArray(pVal) ? pVal : bVal.slice();
      } else if (typeof pVal === typeof bVal) {
        out[key] = pVal;
      }
    });
    return out;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return mergeDeep(DEFAULT_SETTINGS, {});
      return mergeDeep(DEFAULT_SETTINGS, JSON.parse(raw));
    } catch {
      return mergeDeep(DEFAULT_SETTINGS, {});
    }
  }

  let currentSettings = loadSettings();

  function saveSettings(next) {
    currentSettings = mergeDeep(DEFAULT_SETTINGS, next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
    } catch {
      // Speicherlimit still abfangen
    }
    applySettingsCss(currentSettings);
    window.dispatchEvent(new CustomEvent('chatterino:settings-changed', { detail: currentSettings }));
    return currentSettings;
  }

  function applySettingsCss(s) {
    const zoomPct = Math.min(200, Math.max(50, Number(s.general.uiZoomPercent || 100)));
    const zoomFactor = zoomPct / 100;
    document.documentElement.style.zoom = '';
    document.body.style.zoom = String(zoomFactor);
    document.body.style.height = `calc(100dvh / ${zoomFactor})`;
    const t = THEMES[s.general.theme] || THEMES.dark;
    const styleId = 'chatterinoDynamicSettingsCss';
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    const emoteHeight = (1.5 * Number(s.emotes.emoteScale || 1)).toFixed(2) + 'em';
    const deletedRule = !s.chat.showDeletedMessages || s.chat.deletedStyle === 'hidden'
      ? '#chatContainer .message.deleted { display: none !important; }'
      : s.chat.deletedStyle === 'dimmed'
        ? '#chatContainer .message.deleted { opacity: 0.45 !important; text-decoration: none !important; }'
        : '#chatContainer .message.deleted { opacity: 0.5 !important; text-decoration: line-through !important; }';

    styleEl.textContent = `
      body {
        background: ${t.bg} !important;
        color: ${t.text} !important;
        font-family: ${s.general.fontFamily} !important;
      }
      header, #chatInputBar {
        background: ${t.panel} !important;
        border-color: ${t.border} !important;
      }
      #chatContainer {
        font-size: ${s.general.fontSizePx}px !important;
        line-height: ${s.general.lineHeight} !important;
      }
      #chatContainer .message {
        line-height: ${s.general.lineHeight} !important;
        ${s.general.showMessageSeparators ? `border-bottom: 1px solid ${t.border};` : ''}
      }
      ${s.general.alternatingRows ? `#chatContainer .message:nth-child(even) { background: ${t.altRow}; }` : ''}
      #chatContainer .timestamp {
        ${s.general.showTimestamps ? '' : 'display: none !important;'}
      }
      #chatContainer .username {
        font-weight: ${s.chat.boldUsernames ? '700' : '400'} !important;
      }
      #chatContainer .message img {
        max-height: ${emoteHeight};
      }
      #jumpToBottom {
        ${s.general.showScrollToBottomButton ? '' : 'display: none !important;'}
      }
      ${deletedRule}
    `;
  }

  function exportSettingsJson() {
    return JSON.stringify(currentSettings, null, 2);
  }

  function importSettingsJson(jsonText) {
    const parsed = JSON.parse(String(jsonText || ''));
    return saveSettings(parsed);
  }

  let overlayEl = null;
  let activeCategory = 'general';
  const EN_MAP = {
    'Browserino Settings': 'Browserino Settings',
    'General': 'General',
    'Chat': 'Chat',
    'Emotes & Paints': 'Emotes & Paints',
    'Highlights': 'Highlights',
    'Ignores': 'Ignores',
    'Moderation': 'Moderation',
    'Custom Badges': 'Custom Badges',
    'Account & Backup': 'Account & Backup',
    'Download [Beta]': 'Download [Beta]',
    'Hilfe & Docs': 'Help & Docs',
    'Sprache': 'Language',
    'Schriftart': 'Font family',
    'GUI-Größe / Zoom (%)': 'GUI scale / Zoom (%)',
    'Schriftgröße (px)': 'Font size (px)',
    'Zeilenhöhe': 'Line height',
    'Theme': 'Theme',
    'Zeitstempel anzeigen': 'Show timestamps',
    'Zeitformat': 'Timestamp format',
    '12-Stunden': '12-hour',
    'Abwechselnde Zeilenhintergründe': 'Alternating row backgrounds',
    'Trennlinien zwischen Nachrichten': 'Message separators',
    'Max. Nachrichten pro Split': 'Max messages per split',
    'Auto-Scroll beim Hovern pausieren': 'Pause auto-scroll on hover',
    'Button "⬇ Ende" anzeigen': 'Show "⬇ Bottom" button',
    'Twitch Badges anzeigen': 'Show Twitch badges',
    'Homies Badges anzeigen': 'Show Homies badges',
    'Nutzernamen fett darstellen': 'Bold usernames',
    '@Mentions farbig hervorheben': 'Highlight @mentions',
    'Gelöschte Nachrichten behalten': 'Keep deleted messages',
    'Stil für gelöschte Nachrichten': 'Deleted message style',
    'Gedimmt + durchgestrichen': 'Dimmed + strikethrough',
    'Nur gedimmt': 'Dimmed only',
    'Ausblenden': 'Hide',
    'Replies anzeigen': 'Show replies',
    'Geteilte Sub-Alerts hervorheben': 'Highlight shared sub alerts',
    'Anpinnen (📌-Button & Pin-Banner) anzeigen': 'Show pin button (📌) & banner',
    'Tab "merged" anzeigen': 'Show "merged" tab',
    'Tab "@Mentions" anzeigen': 'Show "@Mentions" tab',
    'Twitch-Pronomen anzeigen': 'Show Twitch pronouns',
    'Eigene Pronomen auf pr.alejo.io festlegen ↗': 'Set your pronouns on pr.alejo.io ↗',
    'Tab-Autocomplete aktivieren': 'Enable Tab autocomplete',
    'Eingabe-Historie merken': 'Keep input history',
    'Doppelte Nachrichten erlauben': 'Allow duplicate messages',
    'Twitch Emotes': 'Twitch emotes',
    '7TV Emotes': '7TV emotes',
    '7TV Zero-Width Overlays': '7TV zero-width overlays',
    '7TV Name-Paints': '7TV name paints',
    'BetterTTV (BTTV) Emotes': 'BetterTTV (BTTV) emotes',
    'FrankerFaceZ (FFZ) Emotes': 'FrankerFaceZ (FFZ) emotes',
    'Animierte Emotes': 'Animated emotes',
    'Emote-Skalierung': 'Emote scale',
    'Eigenen Nutzernamen hervorheben': 'Highlight own username',
    'Wort oder Phrase...': 'Word or phrase...',
    'Ton abspielen': 'Play sound',
    'Bot-Commands (!befehl) ausblenden': 'Hide bot commands (!command)',
    'Ignorierte Nutzer (Logins)': 'Ignored users (logins)',
    'Ignorierte Wörter / Phrasen': 'Ignored words / phrases',
    'Wort...': 'Word...',
    'Mod-Buttons in Usercard/Hover zeigen': 'Show mod buttons in usercard/hover',
    'Standard-Timeout (Sekunden)': 'Default timeout (seconds)',
    'Vor dauerhaftem Ban nachfragen': 'Confirm before permanent ban',
    'Mod-Aktionen protokollieren': 'Log mod actions',
    'PNG, WebP oder GIF bis 32 KB. Neue Einreichungen werden erst nach manueller Prüfung sichtbar.':
      'PNG, WebP, or GIF up to 32 KB. New submissions appear after manual review.',
    'Badge-Tooltip (z. B. Supporter)': 'Badge tooltip (e.g. Supporter)',
    'Ziel-Twitch-User-ID (leer = eigenes Konto, fremde ID nur als Admin)':
      'Target Twitch user ID (empty = own account, other ID admin only)',
    'Badge einreichen': 'Submit badge',
    'Badges löschen': 'Delete badges',
    'Keine offenen Einreichungen.': 'No pending submissions.',
    'Freigeben': 'Approve',
    'Ablehnen': 'Reject',
    'Browserino v1.1.1 für Windows': 'Browserino v1.1.1 for Windows',
    'Lade den aktuellen Windows-Installer (x64, NSIS) direkt hier herunter.':
      'Download the latest Windows installer (x64, NSIS) directly here.',
    '⬇ Download für Windows (.exe)': '⬇ Download for Windows (.exe)',
    'Hinweis: Bei unsignierten Programmen zeigt Windows SmartScreen beim ersten Start einen Warnhinweis an. Dann bitte auf: „Weitere Informationen → Trotzdem ausführen“.':
      'Note: For unsigned builds, Windows SmartScreen may show a warning on first launch. Click "More info → Run anyway".',
    'Beim Laden automatisch mit EventSub verbinden': 'Auto-connect to EventSub on load',
    'Settings als JSON exportieren': 'Export settings as JSON',
    'JSON importieren': 'Import JSON',
    'Auf Standard zurücksetzen': 'Reset to defaults',
    'Ungültiges JSON in den Einstellungen.': 'Invalid JSON in settings.'
  };

  function tr(text) {
    const str = String(text || '');
    if (currentSettings && currentSettings.general && currentSettings.general.language === 'en') {
      return EN_MAP[str] || str;
    }
    return str;
  }

  function openExternalUrl(url) {
    const clean = String(url || '').trim();
    if (!/^https?:\/\//i.test(clean)) return;

    const opener = window.__TAURI__ && window.__TAURI__.opener;
    if (opener && typeof opener.openUrl === 'function') {
      opener.openUrl(clean).catch(() => {
        window.open(clean, '_blank', 'noopener,noreferrer');
      });
      return;
    }

    const opened = window.open(clean, '_blank', 'noopener,noreferrer');
    if (opened) return;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(clean).catch(() => {});
    }
    window.prompt(
      'Die App blockiert neue Fenster. Link kopieren und im Browser öffnen:',
      clean
    );
  }


  const CATEGORIES = [
    { id: 'general', label: 'General' },
    { id: 'chat', label: 'Chat' },
    { id: 'emotes', label: 'Emotes & Paints' },
    { id: 'highlights', label: 'Highlights' },
    { id: 'ignores', label: 'Ignores' },
    { id: 'moderation', label: 'Moderation' },
    { id: 'badges', label: 'Custom Badges' },
    { id: 'account', label: 'Account & Backup' },
    { id: 'download', label: 'Download [Beta]' },
    { id: 'help', label: 'Hilfe & Docs' }
  ];

  function addCheckboxRow(parent, labelText, checked, onToggle) {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 0;cursor:pointer;';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = Boolean(checked);
    input.addEventListener('change', () => onToggle(input.checked));
    const span = document.createElement('span');
    span.textContent = tr(labelText);
    row.appendChild(input);
    row.appendChild(span);
    parent.appendChild(row);
  }

  function addSelectRow(parent, labelText, value, options, onPick) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 0;';
    const lbl = document.createElement('span');
    lbl.textContent = tr(labelText);
    const sel = document.createElement('select');
    sel.style.cssText = 'background:#0e0e10;color:#efeff1;border:1px solid #3a3a44;border-radius:4px;padding:4px 6px;';
    options.forEach((opt) => {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = tr(opt.label);
      if (String(opt.value) === String(value)) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => onPick(sel.value));
    row.appendChild(lbl);
    row.appendChild(sel);
    parent.appendChild(row);
  }

  function addNumberRow(parent, labelText, value, min, max, step, onChange) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 0;';
    const lbl = document.createElement('span');
    lbl.textContent = tr(labelText);
    const input = document.createElement('input');
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.style.cssText = 'width:84px;background:#0e0e10;color:#efeff1;border:1px solid #3a3a44;border-radius:4px;padding:4px 6px;';
    input.addEventListener('change', () => {
      const n = Number(input.value);
      if (!Number.isNaN(n)) {
        onChange(Math.min(max, Math.max(min, n)));
      }
    });
    row.appendChild(lbl);
    row.appendChild(input);
    parent.appendChild(row);
  }

  function renderCategoryContent(pane) {
    pane.innerHTML = '';
    const s = currentSettings;

    if (activeCategory === 'general') {
      addSelectRow(
        pane,
        'Sprache',
        s.general.language,
        [
          { value: 'de', label: 'Deutsch' },
          { value: 'en', label: 'English' }
        ],
        (v) => {
          s.general.language = v;
          saveSettings(s);
          if (overlayEl) {
            overlayEl.remove();
            overlayEl = null;
            openSettings();
          }
        }
      );

      addSelectRow(
        pane,
        'Schriftart',
        s.general.fontFamily,
        [
          { value: 'sans-serif', label: 'Sans-Serif' },
          { value: 'Inter, system-ui, sans-serif', label: 'Inter / System' },
          { value: 'monospace', label: 'Monospace' }
        ],
        (v) => { s.general.fontFamily = v; saveSettings(s); }
      );
      addNumberRow(pane, 'GUI-Größe / Zoom (%)', s.general.uiZoomPercent, 50, 200, 10, (v) => {
        s.general.uiZoomPercent = v;
        saveSettings(s);
      });
      addNumberRow(pane, 'Schriftgröße (px)', s.general.fontSizePx, 11, 20, 1, (v) => { s.general.fontSizePx = v; saveSettings(s); });
      addNumberRow(pane, 'Zeilenhöhe', s.general.lineHeight, 1.15, 1.8, 0.05, (v) => { s.general.lineHeight = v; saveSettings(s); });
      addSelectRow(
        pane,
        'Theme',
        s.general.theme,
        [
          { value: 'dark', label: 'Dark (Standard)' },
          { value: 'pitch-black', label: 'Pitch Black (OLED)' },
          { value: 'slate', label: 'Slate' }
        ],
        (v) => { s.general.theme = v; saveSettings(s); }
      );
      addCheckboxRow(pane, 'Zeitstempel anzeigen', s.general.showTimestamps, (v) => { s.general.showTimestamps = v; saveSettings(s); });
      addSelectRow(
        pane,
        'Zeitformat',
        s.general.timestampFormat,
        [
          { value: 'HH:MM', label: 'HH:MM' },
          { value: 'HH:MM:SS', label: 'HH:MM:SS' },
          { value: '12h', label: '12-Stunden' }
        ],
        (v) => { s.general.timestampFormat = v; saveSettings(s); }
      );
      addCheckboxRow(pane, 'Abwechselnde Zeilenhintergründe', s.general.alternatingRows, (v) => { s.general.alternatingRows = v; saveSettings(s); });
      addCheckboxRow(pane, 'Trennlinien zwischen Nachrichten', s.general.showMessageSeparators, (v) => { s.general.showMessageSeparators = v; saveSettings(s); });
      addNumberRow(pane, 'Max. Nachrichten pro Split', s.general.maxMessagesPerSplit, 50, 500, 50, (v) => { s.general.maxMessagesPerSplit = v; saveSettings(s); });
      addCheckboxRow(pane, 'Auto-Scroll beim Hovern pausieren', s.general.pauseScrollOnHover, (v) => { s.general.pauseScrollOnHover = v; saveSettings(s); });
      addCheckboxRow(pane, 'Button "⬇ Ende" anzeigen', s.general.showScrollToBottomButton, (v) => { s.general.showScrollToBottomButton = v; saveSettings(s); });
      return;
    }

    if (activeCategory === 'chat') {
      addCheckboxRow(pane, 'Twitch Badges anzeigen', s.chat.showBadges, (v) => { s.chat.showBadges = v; saveSettings(s); });
      addCheckboxRow(pane, 'Homies Badges anzeigen', s.chat.showHomiesBadges, (v) => { s.chat.showHomiesBadges = v; saveSettings(s); });
   addCheckboxRow(
     pane,
     'Chatterino-, FFZ-, BTTV- und DankChat-Badges anzeigen',
     s.chat.showExtraBadges,
     (v) => {
       s.chat.showExtraBadges = v;
       saveSettings(s);
     }
   );
      addCheckboxRow(pane, 'Nutzernamen fett darstellen', s.chat.boldUsernames, (v) => { s.chat.boldUsernames = v; saveSettings(s); });
      addCheckboxRow(pane, '@Mentions farbig hervorheben', s.chat.colorizeMentions, (v) => { s.chat.colorizeMentions = v; saveSettings(s); });
      addCheckboxRow(pane, 'Gelöschte Nachrichten behalten', s.chat.showDeletedMessages, (v) => { s.chat.showDeletedMessages = v; saveSettings(s); });
      addSelectRow(
        pane,
        'Stil für gelöschte Nachrichten',
        s.chat.deletedStyle,
        [
          { value: 'dimmed-strikethrough', label: 'Gedimmt + durchgestrichen' },
          { value: 'dimmed', label: 'Nur gedimmt' },
          { value: 'hidden', label: 'Ausblenden' }
        ],
        (v) => { s.chat.deletedStyle = v; saveSettings(s); }
      );
      addCheckboxRow(pane, 'Replies anzeigen', s.chat.showReplies, (v) => { s.chat.showReplies = v; saveSettings(s); });
      addCheckboxRow(pane, 'Geteilte Sub-Alerts hervorheben', s.chat.showSubAlerts, (v) => { s.chat.showSubAlerts = v; saveSettings(s); });
      addCheckboxRow(pane, 'Anpinnen (📌-Button & Pin-Banner) anzeigen', s.chat.showPinButton, (v) => { s.chat.showPinButton = v; saveSettings(s); });
      addCheckboxRow(pane, 'Tab "merged" anzeigen', s.chat.showMergedTab, (v) => { s.chat.showMergedTab = v; saveSettings(s); });
      addCheckboxRow(pane, 'Tab "@Mentions" anzeigen', s.chat.showMentionsTab, (v) => { s.chat.showMentionsTab = v; saveSettings(s); });
      addCheckboxRow(pane, 'Twitch-Pronomen anzeigen', s.chat.showPronouns, (v) => {
        s.chat.showPronouns = v;
        saveSettings(s);
      });

      const pronounLinkRow = document.createElement('div');
      pronounLinkRow.style.cssText = 'padding:0 0 6px 24px;font-size:12px;';
      const pronounLink = document.createElement('a');
      pronounLink.href = 'https://' + 'pr.alejo.io' + '/';
      pronounLink.target = '_blank';
      pronounLink.rel = 'noopener noreferrer';
      pronounLink.textContent = 'Eigene Pronomen auf pr.alejo.io festlegen ↗';
      pronounLink.style.cssText = 'color:#bf94ff;text-decoration:underline;';
      pronounLinkRow.appendChild(pronounLink);
      pane.appendChild(pronounLinkRow);

      addCheckboxRow(pane, 'Tab-Autocomplete aktivieren', s.chat.enableTabAutocomplete, (v) => { s.chat.enableTabAutocomplete = v; saveSettings(s); });
      addCheckboxRow(pane, 'Eingabe-Historie merken', s.chat.keepInputHistory, (v) => { s.chat.keepInputHistory = v; saveSettings(s); });
      addCheckboxRow(pane, 'Doppelte Nachrichten erlauben', s.chat.allowDuplicateMessages, (v) => { s.chat.allowDuplicateMessages = v; saveSettings(s); });
      return;
    }

    if (activeCategory === 'emotes') {
      addCheckboxRow(pane, 'Twitch Emotes', s.emotes.enableTwitchEmotes, (v) => { s.emotes.enableTwitchEmotes = v; saveSettings(s); });
      addCheckboxRow(pane, '7TV Emotes', s.emotes.enable7tvEmotes, (v) => { s.emotes.enable7tvEmotes = v; saveSettings(s); });
      addCheckboxRow(pane, '7TV Zero-Width Overlays', s.emotes.enable7tvZeroWidth, (v) => { s.emotes.enable7tvZeroWidth = v; saveSettings(s); });
      addCheckboxRow(pane, '7TV Name-Paints', s.emotes.enable7tvPaints, (v) => { s.emotes.enable7tvPaints = v; saveSettings(s); });
      addCheckboxRow(pane, 'BetterTTV (BTTV) Emotes', s.emotes.enableBttvEmotes, (v) => { s.emotes.enableBttvEmotes = v; saveSettings(s); });
      addCheckboxRow(pane, 'FrankerFaceZ (FFZ) Emotes', s.emotes.enableFfzEmotes, (v) => { s.emotes.enableFfzEmotes = v; saveSettings(s); });
      addCheckboxRow(pane, 'Animierte Emotes', s.emotes.animateEmotes, (v) => { s.emotes.animateEmotes = v; saveSettings(s); });
      addNumberRow(pane, 'Emote-Skalierung', s.emotes.emoteScale, 0.75, 2.0, 0.05, (v) => { s.emotes.emoteScale = v; saveSettings(s); });
      return;
    }

    if (activeCategory === 'highlights') {
      addCheckboxRow(pane, 'Eigenen Nutzernamen hervorheben', s.highlights.highlightOwnName, (v) => { s.highlights.highlightOwnName = v; saveSettings(s); });

      const addRow = document.createElement('div');
      addRow.style.cssText = 'display:flex;gap:6px;margin:8px 0;';
      const phraseInput = document.createElement('input');
      phraseInput.type = 'text';
      phraseInput.placeholder = 'Wort oder Phrase...';
      phraseInput.style.cssText = 'flex:1;background:#0e0e10;color:#efeff1;border:1px solid #3a3a44;border-radius:4px;padding:4px 8px;';
      const colorInput = document.createElement('input');
      colorInput.type = 'color';
      colorInput.value = '#9147ff';
      const soundCheck = document.createElement('input');
      soundCheck.type = 'checkbox';
      soundCheck.title = 'Ton abspielen';
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.textContent = '+';
      addBtn.style.cssText = 'padding:4px 10px;cursor:pointer;';
      addBtn.onclick = () => {
        const phrase = phraseInput.value.trim();
        if (!phrase) return;
        s.highlights.rules.push({
          phrase,
          color: colorInput.value,
          sound: soundCheck.checked,
          caseSensitive: false,
          isRegex: false
        });
        saveSettings(s);
        renderCategoryContent(pane);
      };
      addRow.append(phraseInput, colorInput, soundCheck, addBtn);
      pane.appendChild(addRow);

      s.highlights.rules.forEach((rule, idx) => {
        const item = document.createElement('div');
        item.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 6px;border-bottom:1px solid #26262c;';
        const left = document.createElement('span');
        left.style.color = rule.color || '#efeff1';
        left.textContent = rule.phrase + (rule.sound ? ' (Ton)' : '');
        const del = document.createElement('button');
        del.type = 'button';
        del.textContent = '×';
        del.style.cursor = 'pointer';
        del.onclick = () => {
          s.highlights.rules.splice(idx, 1);
          saveSettings(s);
          renderCategoryContent(pane);
        };
        item.append(left, del);
        pane.appendChild(item);
      });
      return;
    }

    if (activeCategory === 'ignores') {
      addCheckboxRow(pane, 'Bot-Commands (!befehl) ausblenden', s.ignores.hideBotCommands, (v) => { s.ignores.hideBotCommands = v; saveSettings(s); });

      [
        { title: 'Ignorierte Nutzer (Logins)', listKey: 'ignoredUsers', placeholder: 'twitchname' },
        { title: 'Ignorierte Wörter / Phrasen', listKey: 'ignoredPhrases', placeholder: 'Wort...' }
      ].forEach((cfg) => {
        const h = document.createElement('div');
        h.style.cssText = 'font-weight:600;margin-top:10px;margin-bottom:4px;';
        h.textContent = cfg.title;
        pane.appendChild(h);

        const bar = document.createElement('div');
        bar.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = cfg.placeholder;
        inp.style.cssText = 'flex:1;background:#0e0e10;color:#efeff1;border:1px solid #3a3a44;border-radius:4px;padding:4px 8px;';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '+';
        btn.style.cursor = 'pointer';
        btn.onclick = () => {
          const val = inp.value.trim();
          if (!val) return;
          s.ignores[cfg.listKey].push(val);
          saveSettings(s);
          renderCategoryContent(pane);
        };
        bar.append(inp, btn);
        pane.appendChild(bar);

        s.ignores[cfg.listKey].forEach((entry, idx) => {
          const row = document.createElement('div');
          row.style.cssText = 'display:flex;justify-content:space-between;padding:3px 6px;border-bottom:1px solid #26262c;';
          const txt = document.createElement('span');
          txt.textContent = entry;
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.textContent = '×';
          rm.style.cursor = 'pointer';
          rm.onclick = () => {
            s.ignores[cfg.listKey].splice(idx, 1);
            saveSettings(s);
            renderCategoryContent(pane);
          };
          row.append(txt, rm);
          pane.appendChild(row);
        });
      });
      return;
    }

    if (activeCategory === 'moderation') {
      addCheckboxRow(pane, 'Mod-Buttons in Usercard/Hover zeigen', s.moderation.showHoverModButtons, (v) => { s.moderation.showHoverModButtons = v; saveSettings(s); });
      addNumberRow(pane, 'Standard-Timeout (Sekunden)', s.moderation.hoverTimeoutSeconds, 1, 1209600, 60, (v) => { s.moderation.hoverTimeoutSeconds = v; saveSettings(s); });
      addCheckboxRow(pane, 'Vor dauerhaftem Ban nachfragen', s.moderation.confirmBeforeBan, (v) => { s.moderation.confirmBeforeBan = v; saveSettings(s); });
      addCheckboxRow(pane, 'Mod-Aktionen protokollieren', s.moderation.logModActions, (v) => { s.moderation.logModActions = v; saveSettings(s); });
      return;
    }
    if (activeCategory === 'badges') {
      const info = document.createElement('div');
      info.style.cssText = 'font-size:12px;color:#adadb8;margin-bottom:8px;';
      info.textContent =
        'PNG, WebP oder GIF bis 32 KB. Neue Einreichungen werden erst nach manueller Prüfung sichtbar.';
      pane.appendChild(info);

      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/png,image/webp,image/gif';
      fileInput.style.cssText = 'display:block;margin-bottom:6px;';

      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.placeholder = 'Badge-Tooltip (z. B. Supporter)';
      titleInput.maxLength = 40;
      titleInput.style.cssText =
        'width:100%;box-sizing:border-box;margin-bottom:6px;background:#0e0e10;color:#efeff1;border:1px solid #3a3a44;border-radius:4px;padding:5px 8px;';

      const targetInput = document.createElement('input');
      targetInput.type = 'text';
      targetInput.placeholder = 'Ziel-Twitch-User-ID (leer = eigenes Konto, fremde ID nur als Admin)';
      targetInput.style.cssText =
        'width:100%;box-sizing:border-box;margin-bottom:8px;background:#0e0e10;color:#efeff1;border:1px solid #3a3a44;border-radius:4px;padding:5px 8px;';

      const btnBar = document.createElement('div');
      btnBar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;';

      const uploadBtn = document.createElement('button');
      uploadBtn.type = 'button';
      uploadBtn.textContent = 'Badge einreichen';
      uploadBtn.style.cssText =
        'padding:5px 10px;background:#9147ff;color:#fff;border:0;border-radius:4px;cursor:pointer;';

      const clearOwnBtn = document.createElement('button');
      clearOwnBtn.type = 'button';
      clearOwnBtn.textContent = 'Badges löschen';
      clearOwnBtn.style.cssText =
        'padding:5px 10px;background:#3a1d24;color:#ff8a8a;border:1px solid #6e2d3b;border-radius:4px;cursor:pointer;';

      const status = document.createElement('div');
      status.style.cssText = 'font-size:12px;color:#d2b8ff;margin-bottom:10px;';

      uploadBtn.onclick = async () => {
        if (!window.customBadges) return;
        const file = fileInput.files && fileInput.files[0];
        if (!file) {
          status.textContent = 'Bitte zuerst eine Bilddatei auswählen.';
          return;
        }
        status.textContent = 'Wird hochgeladen...';
        try {
          const res = await window.customBadges.uploadBadge(
            file,
            titleInput.value.trim() || 'Custom Badge',
            targetInput.value.trim()
          );
          status.textContent =
            res.status === 'approved'
              ? 'Direkt freigegeben und aktiv.'
              : 'Eingereicht – wartet auf manuelle Freigabe.';
          fileInput.value = '';
          titleInput.value = '';
        } catch (err) {
          status.textContent = 'Fehler: ' + err.message;
        }
      };

      clearOwnBtn.onclick = async () => {
        if (!window.customBadges) return;
        try {
          await window.customBadges.deleteBadgesForUser(targetInput.value.trim());
          status.textContent = 'Badges entfernt.';
        } catch (err) {
          status.textContent = 'Fehler: ' + err.message;
        }
      };

      btnBar.append(uploadBtn, clearOwnBtn);
      pane.append(fileInput, titleInput, targetInput, btnBar, status);

      // Admin-Prüfliste (nur sichtbar, wenn dein Twitch-Konto ADMIN_USER_ID entspricht)
      const queueWrap = document.createElement('div');
      pane.appendChild(queueWrap);

      if (window.customBadges && typeof window.customBadges.fetchPending === 'function') {
        window.customBadges
          .fetchPending()
          .then((data) => {
            if (!data || !data.isAdmin) return;
            const heading = document.createElement('div');
            heading.style.cssText =
              'font-weight:700;margin-top:8px;margin-bottom:6px;padding-top:8px;border-top:1px solid #2f2f35;';
            heading.textContent = 'Offene Badge-Prüfungen (' + data.pending.length + ')';
            const statsLine = document.createElement('div');
            statsLine.style.cssText = 'font-size:12px;color:#adadb8;margin-bottom:8px;';
            queueWrap.appendChild(statsLine);

            const tc = window.twitchChat;
            if (tc && tc.token) {
              const statsUrl =
                'https://' + 'browserino-badges.hp1234.workers.dev' + '/api/stats';
              fetch(statsUrl, {
                headers: { Authorization: 'Bearer ' + tc.token }
              })
                .then((r) => (r.ok ? r.json() : null))
                .then((st) => {
                  const days = (st && st.days) || {};
                  const today = new Date().toISOString().slice(0, 10);
                  const total = Object.values(days).reduce((sum, n) => sum + Number(n || 0), 0);
                  statsLine.textContent =
                    'Anonyme Starts – Heute: ' + Number(days[today] || 0) + ' • Gesamt: ' + total;
                })
                .catch(() => {});
            }

            queueWrap.appendChild(heading);

            if (!data.pending.length) {
              const none = document.createElement('div');
              none.style.cssText = 'font-size:12px;color:#adadb8;';
              none.textContent = 'Keine offenen Einreichungen.';
              queueWrap.appendChild(none);
              return;
            }

            data.pending.forEach((item) => {
              const row = document.createElement('div');
              row.style.cssText =
                'display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #26262c;';

              const preview = document.createElement('img');
              preview.src = item.url;
              preview.alt = item.title;
              preview.style.cssText = 'width:24px;height:24px;object-fit:contain;';

              const meta = document.createElement('div');
              meta.style.cssText = 'flex:1;font-size:12px;';
              meta.textContent =
                item.title +
                ' • Ziel-ID: ' +
                item.targetUserId +
                ' • von ' +
                (item.submittedByName || item.submittedById);

              const okBtn = document.createElement('button');
              okBtn.type = 'button';
              okBtn.textContent = 'Freigeben';
              okBtn.style.cssText =
                'padding:4px 8px;background:#1f4e3d;color:#fff;border:0;border-radius:4px;cursor:pointer;';
              okBtn.onclick = async () => {
                await window.customBadges.approveBadge(item.id);
                renderCategoryContent(pane);
              };

              const noBtn = document.createElement('button');
              noBtn.type = 'button';
              noBtn.textContent = 'Ablehnen';
              noBtn.style.cssText =
                'padding:4px 8px;background:#7f1d1d;color:#fff;border:0;border-radius:4px;cursor:pointer;';
              noBtn.onclick = async () => {
                await window.customBadges.rejectBadge(item.id);
                renderCategoryContent(pane);
              };

              row.append(preview, meta, okBtn, noBtn);
              queueWrap.appendChild(row);
            });
          })
          .catch(() => {});
      }
      return;
    }

    if (activeCategory === 'download') {
      const heading = document.createElement('div');
      heading.style.cssText = 'font-size:15px;font-weight:700;margin-bottom:6px;';
     heading.textContent = 'Browserino v1.1.1 für Windows';

      const desc = document.createElement('div');
      desc.style.cssText = 'font-size:12px;color:#adadb8;margin-bottom:12px;line-height:1.45;';
      desc.textContent =
        'Lade den aktuellen Windows-Installer (x64, NSIS) direkt hier herunter.';

   const dlBtn = document.createElement('a');
   dlBtn.href = 'https://github.com/browserinochat/browserino/releases/download/v1.1.2/Browserino_1.1.2_x64-setup.exe';
   dlBtn.target = '_blank';
   dlBtn.rel = 'noopener noreferrer';
   dlBtn.textContent = '⬇ Download für Windows (.exe)';
   dlBtn.style.cssText =
     'display:inline-block;padding:8px 14px;background:#4a90e2;color:#ffffff;text-decoration:none;font-weight:600;border-radius:4px;';
   dlBtn.addEventListener('click', (e) => {
     e.preventDefault();
     openExternalUrl(dlBtn.href);
   });

      const hint = document.createElement('div');
      hint.style.cssText = 'font-size:11px;color:#8a8a8a;margin-top:10px;';
      hint.textContent =
        'Hinweis: Bei unsignierten Programmen zeigt Windows SmartScreen beim ersten Start einen Warnhinweis an. Dann bitte auf: „Weitere Informationen → Trotzdem ausführen“.';

      pane.append(heading, desc, dlBtn, hint);
      return;
    }
 
    if (activeCategory === 'account') {
      addCheckboxRow(pane, 'Beim Laden automatisch mit EventSub verbinden', s.account.autoConnectOnLoad, (v) => { s.account.autoConnectOnLoad = v; saveSettings(s); });

      const btnRow = document.createElement('div');
      btnRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;';

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.textContent = 'Settings als JSON exportieren';
      expBtn.style.cursor = 'pointer';

      const impBtn = document.createElement('button');
      impBtn.type = 'button';
      impBtn.textContent = 'JSON importieren';
      impBtn.style.cursor = 'pointer';

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.textContent = 'Auf Standard zurücksetzen';
      resetBtn.style.cursor = 'pointer';
      const jsonArea = document.createElement('textarea');
      jsonArea.rows = 8;
      jsonArea.value = exportSettingsJson();
      jsonArea.style.cssText = 'width:100%;box-sizing:border-box;background:#0e0e10;color:#efeff1;border:1px solid #3a3a44;border-radius:4px;padding:6px;font-family:monospace;font-size:12px;';

      expBtn.onclick = () => {
        jsonArea.value = exportSettingsJson();
      };
      impBtn.onclick = () => {
        try {
          importSettingsJson(jsonArea.value);
          renderCategoryContent(pane);
        } catch {
          alert('Ungültiges JSON in den Einstellungen.');
        }
      };
      resetBtn.onclick = () => {
        saveSettings(DEFAULT_SETTINGS);
        renderCategoryContent(pane);
      };

      btnRow.append(expBtn, impBtn, resetBtn);
      pane.append(btnRow, jsonArea);
    }
  }

  function ensureOverlay() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.id = 'chatterinoSettingsTab';
    overlayEl.style.cssText = [
      'position:fixed',
      'inset:44px 16px 56px 16px',
      'max-width:780px',
      'margin:0 auto',
      'display:none',
      'flex-direction:column',
      'background:#18181b',
      'color:#efeff1',
      'border:1px solid #3a3a44',
      'border-radius:8px',
      'box-shadow:0 12px 36px rgba(0,0,0,0.65)',
      'z-index:10000',
      'overflow:hidden',
      'font-size:13px'
    ].join(';');

    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#23232a;border-bottom:1px solid #3a3a44;font-weight:700;';
    const title = document.createElement('span');
    title.textContent = 'Browserino Settings';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'background:transparent;border:0;color:#efeff1;font-size:18px;cursor:pointer;';
    closeBtn.onclick = closeSettings;
    topBar.append(title, closeBtn);

    const body = document.createElement('div');
    body.style.cssText = 'display:flex;flex:1;min-height:0;';

    const sidebar = document.createElement('nav');
    sidebar.style.cssText = 'width:170px;background:#141417;border-right:1px solid #2f2f35;display:flex;flex-direction:column;padding:6px;';

    const contentPane = document.createElement('div');
    contentPane.style.cssText = 'flex:1;overflow-y:auto;padding:12px 14px;';

    function renderNav() {
      sidebar.innerHTML = '';
      CATEGORIES.forEach((cat) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = tr(cat.label);
        btn.style.cssText = [
          'text-align:left',
          'padding:7px 9px',
          'margin-bottom:2px',
          'border:0',
          'border-radius:4px',
          'cursor:pointer',
          'color:#efeff1',
          'background:' + (activeCategory === cat.id ? '#9147ff' : 'transparent')
        ].join(';');
         btn.onclick = () => {
          if (cat.id === 'help') {
            openExternalUrl(window.location.origin + '/help.html');
            return;
          }

          activeCategory = cat.id;

          renderNav();
          renderCategoryContent(contentPane);
        };
        sidebar.appendChild(btn);
      });
    }

    renderNav();
    renderCategoryContent(contentPane);
    body.append(sidebar, contentPane);

    const footer = document.createElement('div');
    footer.style.cssText =
      'padding:6px 12px;text-align:right;font-size:11px;background:#141417;border-top:1px solid #2f2f35;';

    const footerLink = document.createElement('a');
    footerLink.href = 'https://' + 'www.twitch.tv' + '/browserino';
    footerLink.target = '_blank';
    footerLink.rel = 'noopener noreferrer';
    footerLink.textContent = '© Browserino';
    footerLink.style.cssText = 'color:#adadb8;text-decoration:none;';
    footer.appendChild(footerLink);

    overlayEl.append(topBar, body, footer);
    document.body.appendChild(overlayEl);
    return overlayEl;
  }

  function openSettings() {
    const el = ensureOverlay();
    el.style.display = 'flex';
  }

  function closeSettings() {
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function toggleSettings() {
    const el = ensureOverlay();
    el.style.display = el.style.display === 'flex' ? 'none' : 'flex';
  }

  function mountSettingsButton() {
      const header =
      document.getElementById('titleBarRight') ||
      document.querySelector('header') ||
      document.body;
    if (document.getElementById('openSettingsTabBtn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'openSettingsTabBtn';
    btn.textContent = '⚙ Settings';
    btn.style.cssText = 'padding:4px 8px;background:#2f2f35;color:#efeff1;border:1px solid #46464f;border-radius:4px;cursor:pointer;';
    btn.addEventListener('click', toggleSettings);
    header.appendChild(btn);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSettings();
  });

  applySettingsCss(currentSettings);
  mountSettingsButton();

  window.chatterinoSettings = {
    DEFAULT_SETTINGS,
    get: () => currentSettings,
    loadSettings,
    saveSettings,
    exportSettingsJson,
    importSettingsJson,
    open: openSettings,
    close: closeSettings,
    toggle: toggleSettings
  };
})();

