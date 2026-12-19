# Nightcord (25時、ナイトコードで。)

[简体中文](README.md) · [日本語](README.ja.md) · **English**

---

A non-profit fan-made **"25-ji, Nightcord de."** web workspace modeled on the late-night voice and text channel screen. It opens directly in **Edit Mode** so you can draft conversations, attach local images/audio/video, set message timestamps, and play logs back chronologically; clicking the yellow button at the top right switches immediately into clean **Immersive Mode**.

Alongside the editor, the repo includes a browser-direct **AI Group Chat** mode, an extractable **UI Template + `SKILL.md`**, a dual-theme **Stage view** (`#stage`), a client **Downloads** page (`/downloads`), and a static **Admin** counter page (`/admin`).

> Video Walkthroughs: [Bilibili](https://www.bilibili.com/video/BV1EgyWzfEtm) | [YouTube](https://www.youtube.com/watch?v=-9kCDzlmh4s)

---

## 1. Main Workspace (Edit, Immersive, and Auto-Playback)

The app launches in **Edit Mode**. Switch views using the yellow **Immersive Mode** button in the channel header or the **Cyan, Yellow, and Pink** window dots at the top right:

1. **Edit Mode (Default / Cyan Dot)**
   - **Speakers & Per-Conversation Rosters**: The dock above the input bar starts with `K`, `雪`, `えななん`, and `Amia`. Click a speaker to post as them, or long-press / right-click a speaker tab to insert `@mention`. Each conversation carries its own roster; when adding or removing custom members, you can keep changes scoped to the active chat or apply them globally across all chats.
   - **Composing & Inline Edits**: Use **`Aa`** to toggle bold on the current line, **`♪`** to insert a music note, or the right-hand controls to send text or record live voice audio. Click **`···`** on any sent message (or long-press / right-click) to **edit** or **delete** inline, with `昨日` / `今日` date dividers recalculated automatically.
   - **Media & Files**: Attach images (displayed either as a classic filename card or full image preview), **MP4** video, **MP3** audio, and expandable text documents (`.txt` / `.md`), with customizable filenames before sending.
   - **Custom Timestamps**: Open the **`Time`** drawer (`2000–3000`) to set date and time manually; validation prevents timestamps from going backwards relative to the previous message.
   - **Sidebar Member Presence**: Open **`···`** on any member (or long-press / right-click) to switch **Online / Voice Chat / Offline**. Checking **"Add time for status change"** saves transitions quietly onto the timeline so Auto-Playback replays joins, leaves, and channel switches at the right points. Clicking a voice member's mic icon toggles mute.
   - **Palette & Compatibility**: Built on the canonical Nightcord palette (`#3E365B`, `#51476A`, `#6B6483`, `#29203B` / `#2C2946`), includes iOS Safari visual-viewport recovery after closing the keyboard, and compiles down to ES2015 / Chrome 74 via Vite's built-in esbuild so Android 9 WebView runs cleanly without `@vitejs/plugin-legacy`.

2. **Immersive Mode (Yellow Button / Yellow Dot)**
   - Hides editing controls and locks the composer for screenshots or screen recording. Even when your menu language is Chinese or English, the Immersive view and character names stay in Japanese. Click the Cyan Dot to jump back into Edit Mode.

3. **Auto-Playback Mode (Pink Dot)**
   - Opens playback settings and switches into Immersive Mode while replaying messages sequentially:
     - **Pacing**: **Timestamp Flow** (`Exact Real-Time` or `10x–300x` proportional speedup, minimum `0.5s` step and `1m` proportional cap) or **Fixed Interval** (`0.5s – 60s`).
     - **Date Anchor**: Pin dates to **Today** or let timestamps roll across midnight (`昨日` / `今日`).
     - **Status Replay**: Toggle whether scheduled sidebar Online / Voice / Offline events replay alongside chat messages. Click the Pink Dot again mid-run to adjust or stop.

4. **Top-Left Dropdown (`25時、ナイトコードで。▾`)**
   - Switch, create (blank or cloned from template), or delete chats, and toggle UI language (`中文` / `日本語` / `EN`).
   - **JSON Backup Export & Import**: Bundles standard chats, scheduled status events, rosters, AI chats/configs, UI language, and `IndexedDB` media (`nightcord_local_media_v1`); clearing local cache requires two-step confirmation.
   - **Client Downloads & Privacy Policy**: Includes a **Download App** entry right below Clear Local Cache, and a **Privacy Policy** link at the bottom of the dropdown (as well as under the onboarding guide).

---

## 2. Browser-Direct AI Group Chat Mode (`#ai` / `?view=ai` / `/ai`)

Open **AI Chat Mode** from the top-left `25時、ナイトコードで。▾` dropdown. No site backend proxies your prompts—requests go straight from your browser to the API you configure, and keys/history remain in local `localStorage`.

1. **Protocols & Model Discovery**
   - Supports **OpenAI-compatible**, **DeepSeek**, **Google Gemini**, and **Anthropic Claude** protocols with official provider presets.
   - Fetching models lists only IDs returned by your active endpoint; you can also enter any model ID manually and test the connection.

2. **Settings (Cyan Dot) & Per-Chat Member Management**
   - **Per-Chat by Default, Apply to All When Needed**: Opening **Settings** edits only the active AI conversation by default; click **Apply to All AI Chats** at the bottom when you want to sync settings across every AI chat.
   - **Add, Edit & Remove Members per Chat**: Use **+ Add Member** in the left sidebar or any member's **`···`** menu (long-press / right-click) to edit profiles, remove a member from just the current chat or all chats, load Nightcord presets, or assign per-member models and API keys.
   - **Pacing, Length & Live Presence**: Set follow-up reply chance (`0%–100%`), reply length (**Short** / **Normal** / **Detailed**, `40–2000` chars cap), output language (`Auto` / `简体中文` / `繁體中文` / `English` / `日本語`), temperature, **Web Search**, and **Deep Thinking** (`<think>` blocks stripped from the stream while counting thinking tokens). Voice, online, mute, and offline states sync directly into model context, with `@mentions` and WIP file cards.

3. **Auto-Chat, Usage Monitor & Copy to Main**
   - Click the **Yellow Dot** to start/stop autonomous banter (`2–20s` steady pacing or `5s–30m` randomized **Companion Mode** with optional random presence shifts).
   - The top-left menu includes **API Usage Monitor** (reported tokens per session and all-time), **Copy Chat to Main**, and **Return to Main**.

---

## 3. Client Downloads, UI Template & Stage View

1. **Client Downloads Page (`/downloads` / `?view=downloads` / `#downloads`)**
   - GitHub Actions (`.github/workflows/sync-software-release.yml` + `scripts/sync-software-release.mjs`) sync release metadata from `esahhk/nightcord-software` into `public/app/version.json`, `public/app/update.json`, and `public/app/releases/catalog.json`, preserving release history without committing heavy installers into Git or exceeding Cloudflare Pages' 25 MiB file limit.
   - Detects the visitor's OS (`Android`, `Windows`, `macOS`, `Linux`, `iOS`), points primary downloads to `https://download.esahhk.xyz/app/releases/{version}/{filename}` with one-click fallback to GitHub Releases, and exposes `SHA-256` copy buttons.

2. **Open-Source UI Template (`#template` / `?view=template` / `/template`)**
   - Desktop/mobile live previews, click-to-copy Hex color tokens, and exportable **`NightcordTemplate.tsx`**, single-file **`nightcord-ui-template.html`**, and **`SKILL.md`**.

3. **Nightcord Stage View (`#stage` / `?view=stage` / `/stage`)**
   - Accessible from the left dropdown, offering `colors` and `colorslist2` theme switching.

---

## 4. Visit Counter, `/admin` & Error Diagnostics

A background counter runs on **Cloudflare Pages + Pages Functions + Cloudflare D1** without touching the main UI:

- `src/utils/analyticsCount.ts`: On online HTTP(S) visits outside `/admin`, prefers `navigator.sendBeacon('/api/hit', '')` and falls back to `GET /api/hit`.
- `functions/api/hit.js`: Accepts `POST`, `GET`, `HEAD`, and `OPTIONS`, increments `UPDATE site_stats SET total = total + 1 WHERE id = 1` via D1 binding `DB` (`200` / `204`, with CORS and `Alt-Svc: clear`), and returns `500` with explicit error codes if uninitialized.
- `functions/api/count.js`: Queries `SELECT total FROM site_stats WHERE id = 1` and returns `{"count": number}`.
- `public/admin/index.html`: Isolated static page (written in ES5 syntax for older WebViews) displaying total visits, version changelog, and a built-in diagnostics modal with secret masking.
- `migrations/0001_create_site_stats.sql` & `wrangler.jsonc`: Schema seed SQL and `DB -> nightcord-db` binding; Pages build uses `npm run build` with output `dist`.

---

## 5. Local Development & Tests

```bash
npm install
npm run dev      # Start Vite dev server on port 3000 (in-memory mock for /api/hit, /api/count, /version.json)
npm run build    # Build production bundle into ./dist (target: es2015 / chrome74)
npm run lint     # Run TypeScript check (tsc --noEmit)
npm run test:api # Run /api/hit and /api/count availability tests
npx tsx --test src/utils/nightcordState.test.ts src/utils/softwareDownloads.test.ts src/utils/aiClient.test.ts src/utils/errorDiagnostics.test.ts scripts/sync-software-release.test.mjs
```

> Note: Local `vite dev` mocks `/api/count` in memory for convenience; persistent counts come from Cloudflare Pages + D1 (`nightcord-db`). External AI endpoints used in AI Chat Mode must allow browser CORS requests.

---

## 6. Disclaimer, License & Links

- **Fan-Work Disclaimer**: Non-profit derivative web app for personal sharing and frontend study; not affiliated with official rights holders.
- **Original IP Copyright**: **"25-ji, Nightcord de."** characters, names, and visual designs belong to **SEGA** and the original copyright holders.
- **License**: Original source code, templates, and style guidelines in this repo are licensed under **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)**.

Links:

- Homepage: [https://esahhk.xyz](https://esahhk.xyz)
- GitHub: [https://github.com/esahhk/nightcord_fan](https://github.com/esahhk/nightcord_fan)
- Bilibili: [https://space.bilibili.com/2058030122](https://space.bilibili.com/2058030122)
- Video Tutorial (Bilibili): [https://www.bilibili.com/video/BV1EgyWzfEtm](https://www.bilibili.com/video/BV1EgyWzfEtm)
- Video Tutorial (YouTube): [https://www.youtube.com/watch?v=-9kCDzlmh4s](https://www.youtube.com/watch?v=-9kCDzlmh4s)
- Contact: [esahhk@outlook.com](mailto:esahhk@outlook.com)
