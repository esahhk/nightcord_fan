import type { UiLanguage } from '../types/nightcord';

export interface ChangelogLocaleBlock {
  title: string;
  items: string[];
}

export interface ChangelogEntry {
  version: string;
  date: string;
  accent: string;
  locales: Record<UiLanguage, ChangelogLocaleBlock>;
}

export function parseAnalyticsCountResponse(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const raw = (payload as { count?: unknown }).count;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
  }
  return null;
}

export interface AnalyticsHitGuardInput {
  isAdmin?: boolean;
  onLine?: boolean;
  protocol?: string;
}

export function shouldDispatchAnalyticsHit(input: AnalyticsHitGuardInput): boolean {
  if (!input || input.isAdmin) {
    return false;
  }
  if (input.onLine === false) {
    return false;
  }
  const protocol = String(input.protocol || '').toLowerCase();
  return protocol === 'http:' || protocol === 'https:';
}

export interface DispatchAnalyticsHitDeps {
  isAdmin?: boolean;
  onLine?: boolean;
  protocol?: string;
  sendBeacon?: ((url: string, data?: BodyInit | null) => boolean) | null;
  fetchFn?: ((url: string, init?: RequestInit) => Promise<unknown>) | null;
}

export function dispatchAnalyticsHit(deps?: DispatchAnalyticsHitDeps): 'skipped' | 'beacon' | 'fetch' {
  const isBrowser = typeof window !== 'undefined';
  const protocol = deps?.protocol ?? (isBrowser ? window.location?.protocol : '');
  const onLine =
    deps?.onLine ??
    (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true);
  const isAdmin = Boolean(deps?.isAdmin);

  if (!shouldDispatchAnalyticsHit({ isAdmin, onLine, protocol })) {
    return 'skipped';
  }

  const beaconFn =
    deps && 'sendBeacon' in deps
      ? deps.sendBeacon
      : typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function'
        ? (url: string, data?: BodyInit | null) => navigator.sendBeacon(url, data)
        : null;

  if (beaconFn) {
    try {
      if (beaconFn('/api/hit', '')) {
        return 'beacon';
      }
    } catch {
      // 回退到 keepalive fetch
    }
  }

  const fetchImpl =
    deps && 'fetchFn' in deps
      ? deps.fetchFn
      : typeof fetch === 'function'
        ? (url: string, init?: RequestInit) => fetch(url, init)
        : null;

  if (fetchImpl) {
    try {
      Promise.resolve(
        fetchImpl('/api/hit', {
          method: 'GET',
          cache: 'no-store',
          keepalive: true,
        })
      ).catch(() => {});
      return 'fetch';
    } catch {
      return 'skipped';
    }
  }

  return 'skipped';
}

export const NIGHTCORD_CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v2.8',
    date: '2026-12-17',
    accent: '#45DDFD',
    locales: {
      zh: {
        title: '下载中心、AI 成员与会话设定、多媒体生成接口及 iOS 适配修复',
        items: [
          '上线软件下载中心（#/downloads）与 GitHub Actions 元数据自动同步：从 esahhk/nightcord-software 同步 version.json / update.json 与历史版本目录（不再往 Pages 打包大体积安装包），Android APK 优先展示并默认走 download.esahhk.xyz，支持一键切换 GitHub Releases 备用线路',
          '修复 /api/hit POST 跨域与 Android WebView / Chrome 74 ES2015 兼容问题，补充接口可用性测试，并在引导与侧栏菜单新增「隐私协议」与「下载软件」入口',
          'AI「全局设置」改为按当前会话生效的「设置」并支持「应用到全局」；侧边栏与设置页均可直接添加、编辑或删除成员（可选仅当前会话或同步全部会话）',
          '新增 AI 主动发文件频率 5 档调节（关闭～高频），恢复简短模式下的上下文发文件表现；简短/详细模式连聊多轮后可自然穿插一两条长句或短回应',
          '新增生图（OpenAI / Gemini Imagen / 硅基流动）、生曲音频（Suno / Gemini Lyria / OpenAI TTS）、视频（Sora / Gemini Veo / 硅基流动）与自定义接口预设；.txt/.md 文件支持直接调用聊天 API 或独立 API 生成并点击预览，强化地址协议、MIME 白名单、25 MiB 上限与密钥脱敏',
          '修复 iOS 网页版长按消息导致整条消息或全屏变蓝选中的问题，消息菜单新增「复制」；修复移动端编辑消息或呼出软件盘时视口消失、页面顶飞或弹窗错乱问题',
        ],
      },
      ja: {
        title: 'ダウンロードセンター・AI 会話別設定・メディア生成 API・iOS 長押し/キーボード修正',
        items: [
          'ダウンロードセンター（#/downloads）と GitHub Actions 自動同期を追加し、download.esahhk.xyz メイン回線と GitHub Releases 予備ミラーの切替に対応（Pages 配布物から大型インストーラーを除外）',
          '/api/hit の POST・CORS および Chrome 74 ES2015 互換性を修正し、プライバシーポリシー画面とアプリダウンロード導線を追加',
          'AI の「全体設定」を会話別「設定」＋「全 AI 会話に適用」へ整理し、AI モードでもメンバーの追加・編集・削除を会話単位または全体同期で行えるよう改善',
          'AI ファイル添付頻度を 5 段階で調整可能にし、「短め」「くわしく」でも会話が続くと長短のリズム変化が混ざるよう改善',
          '画像（OpenAI / Gemini Imagen / SiliconFlow）・音楽音声（Suno / Gemini Lyria / OpenAI TTS）・動画（Sora / Gemini Veo / SiliconFlow）生成 API プリセットと .txt チャット API / 専用 API 選択を追加（URL・MIME 制限・25MiB 上限・秘匿マスク対応）',
          'iOS Safari での長押し全選択（青ハイライト）とメッセージメニュー「コピー」、モバイル編集・キーボード表示時の画面消失/ズレを修正',
        ],
      },
      en: {
        title: 'Downloads Center, Scoped AI Settings, Media Gen APIs & iOS Viewport/Selection Fixes',
        items: [
          'Added Software Downloads page (#/downloads) and automated GitHub Actions release metadata sync using download.esahhk.xyz as primary mirror with one-click GitHub Releases fallback (keeping large binaries out of Pages dist)',
          'Fixed /api/hit POST handling, CORS, and Chrome 74 ES2015 compatibility, plus added a plain-spoken Privacy Policy modal and App Download entry',
          'Scoped AI settings per chat with an explicit "Apply to All AI Chats" button, and enabled adding, editing, and removing members per chat or across all chats inside AI mode',
          'Added a 5-tier AI File Attachment Frequency selector (Off to Frequent) so short-reply mode shares contextual files naturally, plus occasional longer/punchier cadence exceptions across turns',
          'Added Image (OpenAI, Gemini Imagen, SiliconFlow), Music/Audio (Suno, Gemini Lyria, OpenAI TTS), and Video (Sora, Gemini Veo, SiliconFlow) API presets alongside a .txt Chat API vs dedicated API toggle, guarded by strict URL/MIME checks and 25 MiB caps',
          'Fixed iOS Safari accidental whole-screen/message blue text selection on long-press (adding a Copy action to the message menu) and fixed mobile inline editing / keyboard viewport displacement',
        ],
      },
    },
  },
  {
    version: 'v2.7',
    date: '2026-12-05',
    accent: '#45DDFD',
    locales: {
      zh: {
        title: '月牙图标细节精修、官方接口预设与简洁节奏提示词优化',
        items: [
          '重绘全站 Nightcord 月牙图标（Canvas、SVG 降级、网页图标、模板代码、SKILL.md 与管理页），收细右侧连接弧线并把月牙两端修出尖细过渡',
          '在全局接口、成员独立设置中新增常见官方提供商预设（OpenAI、DeepSeek、Google Gemini、Anthropic Claude、OpenRouter、xAI、Moonshot、智谱清言、通义千问、硅基流动、Groq），选定即可自动填好协议、地址与对应模型列表',
          '强化 AI 简洁模式提示词与运行时护栏（哪怕时间跨度拉长也不写长篇寒暄汇总），并在低频/偏低频/均衡时间推算中加入防扎堆间隔校正',
          '优化小屏移动端长词换行、编辑栏展开区滚动上限及路由切换残留弹窗清理',
        ],
      },
      ja: {
        title: '三日月アイコン微調整・公式APIプリセット・簡潔会話と間隔最適化',
        items: [
          'アプリ全体（Canvas・SVG・favicon・テンプレート・SKILL.md・管理ページ）の Nightcord 三日月アイコンを再調整し、右側の連結線を極細にして両端の先端をよりシャープに修正',
          '全体・メンバー別 API 設定に主要公式プロバイダプリセット（OpenAI / DeepSeek / Google Gemini / Anthropic Claude / OpenRouter / xAI / Moonshot / 智譜 / 通義千問 / SiliconFlow / Groq）を追加',
          '「短め」モードの指示と出力ガードレールを強化し、時間経過後でも自然な一言返信を維持するよう改善。低頻度／やや低頻度／バランス時の時刻密集を抑える間隔ルールを強化',
          'モバイル幅での長いURL折り返し、編集パネル展開時のスクロール制御、画面遷移時のポップアップ整理を修正',
        ],
      },
      en: {
        title: 'Crescent Icon Refinement, Official Provider Presets & Pacing Polish',
        items: [
          'Refined the Nightcord crescent moon icon across Canvas, SVG, favicon, templates, SKILL.md, and /admin so the horns taper sharply into a delicate hairline right arc',
          'Added beginner-friendly official provider presets (OpenAI, DeepSeek, Google Gemini, Anthropic Claude, OpenRouter, xAI, Moonshot, Zhipu GLM, Qwen, SiliconFlow, Groq) with instant protocol, base URL, and curated model selection',
          'Tightened short-reply prompt rules and runtime sentence guarding even after long time jumps, plus anti-clustering time-gap rules for balanced/low-frequency AI timestamps',
          'Fixed long-word wrapping on narrow viewports, compact mobile scroll height for expanded role composer panels, and modal cleanup on hash navigation',
        ],
      },
    },
  },
  {
    version: 'v2.6',
    date: '2026-12-04',
    accent: '#45DDFD',
    locales: {
      zh: {
        title: '还原 Nightcord 原版配色 UI 与修复 iOS 键盘收起视口错位',
        items: [
          '全面还原原版 Nightcord 配色体系：深紫 #3E365B、淡紫 #51476A、文件卡片 #6B6483、三色圆点 #45DDFD / #FFDD57 / #FE55A8 及顶部双分界线 #29203B / #2C2946',
          '对齐左右顶部栏高度（52px）与左侧边栏宽度（228px），消除所有残留的 × 关闭图标并同步更新开源 UI 模板、SKILL.md、说明文档与管理页配色',
          '修复 iOS 编辑模式下输入或切换字符集选择框后收起系统键盘导致页面未复原、操作区被裁切卡住的视口问题（移动端输入自动 16px 防放大 + visualViewport / focusout 复位）',
          '将原配色单独归档在仓库根目录私有文件 oldcolor.skill（仅本地保留，不打包、不公开展示）',
        ],
      },
      ja: {
        title: 'Nightcord 配色・UIの完全復元と iOS キーボード収納時の画面崩れ修正',
        items: [
          '原版 Nightcord カラー（深紫 #3E365B、淡紫 #51476A、ファイルカード #6B6483、3色ドット #45DDFD / #FFDD57 / #FE55A8、上部境界線 #29203B / #2C2946）へ全画面を再統一',
          '左右ヘッダー高さ（52px）とサイドバー幅（228px）を揃えて「×」ボタンを統一整理し、UI テンプレート・SKILL.md・管理ページ・README を同期更新',
          'iOS の編集モードで入力後にキーボードを閉じても画面が戻らない問題を修正（モバイル入力 16px 自動ズーム防止＋ visualViewport / focusout リセット）',
          '旧配色をリポジトリ直下の非公開ファイル oldcolor.skill にアーカイブ（配信対象外）',
        ],
      },
      en: {
        title: 'Canonical Nightcord Palette Restoration & iOS Keyboard Viewport Fix',
        items: [
          'Restored canonical Nightcord colors across the entire app, modals, templates, SKILL.md, and admin page (#3E365B, #51476A, #6B6483, dots #45DDFD / #FFDD57 / #FE55A8, dividers #29203B / #2C2946)',
          'Aligned left/right top headers at 52px with a 228px sidebar and removed remaining × close icons in favor of 3-dot headers + Cancel buttons',
          'Fixed iOS Safari Edit mode viewport getting stuck zoomed/shifted after dismissing the keyboard (16px mobile input font rule + visualViewport/focusout reset)',
          'Archived the previous color palette privately in root oldcolor.skill (excluded from static/public distribution)',
        ],
      },
    },
  },
  {
    version: 'v2.5',
    date: '2026-12-03',
    accent: '#45DDFD',
    locales: {
      zh: {
        title: '风格 Skill 上线、文档详化与部署修复',
        items: [
          '新增详细的 Nightcord 界面风格指南 Skill（SKILL.md），收录配色规范、尺寸比例、SVG 图标画法、组件写法与避坑项',
          '在「开源 UI 模板」页面（#template）中加入 Skill 快捷入口，支持预览、一键复制与下载 SKILL.md',
          '补全并梳理历史更新日志，重写更详尽、去除套话的三语 README 说明文档',
          '修复 Cloudflare Pages 构建与访问量查询问题（升级 esbuild 至 ^0.28.0、清理 Worker 专属字段、空数据集 HTTP 400 自动回退为 0 并展示接口诊断码）',
        ],
      },
      ja: {
        title: 'スタイル Skill 追加・README刷新・デプロイ修正',
        items: [
          '配色トークン・寸法・SVGアイコン・各種コンポーネント仕様をまとめた Nightcord UI スタイル Skill（SKILL.md）を作成',
          'オープンソース UI テンプレート画面（#template）に SKILL.md への導線とコピー／ダウンロード機能を追加',
          '過去の更新履歴の抜け漏れを補完し、実機能ベースの詳細な3言語 README へ書き直し',
          'Cloudflare Pages ビルド・集計エラーを修正（esbuild ^0.28.0 更新、Worker専用設定削除、空データ時の0件フォールバックと診断コード表示）',
        ],
      },
      en: {
        title: 'Style Skill, Complete Docs & Deploy Fixes',
        items: [
          'Authored detailed Nightcord UI Style Skill (SKILL.md) with palette tokens, layout sizing, SVG icon paths, component patterns, and anti-patterns',
          'Added a direct Style Skill entry inside the Open-Source UI Template page (#template) with copy and SKILL.md download',
          'Completed full historical changelog entries and rewrote detailed tri-lingual README in plain developer language',
          'Resolved Cloudflare Pages deploy and counter issues (aligned esbuild ^0.28.0, stripped Worker-only fields, handled empty dataset HTTP 400 as 0)',
        ],
      },
    },
  },
  {
    version: 'v2.4',
    date: '2026-12-03',
    accent: '#55D8C1',
    locales: {
      zh: {
        title: 'AI 界面重整、文案清理与访问统计上线',
        items: [
          '按 Nightcord 原版配色重做 AI 相关弹窗与下拉栏布局，统一改用彩色圆点与取消按钮，去掉右上角突兀的关闭叉号与重复入口',
          '精简全站冗余说明、防御性提示与不自然的文案，完善主界面 6 步与 AI 5 步新手引导',
          '接入 Cloudflare Pages Functions + Analytics Engine 隐形访问打点（/api/hit），主页面保持零多余显示',
          '新增完全独立的静态管理页 /admin（public/admin/index.html + _redirects 重写），自动请求 /api/count 显示访问总数与更新日志',
        ],
      },
      ja: {
        title: 'AI UI刷新・文言整理・ステルス集計実装',
        items: [
          'AI 関連モーダルを Nightcord 配色で統一し、閉じる「×」ボタンを廃止してカラードット＋キャンセル構成へ整理',
          '全画面の冗長な注意書き・不自然な表現を削減し、通常・AI 両方のオンボーディングガイドを改善',
          'Cloudflare Pages Functions + Analytics Engine によるステルス訪問記録（/api/hit）を実装（メイン画面への表示なし）',
          '独立した静的ページ /admin を公開し、/api/count からの総アクセス数表示と更新履歴を掲載',
        ],
      },
      en: {
        title: 'AI UI Cleanup & Stealth Analytics Route',
        items: [
          'Redesigned AI modals in canonical Nightcord colors, dropped duplicate dropdown actions, and standardized on dot accents + Cancel buttons',
          'Removed cluttered defensive helper copy across modals and refined both Main (6-step) and AI (5-step) onboarding guides',
          'Added silent hit logging via Cloudflare Pages Functions + Analytics Engine (/api/hit) with zero UI clutter on the main app',
          'Built standalone static /admin page with /api/count fetching and release changelog',
        ],
      },
    },
  },
  {
    version: 'v2.3',
    date: '2026-11-30',
    accent: '#FFDD57',
    locales: {
      zh: {
        title: '陪伴模式、深度思考、成员人设与用量监测',
        items: [
          '自由活动新增「陪伴模式」（5 秒–30 分钟随机回复间隔；AI 推算时间模式下按等待时长推进消息时间，设备时间模式不受影响），可选随机切换成员上下线与通话状态',
          '优化短/均衡/详细三种回复篇幅与节奏（简短支持一句话或单词、详细与均衡长短交织），详细模式严格受用户设定字数上限约束',
          '新增深度思考模式开关（隐藏思考正文仅统计推理 Token）与独立模型输出语言开关；拉取模型仅展示当前接口实际返回的模型列表',
          '参考官方资料完善 K / 雪 / えななん / Amia 预设人设提示词，将 AI 全局设置、用量监测、会话复制与返回主页收拢至左侧下拉栏',
          '新增「API 用量监测」（区分本次会话与历史累计真实 Token，不额外发请求）与「会话复制到主页面」，修复输入框 Aa 加粗无效果的缺陷',
        ],
      },
      ja: {
        title: '寄り添いモード・深い思考・設定統合・使用量計測',
        items: [
          'フリートークに「寄り添いモード」（5秒〜30分のランダム待機＋AI推測時刻連動＋ランダム状態切替）を追加',
          '短い／ふつう／くわしくの文長リズムを調整し、くわしくモードの上限文字数指定に対応',
          '深い思考モード（思考文を隠しつつ思考トークンを集計）と出力言語切替を追加し、モデル取得で実在モデルのみを表示するよう修正',
          '25時メンバー4名の公式準拠プロンプトを改善し、左メニュー内に AI設定・使用量・メイン複製・通常モード復帰を集約',
          '「API 使用量モニター」と「通常会話へコピー」を実装し、入力欄 Aa 太字が送信時に反映されない不具合を修正',
        ],
      },
      en: {
        title: 'Companion Mode, Thinking Toggle & Token Monitor',
        items: [
          'Added Companion Mode (5s–30m random intervals synced with AI-inferred timestamps + optional random presence switches)',
          'Tuned short/balanced/detailed reply cadence and enforced configurable max character limit for detailed replies',
          'Added Deep Thinking toggle, separate output language switch, and strict live-only model fetching without fake presets',
          'Refined official-lore presets for K, Yuki, Enanan, and Amia; consolidated AI settings, usage, copy-to-main, and exit in the sidebar dropdown',
          'Added real API token usage monitor, Copy Chat to Main action, and fixed Aa bold formatting in chat composer',
        ],
      },
    },
  },
  {
    version: 'v2.2',
    date: '2026-11-18',
    accent: '#FE55A8',
    locales: {
      zh: {
        title: '纯静态直连 AI 对话、自主时间推算与状态同步',
        items: [
          '上线 AI 对话模式（#ai / ?view=ai / /ai），纯前端直连 OpenAI 兼容、DeepSeek、Google Gemini 与 Anthropic Claude 接口，支持全局共享 Key 与角色独立接口/温度配置',
          '接入结构化 set_send_time 与独立时间分析回退机制，支持五档聊天频率倾向，消息时间仅写入时间戳不泄露到正文',
          '实时将左侧成员「语音通话 / 在线 / 静音 / 离线」状态同步进模型上下文，支持语境触发自然 @提及 与文件卡片发送',
          '支持发送触发点名回复、另一成员随机接话、联网搜索开关、长按消息编辑/重新生成/删除、中断生成及 .txt 对话记录导出',
        ],
      },
      ja: {
        title: 'AI チャットモード・自律時刻推算・通話状態連携',
        items: [
          'ブラウザ直結の AI チャットモード（#ai / ?view=ai / /ai）を実装し、OpenAI互換・DeepSeek・Gemini・Claude の個別／共通設定に対応',
          '構造化 set_send_time と時刻補完解析により5段階ペースで自然な送信時刻を記録（本文への混入を防止）',
          '通話中／オンライン／ミュート／オフライン状態を AI へ自動共有し、自然な @メンション やファイルカード送信に対応',
          '追い返信確率、Web検索、メッセージ長押し編集／再生成／削除、生成中断、.txt ログ書き出しを実装',
        ],
      },
      en: {
        title: 'Direct AI Group Chat, Structured Timing & Presence Sync',
        items: [
          'Launched pure-static AI Chat Mode (#ai) supporting OpenAI-compatible, DeepSeek, Gemini, and Anthropic endpoints with shared or per-member keys',
          'Added structured set_send_time timestamp inference with 5 chat frequency presets and dedicated metadata fallback',
          'Synced sidebar voice/online/muted/offline member states into AI context with natural @mentions and contextual file attachments',
          'Added follow-up banter chance, web search toggle, long-press edit/regenerate/delete, stop generation, and .txt export',
        ],
      },
    },
  },
  {
    version: 'v2.1',
    date: '2026-11-05',
    accent: '#8381C4',
    locales: {
      zh: {
        title: '定时上下线事件、等比例回放与开源 UI 模板页',
        items: [
          '左侧成员长按支持切换「在线 / 语音聊天 / 离线」并可勾选「为状态切换添加时间」，在自动播放时与聊天消息同步触发上下线与进出语音',
          '自动播放新增「完全按发送时间流速」与「10×–300× 等比例加速」，以及「不锚定今日（跨 24 点自动切换昨日/今日）」与任意起始消息点选',
          '新增 #template 开源 UI 模板子页面，提供桌面/移动视图实时预览、色值点击复制与 React TSX / 单文件 HTML 导出',
          '扩展本地 JSON 备份格式以一并保存 AI 会话、人设配置、界面语言与 IndexedDB 媒体文件；新增 B 站与 YouTube 视频教程入口与自定义角色移除',
        ],
      },
      ja: {
        title: '予約状態切替・等比例再生・オープンソース UI テンプレート',
        items: [
          'メンバー長押しに時刻予約付きステータス切替（オンライン／通話／オフライン）を追加し、自動再生時の同期演出に対応',
          '自動再生に完全実時間・10×〜300×等比例・24時跨ぎの動的日付更新・開始メッセージ指定を追加',
          '#template サブページを新設し、ライブプレビュー・カラーコピー・TSX / 単一 HTML エクスポートに対応',
          'JSON バックアップへ AI 会話・設定・ローカルメディアを統合し、動画ガイド案内とキャラ削除機能を追加',
        ],
      },
      en: {
        title: 'Scheduled Status Events, Proportional Flow & UI Template',
        items: [
          'Added timed sidebar member status transitions replayed alongside messages during auto-playback',
          'Added Exact Real-Time & 10x–300x Proportional flow, dynamic midnight rollover, and start-message selection to auto-playback',
          'Added #template subpage with Desktop/Mobile live preview, click-to-copy color tokens, and React TSX / standalone HTML export',
          'Unified AI chats, settings, language, and IndexedDB media into JSON backups; added Bilibili/YouTube guide links and character removal',
        ],
      },
    },
  },
  {
    version: 'v2.0',
    date: '2026-10-20',
    accent: '#9A90A8',
    locales: {
      zh: {
        title: 'Nightcord 创作界面与自动播放核心架构',
        items: [
          '还原「25時、ナイトコードで。」主界面与三色圆点窗口栏：蓝点角色切换创作、黄点默认沉浸浏览（保持原版日文画面与成员名）、红点逐条自动播放',
          '支持自定义角色创建与本地头像上传、2000–3000 年任意发送日期时间编辑（自动校验时间先后顺序）与 Aa 加粗 / ♪ / @ 快捷输入',
          '支持发送本地图片（原版文件名卡片或原图预览）、MP4 视频、MP3 音频文件与实时麦克风录音，以及可展开预览的文本附件卡片',
          '支持多对话新建（空白或复制模板）、切换删除、中文/日本語/EN 操作界面切换、两步确认缓存清空与长按快捷手势',
        ],
      },
      ja: {
        title: 'Nightcord 制作スタジオ・没入閲覧・自動再生基盤',
        items: [
          '「25時、ナイトコードで。」本体UIと右上3色ドット切替（青：編集／黄：既定の日本語没入表示／赤：自動再生）を構築',
          'キャラ追加・カスタムアイコン・2000〜3000年の日時指定・Aa 太字・♪／@入力補助を実装',
          '画像（カード／原図）・MP4動画・MP3／マイク録音・テキストファイルの送受信と展開プレビューに対応',
          '複数会話の作成・複製・削除、3言語操作UI切替、2段階確認リセット、長押しジェスチャーを実装',
        ],
      },
      en: {
        title: 'Core Nightcord Studio & Auto-Playback Engine',
        items: [
          'Built Nightcord UI shell with top-right 3-dot switching: Studio edit (Cyan), Japanese-locked Immersive launch default (Yellow), and Auto-Playback (Red)',
          'Implemented custom characters/avatars, 2000–3000 chronological timestamp picker, Aa/♪/@ helpers, and long-press delete & @mention gestures',
          'Supported local images (filename card or raw preview), MP4 video, MP3 & live voice recording, and expandable text attachment cards',
          'Added multi-conversation management, tri-lingual control UI, two-step cache clear, and local JSON + IndexedDB storage',
        ],
      },
    },
  },
];
