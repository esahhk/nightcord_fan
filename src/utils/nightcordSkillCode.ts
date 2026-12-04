export const NIGHTCORD_STYLE_SKILL_MD = `---
name: nightcord-ui-style
description: >-
  Complete visual design system, layout geometry, color palette, typography,
  custom SVG assets, mobile viewport anti-zoom rules, component recipes, and
  anti-patterns for building interfaces in the Nightcord (25時、ナイトコードで。)
  late-night desktop voice & chat style. Use whenever creating or restyling
  web apps, chat workspaces, dashboards, modals, or admin consoles in authentic
  Nightcord aesthetic.
---

# Nightcord UI Style System (25時、ナイトコードで。)

Build calm, muted violet desktop application interfaces modeled faithfully after the canonical Nightcord (\`nightcord\`) communication client. Every surface lives inside two primary violet tiers (\`#3E365B\` chrome/rail/composer and \`#51476A\` stream/active channel), elevated \`#6B6483\` file blocks, tight \`1px\` top horizontal dividers (\`#29203B\` and \`#2C2946\`), crisp white crescent channel glyphs, and bright \`#45DDFD\` / \`#FFDD57\` / \`#FE55A8\` indicators.

---

## 1. Visual Character & Design Rules

- **Atmosphere**: 01:00 AM creative work session — muted dusty-violet surfaces (\`#3E365B\` and \`#51476A\`), clean text legibility without dark black glare, zero neon glow effects, zero frosted-glass blur.
- **Hierarchy by Two-Tier Violet Contrast**: Separate the top \`28px\` window bar, \`228px\` navigation rail, and bottom composer (\`#3E365B\`) from the main chat canvas, right channel header, and active sidebar channel (\`#51476A\`), topped off by \`#6B6483\` file attachment cards and \`1px\` hairline dividers (\`#29203B\` upper rule, \`#2C2946\` lower header rule).
- **Aligned Top Dividers**: Keep BOTH the left server dropdown header and the right channel header at an identical \`52px\` height so the \`#2C2946\` bottom rule forms one continuous straight line across the entire app below the \`#29203B\` top bar divider.
- **Tight Structural Radii**: Standard UI cards, file blocks, inputs, buttons, and active channel rows use \`6px\`–\`8px\` radii; dialog containers use \`10px\`–\`12px\`; avatars and window dots are strict circles (\`rounded-full\`).

---

## 2. Canonical Color Tokens

| Role | Hex | Usage |
| :--- | :--- | :--- |
| Deep Purple Chrome / Rail / Composer | \`#3E365B\` | Top \`28px\` window bar, \`228px\` sidebar, server header, bottom composer box, modal body |
| Light Purple Stream / Active Row | \`#51476A\` | Main chat stream canvas, channel header, active sidebar channel (\`作業\`), secondary buttons |
| File Card / Elevated Block | \`#6B6483\` | Nightcord file attachment cards, audio player bubbles, active switcher segment |
| File Card Border | \`#7D7694\` | \`1px\` subtle border on \`#6B6483\` attachment cards |
| Upper Horizontal Divider | \`#29203B\` | \`1px\` bottom border under the \`28px\` window bar, recessed input well background |
| Lower Header & Rail Divider | \`#2C2946\` | \`1px\` bottom border on both \`52px\` headers and \`1px\` right border on sidebar |
| Darker Modal Chrome / Header / Footer | \`#322B4A\` | Modal title header strip, modal action footer, server dropdown panel |
| Hover Deep Surface | \`#463D65\` | Interactive button hover over \`#3E365B\` |
| Dot 1 Accent (Cyan) | \`#45DDFD\` | Top-right left dot, active focus ring, primary confirm CTA fill (use \`#29203B\` dark ink text!) |
| Dot 2 Accent (Yellow) | \`#FFDD57\` | Top-right middle dot, immersive mode / pause / companion indicator |
| Dot 3 Accent (Pink) | \`#FE55A8\` | Top-right right dot, playback / alert / recording indicator |
| Online Status (Mint) | \`#55D8C1\` | Online member avatar badge (\`2px\` cutout border matching \`#3E365B\`) |
| Primary Heading Text | \`#EFEBF5\` | Usernames, modal headings, channel titles, composer input |
| Message Body Text | \`#E2DCEB\` | Chat message paragraphs |
| Member / Secondary Text | \`#DCD7E5\` | Sidebar member names, secondary labels |
| File Card Subtitle / Type | \`#D8D2E3\` | File attachment metadata (\`5MB JPG\`) and right badge |
| Category Label Text | \`#B8B0C8\` | Sidebar section headings (\`> ボイスチャット\`, \`> オフライン\`), day divider text |
| Muted Timestamp / Placeholder | \`#A8A0B8\` | Message timestamps and composer placeholder (\`メッセージを送信\`) |

### Character Signature Colors (Optional Domain Reference)
- **K (宵崎 奏)**: \`#8E4390\` (classic circle) / \`#C65886\` (warm variant)
- **雪 (朝比奈 まふゆ)**: \`#8381C4\`
- **えななん (東雲 絵名)**: \`#9D97AC\` (illustration palette: sky \`#B8DFF2\`, ribbon \`#F4C6DA\`)
- **Amia (暁山 瑞希)**: \`#F5B8D2\` + \`#9CD5EB\` trim + \`#6D5B7B\` linework

---

## 3. Typography & Density Scale

Use a clean geometric/CJK stack so Japanese, Chinese, and Latin characters share uniform x-height:

\`\`\`css
font-family: 'Inter', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Meiryo", sans-serif;
\`\`\`

- **Monospace Numbers / Logs / Tokens**: \`ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace\` with \`font-variant-numeric: tabular-nums\`.
- **Chat Header Title**: \`15px\`, weight \`700\`, \`#EFEBF5\`
- **Server Header Title**: \`13.5px\`, weight \`500\`–\`600\`, \`#EAE6F1\`
- **Message Author & Text & File Title**: \`13.5px\`, line-height \`1.44\` (Author \`700 #EFEBF5\`; Body \`400 #E2DCEB\`; Bold toggle \`700 #FFFFFF\`)
- **Sidebar Member Name**: \`13px\`, weight \`500\`, \`#DCD7E5\`
- **Composer Text**: \`13px\` desktop (\`16px\` mobile to prevent iOS Safari zoom), \`#EFEBF5\`, placeholder \`#A8A0B8\`
- **Sidebar Section Heading & Date Divider Label**: \`11px\`, weight \`500\`, \`#B8B0C8\`
- **Timestamps & File Metadata**: \`10.5px\`, \`#A8A0B8\` (\`#D8D2E3\` inside \`#6B6483\` file cards)

---

## 4. Layout Geometry & Responsive Shell

### Desktop Shell (\`>= 768px\`)
1. **Window Chrome Bar**: Full width, fixed height \`28px\`, background \`#3E365B\`, \`border-bottom: 1px solid #29203B\`, right-aligned \`px-[14px]\`, holding three \`11px x 11px\` dots (\`gap-[8px]\`):
   - Left dot: \`#45DDFD\`
   - Middle dot: \`#FFDD57\`
   - Right dot: \`#FE55A8\`
2. **Workspace Body (\`flex-1 min-h-0 flex\`)**:
   - **Sidebar (\`<aside>\`)**: Fixed width \`228px\`, \`bg-[#3E365B]\`, \`border-r border-[#2C2946]\`.
     - Server dropdown bar: \`h-[52px]\`, \`border-b border-[#2C2946]\`, \`px-4\`.
     - Active channel box: \`mx-2.5 h-[34px] rounded-[6px] bg-[#51476A] px-2.5\`.
     - Member row: \`mx-1.5 h-[36px] pl-4 pr-3\`.
   - **Main Stream (\`<main>\`)**: \`flex-1 min-w-0 flex flex-col bg-[#51476A]\`.
     - Channel header: \`h-[52px] border-b border-[#2C2946] px-5\`.
     - Scrollable stream: \`flex-1 overflow-y-auto px-6 py-4 gap-[15px]\`.
     - Bottom composer region: \`px-5 pb-4 pt-1\`, box \`h-[42px] rounded-[6px] border border-[#2C2946] bg-[#3E365B] px-[15px]\`.

### Mobile Drawer & iOS Keyboard Stability (\`< 768px\`)
- Keep the \`28px\` top chrome bar pinned across the top inside a \`position: fixed\` viewport shell bound to \`--nc-app-height: 100dvh\` and \`--nc-app-offset-top: 0px\`.
- Always enforce \`font-size: 16px !important\` on mobile \`input\`, \`textarea\`, and \`select\` controls so iOS Safari never auto-zooms when focusing an input or opening a native picker.
- Listen to \`window.visualViewport\` (\`resize\` / \`scroll\`) plus \`document\` \`focusout\`: restore \`window.scrollTo(0, 0)\` and reset \`--nc-app-height: 100dvh\` / \`--nc-app-offset-top: 0px\` whenever focus leaves inputs or keyboard closes so the page never stays stuck in a collapsed keyboard layout.
- Sidebar turns into an off-canvas fixed drawer positioned \`top: 28px; bottom: 0; left: 0; width: 228px; z-index: 30;\` with \`transform: translateX(-100%)\` closed and \`translateX(0)\` open (\`transition: transform 0.2s ease\`).

---

## 5. Custom SVG Assets

### Channel Crescent Icon (\`WorkChannelIcon\`)
\`\`\`tsx
<svg width="20" height="20" viewBox="0 0 100 100" aria-hidden="true">
  <path
    fillRule="evenodd"
    d="M 50 7 A 43 43 0 1 0 50 93 A 43 43 0 1 0 50 7 Z M 58.8 17.5 A 32.5 32.5 0 1 1 58.8 82.5 A 32.5 32.5 0 1 1 58.8 17.5 Z"
    fill="#FFFFFF"
  />
  <circle cx="48.3" cy="50" r="5.6" fill="#FFFFFF" />
  <circle cx="69.3" cy="50" r="5.6" fill="#FFFFFF" />
</svg>
\`\`\`

### Crescent Emblem Avatar (Default Character Style)
\`\`\`tsx
<svg viewBox="0 0 100 100" aria-hidden="true">
  <circle cx="50" cy="50" r="50" fill="#8E4390" />
  <path
    fillRule="evenodd"
    d="M 50 15.5 A 34.5 34.5 0 1 0 50 84.5 A 34.5 34.5 0 1 0 50 15.5 Z M 57.2 24.2 A 25.8 25.8 0 1 1 57.2 75.8 A 25.8 25.8 0 1 1 57.2 24.2 Z"
    fill="#FFFFFF"
  />
  <circle cx="48.4" cy="50" r="4.4" fill="#FFFFFF" />
  <circle cx="66" cy="50" r="4.4" fill="#FFFFFF" />
</svg>
\`\`\`

---

## 6. Component Recipes (Tailwind CSS v4)

### Sidebar Member Row with Status Cutout Dot
\`\`\`tsx
<div className="mx-1.5 flex h-[36px] items-center justify-between pl-4 pr-3">
  <div className="flex items-center gap-2.5 min-w-0">
    <span className="relative h-[25px] w-[25px] shrink-0 rounded-full bg-[#8381C4]">
      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#3E365B] bg-[#55D8C1]" />
    </span>
    <span className="truncate text-[13px] font-medium text-[#DCD7E5]">雪</span>
  </div>
</div>
\`\`\`
- When **offline**, omit or switch status dot to \`bg-[#A8A0B8]\` and apply \`opacity-60\` with \`text-[#A8A0B8]\`.

### Day Divider & Message Row
\`\`\`tsx
{/* Day Divider */}
<div className="my-2 flex items-center gap-3.5">
  <div className="h-px flex-1 bg-[#6B6483]" />
  <span className="text-[11px] font-medium text-[#B8B0C8]">今日</span>
  <div className="h-px flex-1 bg-[#6B6483]" />
</div>

{/* Message Row */}
<div className="flex items-start gap-[13px]">
  <span className="h-9 w-9 shrink-0 rounded-full bg-[#9D97AC]" />
  <div className="min-w-0 flex-1">
    <div className="mb-0.5 flex items-baseline gap-2">
      <span className="text-[13.5px] font-bold text-[#EFEBF5]">えななん</span>
      <span className="text-[10.5px] tabular-nums text-[#A8A0B8]">今日 1:36</span>
    </div>
    <p className="text-[13.5px] leading-[1.44] text-[#E2DCEB]">ラフ上がったから確認お願い</p>
  </div>
</div>
\`\`\`

### Nightcord File Attachment Card
\`\`\`tsx
<div className="mt-1.5 flex h-[54px] max-w-[310px] items-center justify-between rounded-[6px] border border-[#7D7694] bg-[#6B6483] px-3.5">
  <div className="flex min-w-0 flex-col">
    <span className="truncate text-[13.5px] font-bold text-white">ラフA.jpg</span>
    <span className="text-[10.5px] text-[#D8D2E3]">5MB JPG</span>
  </div>
  <span className="shrink-0 pl-3 text-[11px] font-bold text-[#D8D2E3]">JPG</span>
</div>
\`\`\`

### Nightcord Modal Shell (Color Dots Header + Cancel/Save Footer, No \`×\` Close Button)
\`\`\`tsx
<div className="w-full max-w-[460px] overflow-hidden rounded-[12px] border border-[#6B6483] bg-[#3E365B] shadow-[0_18px_48px_rgba(0,0,0,0.48)]">
  <div className="flex items-center justify-between border-b border-[#29203B] bg-[#322B4A] px-4 py-3">
    <h2 className="text-[14px] font-bold text-[#EFEBF5]">Settings</h2>
    <div className="flex items-center gap-1.5" aria-hidden="true">
      <span className="h-2.5 w-2.5 rounded-full bg-[#45DDFD]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#FFDD57]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#FE55A8]" />
    </div>
  </div>

  <div className="flex flex-col gap-4 p-4 text-[13px] text-[#DCD7E5]">
    {/* Form controls: input bg-[#29203B] border-[#6B6483] focus:border-[#45DDFD] */}
  </div>

  <div className="flex items-center justify-end gap-2 border-t border-[#29203B] bg-[#322B4A] px-4 py-3">
    <button
      type="button"
      className="cursor-pointer rounded-[6px] border border-[#6B6483] bg-[#51476A] px-3.5 py-1.5 text-[12px] font-medium text-[#DCD7E5] hover:bg-[#5E547A]"
    >
      Cancel
    </button>
    <button
      type="button"
      className="cursor-pointer rounded-[6px] bg-[#45DDFD] px-4 py-1.5 text-[12px] font-bold text-[#29203B] hover:brightness-110"
    >
      Save
    </button>
  </div>
</div>
\`\`\`

---

## 7. Motion & Custom Scrollbars

\`\`\`css
.nc-scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}
.nc-scroll::-webkit-scrollbar { width: 6px; }
.nc-scroll::-webkit-scrollbar-track { background: transparent; }
.nc-scroll::-webkit-scrollbar-thumb { background: #2c2946; border-radius: 999px; }
.nc-scroll::-webkit-scrollbar-thumb:hover { background: #6b6483; }

@keyframes ncMsgEnter {
  0% { opacity: 0; transform: translateY(10px) scale(0.985); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes ncModalEnter {
  0% { opacity: 0.92; transform: translateY(6px) scale(0.985); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
\`\`\`

---

## 8. Strict Anti-Patterns (Never Do These)

1. **No Discord Charcoal Grays**: Never substitute \`#313338\`, \`#2B2D31\`, \`#1E1F22\`, or pure \`#000000\` black—always preserve the canonical dusty-violet palette (\`#3E365B\` chrome/rail/composer, \`#51476A\` chat stream, \`#6B6483\` file cards, \`#29203B\` / \`#2C2946\` top dividers).
2. **No macOS Traffic-Light Window Dots**: Never change the top-right 3 dots into \`#FF5F56\` / \`#FFBD2E\` / \`#27C93F\`. They must stay \`#45DDFD\` (cyan), \`#FFDD57\` (yellow), and \`#FE55A8\` (pink).
3. **No \`×\` Close Buttons in Modals**: Keep modal headers clean with small accent dots and provide a clear \`Cancel\` action at the bottom or backdrop dismiss.
4. **No Neon Glows or Heavy Glassmorphism**: Avoid \`backdrop-blur-xl\` + bright glowing box-shadows. Crisp \`1px\` borders do the visual separation.
5. **No Rounded-Full Pill Tag Spam**: Status and metadata markers stay inline monospace or small \`4px–6px\` subtly bordered tags—never loud colorful capsule badges around every item.
6. **No White-Text-on-Cyan Buttons**: \`#45DDFD\` CTA fills must always use dark text (\`#29203B\`) for strong WCAG contrast.
`;
