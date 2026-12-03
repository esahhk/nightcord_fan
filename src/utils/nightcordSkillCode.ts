export const NIGHTCORD_STYLE_SKILL_MD = `---
name: nightcord-ui-style
description: >-
  Complete visual design system, layout geometry, color palette, typography,
  custom SVG assets, component recipes, and anti-patterns for building interfaces
  in the Nightcord (25時、ナイトコードで。) late-night desktop voice & chat style.
  Use whenever creating or restyling web apps, chat workspaces, dashboards,
  modals, admin consoles, or landing pages in authentic Nightcord aesthetic.
---

# Nightcord UI Style System (25時、ナイトコードで。)

Build calm, low-glare, late-night desktop application interfaces modeled after the Nightcord (\`nightcord\`) communication client. Every surface lives inside a tight purple-slate hierarchy with 1px structural borders, muted metadata labels, crisp white crescent channel glyphs, and restrained cyan / gold / rose indicators.

---

## 1. Visual Character & Design Rules

- **Atmosphere**: 01:00 AM creative work session — muted aubergine-plum surfaces, high text legibility without stark contrast glare, zero neon glow effects, zero frosted-glass blur.
- **Hierarchy by Surface Step, Not Drop Shadows**: Separate window chrome (\`#211A2C\`), navigation rail (\`#2E243D\`), main canvas (\`#3F3352\`), and attachment cards (\`#524468\`) using clean luminance steps plus 1px hairline borders instead of heavy elevation shadows (reserve shadow only for floating popovers/modals).
- **Tight Structural Radii**: Standard UI cards, file blocks, inputs, buttons, and active channel pills use \`6px\`–\`8px\` radii; dialog containers use \`10px\`–\`12px\`; avatars and window dots are strict circles (\`rounded-full\`).
- **Functional Color Restraint**: Color comes only from the 3 window dots, online status dot, character avatars, and focus/primary action accents. Text stays within warm-tinted cool grays and off-white.

---

## 2. Canonical Color Tokens

| Role | Hex | Usage |
| :--- | :--- | :--- |
| Root Backdrop | \`#140F1C\` | Deep viewport frame background behind app shell |
| Code Well / Deep Border | \`#191322\` | Titlebar bottom border (\`1px\`), code preview blocks |
| Window Chrome / Modal Header | \`#211A2C\` | Top \`28px\` window bar, modal headers, dropdown bar |
| Sidebar Surface | \`#2E243D\` | Left navigation / member rail, dark card panels |
| Sidebar Divider | \`#241B30\` | \`1px\` right border on sidebar and server header |
| Stream Header Divider | \`#2F2540\` | \`1px\` bottom border on \`52px\` chat header |
| Active Channel Row | \`#3E3252\` | Highlighted channel row background in sidebar |
| Main Chat Stream Canvas | \`#3F3352\` | Primary content viewport and scrollable stream |
| Composer Input Fill | \`#332844\` | Bottom message input bar background |
| Composer Input Border | \`#453859\` | \`1px\` border on input box and modal shells |
| Segmented Well Background | \`#1F172B\` | Container track for tabs / language switchers |
| Segmented Well Border | \`#3C3052\` | \`1px\` border on switcher tracks |
| Segmented Active Tab | \`#4C3E65\` | Active tab / switcher button fill |
| Elevated Card Fill | \`#524468\` | Nightcord file cards, secondary button surface |
| Elevated Card Border | \`#61527A\` | \`1px\` border on file cards and hover states |
| Hairline Day Divider | \`#504266\` | \`1px\` horizontal rule flanking date labels |
| Primary Accent (Cyan) | \`#64D2E6\` | Dot 1, active focus ring, primary confirm CTA fill (use \`#211A2C\` dark ink text on it!) |
| Secondary Accent (Gold) | \`#F6CE71\` | Dot 2, pause / companion state indicator |
| Alert / Playback (Rose) | \`#EB7F97\` | Dot 3, error state, stop / recording indicator |
| Online Status (Mint) | \`#55D8C1\` | Online member avatar badge (\`2px\` cutout border matching \`#2E243D\`) |
| Offline / Placeholder | \`#857A99\` | Offline status dot and composer placeholder text |
| Primary Heading Text | \`#EFEBF5\` | Usernames, modal headings, main inputs, channel titles |
| Message Body Text | \`#E2DCEB\` | Chat message paragraphs |
| Member / Secondary Text | \`#DCD7E5\` | Sidebar member names, secondary descriptions |
| Category Label Text | \`#9E95B0\` | Sidebar section headings (\`> ボイスチャット\`, \`> オフライン\`) |
| Muted Timestamp / Meta | \`#9A90A8\` | Message timestamps, date divider text, file sublabels |

### Character Signature Colors (Optional Domain Reference)
- **K (宵崎 奏)**: \`#8E4390\` (classic circle) / \`#C65886\` (warm variant)
- **雪 (朝比奈 まふゆ)**: \`#8381C4\`
- **えななん (東雲 絵名)**: \`#9D97AC\` (illustration palette: sky \`#B8DFF2\`, ribbon \`#F4C6DA\`)
- **Amia (暁山 瑞希)**: \`#F5B8D2\` + \`#9CD5EB\` trim + \`#6D5B7B\` linework

---

## 3. Typography & Density Scale

Use a clean geometric/CJK stack so Japanese, Chinese, and Latin characters share uniform x-height without mixed-font jaggedness:

\`\`\`css
font-family: 'Inter', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Meiryo", sans-serif;
\`\`\`

- **Monospace Numbers / Logs / Tokens**: \`ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace\` with \`font-variant-numeric: tabular-nums\`.
- **Chat Header Title**: \`15px\`, weight \`700\`, \`#EFEBF5\`
- **Server Header Title**: \`13.5px\`, weight \`500\`–\`600\`, \`#EAE6F1\`
- **Message Author & Text & File Title**: \`13.5px\`, line-height \`1.44\` (Author \`700 #EFEBF5\`; Body \`400 #E2DCEB\`; Bold toggle \`700 #FFFFFF\`)
- **Sidebar Member Name**: \`13px\`, weight \`500\`, \`#DCD7E5\`
- **Composer Text**: \`13px\`, \`#EFEBF5\`, placeholder \`#857A99\`
- **Sidebar Section Heading & Date Divider Label**: \`11px\`, weight \`500\`, \`#9E95B0\` / \`#9A90A8\`
- **Timestamps & File Metadata**: \`10.5px\`, \`#9A90A8\`

---

## 4. Layout Geometry & Responsive Shell

### Desktop Shell (\`>= 768px\`)
1. **Window Chrome Bar**: Full width, fixed height \`28px\`, background \`#211A2C\`, \`border-bottom: 1px solid #191322\`, right-aligned \`px-[14px]\`, holding three \`11px x 11px\` dots (\`gap-[8px]\`):
   - Left dot: \`#64D2E6\`
   - Middle dot: \`#F6CE71\`
   - Right dot: \`#EB7F97\`
2. **Workspace Body (\`flex-1 min-h-0 flex\`)**:
   - **Sidebar (\`<aside>\`)**: Fixed width \`228px\`, \`bg-[#2E243D]\`, \`border-r border-[#241B30]\`.
     - Server dropdown bar: \`h-[54px]\`, \`border-b border-[#241B30]\`, \`px-4\`.
     - Active channel box: \`mx-2.5 h-[34px] rounded-[6px] bg-[#3E3252] px-2.5\`.
     - Member row: \`mx-1.5 h-[36px] pl-4 pr-3\`.
   - **Main Stream (\`<main>\`)**: \`flex-1 min-w-0 flex flex-col bg-[#3F3352]\`.
     - Channel header: \`h-[52px] border-b border-[#2F2540] px-5\`.
     - Scrollable stream: \`flex-1 overflow-y-auto px-6 py-4 gap-[15px]\`.
     - Bottom composer region: \`px-5 pb-4 pt-1\`, box \`h-[42px] rounded-[6px] border border-[#453859] bg-[#332844] px-[15px]\`.

### Mobile Drawer (\`< 768px\`)
- Keep the \`28px\` top chrome bar pinned across the top.
- Sidebar turns into an off-canvas fixed drawer positioned \`top: 28px; bottom: 0; left: 0; width: 228px; z-index: 30;\` with \`transform: translateX(-100%)\` closed and \`translateX(0)\` open (\`transition: transform 0.2s ease\`).
- Scrim overlay covers \`inset: 28px 0 0 0\` with \`rgba(0, 0, 0, 0.5)\` (\`z-index: 20\`).
- Mobile hamburger button appears inside the \`52px\` chat header on the left of the channel glyph.

---

## 5. Custom SVG Assets

### Channel Crescent Icon (\`WorkChannelIcon\`)
Render the clean mascot crescent icon cleanly at \`16px\`–\`20px\` using \`fillRule="evenodd"\`:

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
      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#2E243D] bg-[#55D8C1]" />
    </span>
    <span className="truncate text-[13px] font-medium text-[#DCD7E5]">雪</span>
  </div>
</div>
\`\`\`
- When **offline**, omit or switch status dot to \`bg-[#857A99]\` and apply \`opacity-60\` with \`text-[#8B819F]\`.

### Day Divider & Message Row
\`\`\`tsx
{/* Day Divider */}
<div className="my-2 flex items-center gap-3.5">
  <div className="h-px flex-1 bg-[#504266]" />
  <span className="text-[11px] font-medium text-[#9A90A8]">今日</span>
  <div className="h-px flex-1 bg-[#504266]" />
</div>

{/* Message Row */}
<div className="flex items-start gap-[13px]">
  <span className="h-9 w-9 shrink-0 rounded-full bg-[#9D97AC]" />
  <div className="min-w-0 flex-1">
    <div className="mb-0.5 flex items-baseline gap-2">
      <span className="text-[13.5px] font-bold text-[#EFEBF5]">えななん</span>
      <span className="text-[10.5px] tabular-nums text-[#9A90A8]">今日 1:36</span>
    </div>
    <p className="text-[13.5px] leading-[1.44] text-[#E2DCEB]">ラフ上がったから確認お願い</p>
  </div>
</div>
\`\`\`

### Nightcord File Attachment Card
\`\`\`tsx
<div className="mt-1.5 flex h-[54px] max-w-[310px] items-center justify-between rounded-[6px] border border-[#61527A] bg-[#524468] px-3.5">
  <div className="flex min-w-0 flex-col">
    <span className="truncate text-[13.5px] font-bold text-white">ラフA.jpg</span>
    <span className="text-[10.5px] text-[#9A90A8]">5MB JPG</span>
  </div>
  <span className="shrink-0 pl-3 text-[11px] font-bold text-[#C2B8D3]">JPG</span>
</div>
\`\`\`

### Nightcord Modal Shell (Color Dots Header + Cancel/Save Footer, No \`×\` Close Button)
Keep all dialogs aligned with the window bar aesthetic: display small color indicator dots in the header instead of an \`×\` close icon, and provide an explicit \`Cancel\` button beside the \`#64D2E6\` confirm CTA at the bottom.

\`\`\`tsx
<div className="w-full max-w-[460px] overflow-hidden rounded-[12px] border border-[#453859] bg-[#2E243D] shadow-[0_18px_48px_rgba(0,0,0,0.55)]">
  <div className="flex items-center justify-between border-b border-[#241B30] bg-[#211A2C] px-4 py-3">
    <h2 className="text-[14px] font-bold text-[#EFEBF5]">Settings</h2>
    <div className="flex items-center gap-1.5" aria-hidden="true">
      <span className="h-2.5 w-2.5 rounded-full bg-[#64D2E6]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#F6CE71]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#EB7F97]" />
    </div>
  </div>

  <div className="flex flex-col gap-4 p-4 text-[13px] text-[#DCD7E5]">
    {/* Form controls: input bg-[#1F172B] border-[#3C3052] focus:border-[#64D2E6] */}
  </div>

  <div className="flex items-center justify-end gap-2 border-t border-[#241B30] bg-[#261D33] px-4 py-3">
    <button
      type="button"
      className="cursor-pointer rounded-[6px] border border-[#4D3F66] bg-[#362B4A] px-3.5 py-1.5 text-[12px] font-medium text-[#DCD7E5] hover:bg-[#433659]"
    >
      Cancel
    </button>
    <button
      type="button"
      className="cursor-pointer rounded-[6px] bg-[#64D2E6] px-4 py-1.5 text-[12px] font-bold text-[#211A2C] hover:brightness-110"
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
.nc-scroll::-webkit-scrollbar-thumb { background: #2A2138; border-radius: 999px; }
.nc-scroll::-webkit-scrollbar-thumb:hover { background: #53466B; }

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

1. **No Discord Charcoal Grays**: Never substitute \`#313338\`, \`#2B2D31\`, \`#1E1F22\`, or pure \`#000000\` black—always preserve the plum-violet tint curve (\`#211A2C\` -> \`#2E243D\` -> \`#3F3352\` -> \`#524468\`).
2. **No macOS Traffic-Light Window Dots**: Never change the top-right 3 dots into \`#FF5F56\` / \`#FFBD2E\` / \`#27C93F\`. They must stay \`#64D2E6\` (cyan), \`#F6CE71\` (gold), and \`#EB7F97\` (rose).
3. **No \`×\` Close Buttons in Modals**: Keep modal headers clean with small accent dots and provide a clear \`Cancel\` action at the bottom or backdrop dismiss.
4. **No Neon Glows or Heavy Glassmorphism**: Avoid \`backdrop-blur-xl\` + bright glowing box-shadows. Crisp \`1px\` borders do the visual separation.
5. **No Rounded-Full Pill Tag Spam**: Status and metadata markers stay inline monospace or small \`4px–6px\` subtly bordered tags—never loud colorful capsule badges around every item.
6. **No White-Text-on-Cyan Buttons**: \`#64D2E6\` CTA fills must always use dark text (\`#211A2C\`) for strong WCAG contrast.
`;
