# Nightcord (25時、ナイトコードで。)

[简体中文](README.md) · [日本語](README.ja.md) · **English**

---

A non-profit **"25-ji, Nightcord de."** fan-made web workspace modeled after the late-night voice and text channel interface. It launches directly into **Edit Mode** so you can compose roleplay conversations, attach media files, set custom timestamps, and play logs back chronologically; click the yellow button on the right side of the channel header at any time to switch into the clean **Immersive Mode**. The app also includes a browser-direct **AI Group Chat** mode, an open-source UI shell template with a `SKILL.md` style guide, and a Cloudflare Pages + D1 visit counter page.

> Video Tutorials: [Bilibili](https://www.bilibili.com/video/BV1EgyWzfEtm) | [YouTube](https://www.youtube.com/watch?v=-9kCDzlmh4s)

---

## 1. Main Workspace (Edit, Immersive, and Auto-Playback)

The app starts in **Edit Mode** by default. Switch modes with the bright **yellow button** on the right side of the channel header or the **Cyan, Yellow, and Pink** window dots in the top-right corner:

1. **Edit Mode (Default on Launch / Top-Right Cyan Dot)**
   - **Speakers & Roster**: The two-tier Studio dock above the input bar starts with `K`, `雪`, `えななん`, and `Amia`. Click any speaker to post as them, or use the edit/add buttons on the right to rename characters, upload custom avatars, or add/remove extra members. Long-press or right-click a speaker tab to insert `@mention`.
   - **Composing & Inline Edits**: Use **`Aa`** to toggle bold on the current message, **`♪`** to insert a note symbol, or the right-hand controls to send text or record live voice audio. Every message row shows a **`···`** button (plus long-press/right-click support) to **edit inline** or **delete**, automatically updating `昨日` / `今日` date dividers.
   - **Media & Attachments**: Send images (as a classic filename card or inline preview), **MP4** videos, **MP3** audio files, and expandable text documents (`.txt` / `.md`), with customizable display filenames before sending.
   - **Custom Timestamps**: Open the **`Time`** drawer to choose any year (`2000–3000`), date, and time; validation ensures new timestamps never predate the previous message.
   - **Sidebar Presence Controls**: Click **`···`** (or long-press/right-click) on any member row to switch **`Online / Voice Chat / Offline`**. Enabling **"Add time for status change"** stores the transition silently on the timeline for synchronized playback; clicking a voice member's mic icon toggles mute.
   - **Canonical Palette & iOS Keyboard Fix**: Built strictly on the original Nightcord palette (`#3E365B` deep purple, `#51476A` light purple, `#6B6483` file cards, `#45DDFD` / `#FFDD57` / `#FE55A8` dots, `#29203B` / `#2C2946` top dividers), with visual-viewport recovery so iOS Safari does not remain stuck zoomed/cropped after dismissing the keyboard.

2. **Immersive Mode (Yellow Header Button / Top-Right Yellow Dot)**
   - Click the yellow **Immersive Mode** button on the right side of the channel bar (or the top-right **Yellow Dot**) to hide all editing bars and lock the input field. Character names and the Immersive view remain in Japanese regardless of your control UI language, ready for screenshots or recordings. Click the Cyan Dot whenever you want to return to Edit Mode.

3. **Auto-Playback Mode (Top-Right Pink Dot)**
   - Opens playback options and automatically enters Immersive Mode while sending messages step-by-step:
     - **Pacing**: **Timestamp Flow** (`Exact Real-Time` or `Proportional 10x–300x`, minimum `0.5s` step and `1m` proportional cap) or **Fixed Interval** (`0.5s – 60s`).
     - **Date Anchor**: Pin dates to **Today** or let timestamps advance naturally across midnight (`昨日` / `今日`).
     - **Sidebar Sync**: Optionally replay timestamped member Online / Voice / Offline changes alongside chat lines. Click the Pink Dot again mid-playback to adjust or stop.

4. **Top-Left Dropdown (`25時、ナイトコードで。▾`)**
   - Switch, create, clone from template, or delete conversations, and change interface language (`中文` / `日本語` / `EN`).
   - **JSON Backup Export & Import**: Bundles standard conversations, scheduled presence events, custom members, AI conversations and settings, UI language, and `IndexedDB` local media blobs; cache clearing requires two-step confirmation.
   - Reopen the 6-step walkthrough anytime.

---

## 2. Zero-Backend AI Group Chat Mode (`#ai` / `?view=ai` / `/ai`)

Select **AI Chat Mode** from the top-left `25時、ナイトコードで。▾` menu. All model requests go directly from your browser; API keys, endpoints, and chat history stay in `localStorage`.

1. **Providers & Model Discovery**
   - Supports **OpenAI-compatible**, **DeepSeek**, **Google Gemini**, and **Anthropic Claude** APIs with preset base URLs for major providers.
   - Fetching models displays only IDs returned by your active endpoint, or you can enter a model ID manually and test the connection.

2. **Global Settings (Cyan Dot) & Per-Character Config**
   - **Profile & Setting**: Set your display name, avatar, persona, and a shared late-night scene prompt.
   - **Cadence & Timing**: Configure follow-up banter probability (`0%–100%`), reply length (`Short`, `Normal`, `Detailed`, with a `40–2000` char limit slider), model output language (`Auto` / `简体中文` / `繁體中文` / `English` / `日本語`), Web Search toggle, Deep Thinking toggle (`<think>` blocks stripped from chat while still counting thinking tokens), and either device time or structured `set_send_time` AI timing.
   - **Per-Character Prompts & Live Presence**: Long-press or open any member to apply official-lore character presets, adjust temperature, or bind dedicated models/keys. Current voice, online, mute, and offline states are sent to the model context in real time, and models can use `@mentions` or send work-in-progress file cards.

3. **Auto-Chat, Usage Monitor & Copy to Main**
   - Click the **Yellow Dot** to toggle autonomous banter (`2–20s` steady pacing or `5s–30m` randomized **Companion Mode** with optional random presence shifts).
   - The top-left dropdown includes **API Usage Monitor** (reported tokens per session and all-time), **Copy Chat to Main** (for further editing or playback), and **Return to Main** (returns cleanly to Edit Mode).

---

## 3. Open-Source UI Template & Nightcord Style Skill (`#template`)

If you want only the clean Nightcord shell without editor or AI logic, open **UI Template** from the top-left dropdown (or visit `#template`, `?view=template`, or `/template`):

- Toggle desktop and mobile live previews and click any swatch in the color table to copy its Hex token.
- Copy or download ready-to-use **`NightcordTemplate.tsx`** (React + Tailwind) or single-file **`nightcord-ui-template.html`**.
- **Nightcord Style Skill (`SKILL.md`)**: Accessible directly from the header link and code switcher tab, documenting exact palette tokens, layout sizing, SVG paths, modals, and implementation guidelines.

---

## 4. Visit Counter, `/admin` Page & Cloudflare Pages Deployment

A silent visit counter runs in the background without altering the main app UI, backed by **Cloudflare Pages**, **Pages Functions**, and **Cloudflare D1**:

- `src/App.tsx`: Sends one background `fetch('/api/hit').catch(() => {})` on main routes (skipped on `/admin`).
- `functions/api/hit.js`: Uses D1 binding `DB` to run `UPDATE site_stats SET total = total + 1 WHERE id = 1`, returning HTTP `204` (`Cache-Control: no-store`) on success or HTTP `500` on failure.
- `functions/api/count.js`: Uses D1 binding `DB` to run `SELECT total FROM site_stats WHERE id = 1`, returning `{"count": number}` or `{ count: null, error }` with HTTP `500` on failure.
- `migrations/0001_create_site_stats.sql`: Creates the `site_stats` table and seeds `id = 1, total = 0`.
- `public/admin/index.html` & `public/_redirects`: Serves `/admin` as an isolated static page showing total visits and release notes.
- **Cloudflare Pages Settings**: Build command `npm run build`, output directory `dist`, and D1 binding `DB` pointing to `nightcord-db` (run `migrations/0001_create_site_stats.sql` in the D1 Console before deploying).

---

## 5. Local Development & Commands

```bash
npm install
npm run dev      # Start local dev server on port 3000
npm run build    # Build production bundle into ./dist
npm run lint     # TypeScript check (tsc --noEmit)
npx tsx --test src/utils/nightcordState.test.ts src/utils/aiClient.test.ts src/utils/errorDiagnostics.test.ts
```

> Local `vite dev` does not execute Cloudflare Pages Functions, so `/admin` reports visit count unavailable locally. Custom third-party AI endpoints must allow browser CORS requests.

---

## 6. Disclaimer, License & Links

- **Fan-Work Disclaimer**: Non-profit fan-made derivative work for personal use and frontend study; not affiliated with official rights holders.
- **Original IP Copyright**: Character concepts, names, visual motifs, and **Nightcord ("25-ji, Nightcord de.")** intellectual property belong to **SEGA** and the original copyright holders.
- **License**: Original source code, UI templates, and `SKILL.md` in this repository are licensed under **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)** (Attribution-NonCommercial-ShareAlike 4.0 International), without affecting SEGA's rights over the original IP.

Links:

- Homepage: [https://esahhk.xyz](https://esahhk.xyz)
- GitHub: [https://github.com/esahhk/nightcord_fan](https://github.com/esahhk/nightcord_fan)
- Bilibili: [https://space.bilibili.com/2058030122](https://space.bilibili.com/2058030122)
- Video Tutorial (Bilibili): [https://www.bilibili.com/video/BV1EgyWzfEtm](https://www.bilibili.com/video/BV1EgyWzfEtm)
- Video Tutorial (YouTube): [https://www.youtube.com/watch?v=-9kCDzlmh4s](https://www.youtube.com/watch?v=-9kCDzlmh4s)
- Contact: [esahhk@outlook.com](mailto:esahhk@outlook.com)
