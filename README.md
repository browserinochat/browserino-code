# Browserino

A compact, Chatterino-inspired Twitch chat client for desktop browsers, mobile devices, and Windows (Tauri v2). Runs directly in the browser without installation and keeps your settings, channels, and chat history locally on your device.

## Live & Download

- **Web App (Desktop & Mobile):** `https://chat.browserino.workers.dev/`
- **Windows Installer (x64, NSIS):** Available via [GitHub Releases](https://github.com/browserinochat/browserino/releases)
- **Help & Documentation:** Available inside the app under **[⚙ Settings → Help & Docs](https://chat.browserino.workers.dev/help)**

## Features

- **Chatterino-style layout for desktop & mobile:** Sharp channel tabs with drag-and-drop reordering (mouse and touch), individually toggleable `merged` and `@Mentions` tabs, red live dot for active streams, and adjustable GUI zoom.
- **Emotes & hover menu:** Support for Twitch, 7TV, BetterTTV, and FrankerFaceZ emotes (including zero-width overlays), hover zoom, and a click menu with direct provider links.
- **Badges & pronouns:** Twitch, 7TV, Homies, Chatterino, FFZ, BTTV, and DankChat badges, 7TV name paints, and optional Twitch pronouns via [pr.alejo.io](https://pr.alejo.io).
- **Custom Browserino badges:** Logged-in Twitch users can submit up to three PNG, WebP, or GIF badges (max. 32 KB) with a hover tooltip under **⚙ Settings → Custom Badges**. Once manually approved, they appear next to your name for all Browserino users.
- **Chat tools & moderation:** Replies, pinned messages, highlights with optional sound, ignore filters, Tab autocomplete, input history, JSON backup export/import, and German/English settings UI.

## Project Structure

- `index.html`, `styles.css` – Main UI and desktop/mobile styling
- `app.js` – Tabs, message list, drag-and-drop, live status, and local history
- `settings.js` – Settings dialog (German/English), backup export/import, and download tab
- `twitch.js`, `twitchBadges.js`, `userCard.js` – Twitch login, chat connection, badges, and user card
- `sevenTv.js`, `sevenTvCosmetics.js`, `extraEmotes.js`, `emoteMenu.js` – Emotes, name paints, and emote menu
- `homiesBadges.js`, `extraBadges.js`, `customBadges.js`, `pronouns.js` – Client badges, custom badges, and pronouns
- `help.html` – Help and documentation page


## AI Disclaimer

Parts of this project (debugging and parts of the Windows Installer) were created with the help of AI and subsequently adapted, tested, and integrated by me.

## Privacy & Local Storage

Settings, open channels, tab order, pinned messages, and local chat history are stored in your browser (`localStorage`). Secrets such as the admin password and the private signing key for desktop releases live exclusively in Cloudflare Workers and GitHub Actions Secrets and are not part of this repository.

## Badge API

[https://browserino-badges.browserino.workers.dev/api/badges](https://browserino-badges.browserino.workers.dev/api/badges)
