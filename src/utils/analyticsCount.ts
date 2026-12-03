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

export const NIGHTCORD_CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v2.4',
    date: '2026-12-03',
    accent: '#64D2E6',
    locales: {
      zh: {
        title: '界面精简与访问统计上线',
        items: [
          '接入 Cloudflare Pages Functions 与 Analytics Engine 隐形访问计数',
          '新增独立管理页 /admin，自动查询总访问量并展示更新日志',
          '精简各弹窗冗余说明与防御性提示，完善主界面与 AI 新手引导细节',
        ],
      },
      ja: {
        title: 'UI整理・アクセス集計対応',
        items: [
          'Cloudflare Pages Functions + Analytics Engine によるステルス訪問カウントを追加',
          '独立管理ページ /admin を実装し、総アクセス数取得と更新履歴を掲載',
          '各モーダルの冗長な説明文を整理し、通常・AI ガイドの案内内容を改善',
        ],
      },
      en: {
        title: 'UI Copy Cleanup & Analytics Route',
        items: [
          'Added silent hit tracking via Cloudflare Pages Functions and Analytics Engine',
          'Added standalone /admin dashboard displaying total visits and release changelog',
          'Trimmed redundant helper text across modals and refined onboarding steps',
        ],
      },
    },
  },
  {
    version: 'v2.3',
    date: '2026-11-30',
    accent: '#F6CE71',
    locales: {
      zh: {
        title: 'AI 对话功能深化与用量监测',
        items: [
          '自由活动新增「陪伴模式」（5 秒–30 分钟随机等待，支持推进模拟时间戳）',
          '新增深度思考模式开关、独立模型输出语言开关及详细篇幅上限调节',
          '新增真实 API Token 用量监测（区分当前会话与历史累计）与会话复制到主页面',
        ],
      },
      ja: {
        title: 'AI会話拡張・トークン使用量モニター',
        items: [
          'フリートークに「寄り添いモード」（5秒〜30分のランダム待機・時刻連動）を追加',
          '思考モード切替・モデル出力言語設定・詳細モード上限文字数設定を追加',
          '実測 API トークン使用量モニターとメイン画面への会話コピー機能を実装',
        ],
      },
      en: {
        title: 'AI Companion Mode & Token Usage Monitor',
        items: [
          'Added Companion Mode with customizable 5s–30m autonomous interval timing',
          'Added Deep Thinking toggle, output language selector, and detailed length cap',
          'Added real API token usage tracking modal and one-click Copy Chat to Main',
        ],
      },
    },
  },
  {
    version: 'v2.2',
    date: '2026-11-18',
    accent: '#EB7F97',
    locales: {
      zh: {
        title: '时间推理、成员状态联动与富文本',
        items: [
          '模型自主决定消息发送时间并写入结构化时间戳字段，支持五档聊天频率倾向',
          '左侧成员的语言通话 / 文字在线 / 静音 / 离线状态实时同步给模型感知',
          '支持模型按情景自主发送文件卡片与自然 @提及，修复输入框 Aa 加粗效果',
        ],
      },
      ja: {
        title: '送信時刻推論・通話状態連動・太字対応',
        items: [
          '構造化タイムスタンプによる自律時刻決定と5段階の会話頻度設定を導入',
          '通話中 / オンライン / ミュート / オフライン状態をモデルコンテキストへ連携',
          '文脈に応じたファイル送信・自然な @メンション・Aa 太字入力に対応',
        ],
      },
      en: {
        title: 'Structured AI Timing & Presence Sync',
        items: [
          'Added autonomous structured message timestamps with 5-level frequency bias',
          'Synced live member voice, online, muted, and offline presence into AI context',
          'Added contextual AI file attachments, natural @mentions, and bold Aa input',
        ],
      },
    },
  },
  {
    version: 'v2.1',
    date: '2026-11-05',
    accent: '#55D8C1',
    locales: {
      zh: {
        title: '开源 UI 模板子页面与备份完善',
        items: [
          '新增 #template 开源 UI 模板子页面，支持桌面/移动预览与 TSX / HTML 导出',
          'JSON 本地备份同步保存 AI 会话记录、角色配置与本地缓存媒体文件',
        ],
      },
      ja: {
        title: 'オープンソース UI テンプレート公開・バックアップ強化',
        items: [
          'TSX / 単一 HTML をコピー・保存できる #template サブページを追加',
          'JSON バックアップに AI 会話履歴と各種設定・ローカルメディアを統合',
        ],
      },
      en: {
        title: 'Open-Source UI Template & Unified Backups',
        items: [
          'Added #template subpage with live viewport toggle and TSX / HTML code export',
          'Included AI conversations, configs, and cached media inside local JSON backups',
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
        title: 'Nightcord 创作与自动播放核心架构',
        items: [
          '支持多角色切换、自定义角色头像与 2000–3000 年任意发送时间编辑',
          '支持图片卡片/原图、MP4、MP3、文本文件及流速/等距逐条自动播放',
        ],
      },
      ja: {
        title: 'Nightcord 制作・自動再生コア実装',
        items: [
          'ロール切替・カスタムアイコン・2000〜3000年の日時指定送信を実装',
          'ファイルカード・動画・音声送信およびタイムライン流速自動再生に対応',
        ],
      },
      en: {
        title: 'Core Studio & Auto-Playback Engine',
        items: [
          'Implemented role switching, custom avatars, and 2000–3000 custom timestamps',
          'Added file cards, audio/video attachments, and timeline-paced auto-playback',
        ],
      },
    },
  },
];
