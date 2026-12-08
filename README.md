# Nightcord (25時、ナイトコードで。)

[简体中文](#简体中文说明) | [日本語](#日本語ガイド) | [English](#english-guide)

---

## 简体中文说明

这是一个非盈利的 **「25時、ナイトコードで。」（Nightcord）** 同人网页项目。界面参考原作里 25 时深夜语音频道与文字频道的布局，既可以用来手写编排对话并按时间流速逐条自动播放，也自带纯浏览器直连的 AI 群聊模式、可单独拿去复用的开源 UI 模板 / 风格规范 Skill，以及搭配 Cloudflare Pages 使用的隐形访问量统计。

> 视频演示与上手教程：[B站（Bilibili）](https://www.bilibili.com/video/BV1EgyWzfEtm) ｜ [YouTube](https://www.youtube.com/watch?v=-9kCDzlmh4s)

### 一、主页面功能（创作与自动播放）

右上角窗口栏有**蓝、黄、红**三个小圆点，用来切换三种工作状态：

1. **蓝色圆点：角色切换与编辑模式**
   - **角色与头像**：默认包含 `K`、`雪`、`えななん`、`Amia` 四人，可以修改名称与头像，也可以点 `+ 添加角色` 新建任意成员（或移除多余自定义角色）。
   - **消息与富文本**：点击输入栏里的 **`Aa`** 可以切换单条消息的粗体显示；点 **`♪`** 插入音符；点 **`时间`** 可以自定义发送日期与时分（范围 `2000–3000` 年，校验不会早于上一条消息）。
   - **媒体与文件卡片**：支持发送图片（可选「仅显示文件名卡片」还原原作样式，或「发送原图」直接在聊天气泡区预览并支持点击放大）、**MP4** 视频、**MP3** 音频、直接调用麦克风**实时录音**，以及 `.txt` / `.md` 文本附件（卡片可直接展开阅读）；所有文件名在发送前都支持改名。
   - **长按 / 右键快捷操作**：
     - 长按输入栏下方角色头像或聊天里的头像：快速把 `@对方` 插入输入框。
     - 长按任意已发消息：直接删除（会自动重算相邻日期分隔线 `昨日` / `今日`）。
     - 长按左侧成员行：切换该成员状态为 **「在线 / 语音聊天 / 离线」**；勾选 **「为状态切换添加时间」** 后，切换时间不会直接印在画面里，只记录到时间线上用于自动播放时同步演出。点击语音成员右侧的麦克风图标可切换静音状态。
   - **界面配色与移动端适配**：严格还原原版 Nightcord 配色（深紫 `#3E365B`、淡紫 `#51476A`、文件卡片 `#6B6483`、三色圆点 `#45DDFD` / `#FFDD57` / `#FE55A8`、顶部双分界线 `#29203B` / `#2C2946`），并在 iOS 移动端输入收起键盘后自动复原视口高度，防止操作栏被裁切卡住。

2. **黄色圆点：沉浸模式（默认启动）**
   - 隐藏所有编辑按钮并锁定输入框，只保留干净的浏览视图。即使操作语言切到了中文或英文，沉浸模式中的角色名与默认聊天界面依然保持原版日文，方便截屏或录屏。

3. **红色圆点：消息自动播放**
   - 点击后先弹出播放设置面板，开始播放时会自动切换回沉浸模式，按顺序把当前对话内容从头或从指定位置逐条发出来：
     - **发送节奏**：
       - **按发送时间流速**：支持「完全按发送时间流速」（按两条消息之间真实的分钟差等待）和「等比例速度」（支持 `10×–300×` 倍率压缩），所有单步间隔保底 `0.5 秒`、等比例单步最长不超过 `1 分钟`。
       - **固定时间间隔**：每条消息按 `0.5 秒 – 60 秒` 的固定节奏依次出现。
     - **时间基准**：可选 **「锚定在今日时间」**，或 **「不锚定（随播放时间推进）」**——后者会随着消息跨过 24 点自动把上一批消息显示成 `昨日`。
     - **左侧状态联动**：若勾选同步，播放时会把通过「为状态切换添加时间」记下的上线、进语音、离线变动按时间穿插触发；也可以切换为仅播放右侧聊天消息。
   - 播放途中随时再点一次红色圆点，可以调整速度或停止播放。

4. **左上角下拉菜单 (`25時、ナイトコードで。▾`)**
   - 切换对话、新建空白对话、直接复制一份模板对话继续改写，或删除自建对话。
   - 切换操作界面的显示语言（`中文` / `日本語` / `EN`）。
   - **本地导出 / 导入（JSON）**：导出文件会一并打包普通对话、定时上下线事件、自定义角色、**AI 对话记录**、AI 全局与角色设定（含模型配置）、界面语言以及缓存在 `IndexedDB` 中的图片、音频、视频文件；清空缓存采用两步确认，防止误触。
   - 随时重新打开 6 步新手引导。

---

### 二、AI 对话模式（`#ai` / `?view=ai` / `/ai`）

在左上角 `25時、ナイトコードで。▾` 下拉菜单点击 **「AI 对话模式」** 即可切换进入。所有接口请求均从用户浏览器直接发出，不经过本站中转服务器；API Key、接口地址和对话记录只存在浏览器本地 `localStorage`。

1. **支持的接口与模型列表**
   - 内置适配 **OpenAI 兼容格式**、**DeepSeek 官方 (`api.deepseek.com`)**、**Google Gemini API** 和 **Anthropic Claude API**。
   - 点击「获取列表」时，只显示当前填写的 Base URL 与 Key 实际返回的模型列表，不会混入接口并不支持的写死模型名；如果端点本身不开放 `/models` 接口，也可以直接手填模型 ID 并点「测试连接」。

2. **弹窗与下拉栏布局**
   - 左侧 `25時、ナイトコードで。▾` 下拉菜单把 **AI 全局设置**、**API 用量监测**、**会话复制到主页面**、**AI 新手引导** 和 **返回主页面** 归到了一起；所有弹出面板保留 Nightcord 配色和底部取消按钮。
   - 点击右上角**蓝色圆点**打开 **AI 全局设置**（三栏分页）：
     - **身份与背景**：填写你在群里的显示昵称、上传或选择快捷头像、个人身份介绍，以及写给所有成员共用的夜晚场景或剧情前提。
     - **对话与时间**：
       - **接话设置**：开启「偶尔让其他成员接话」并拖动接话概率（`0%–100%`）。
       - **回复长度与上限**：提供 **简短**（支持一句话或简短单词回应）、**均衡**（长短句自然交替）、**详细**（长段为主同时交织短句，可拖动 **最大字数上限 `40–2000` 字** 进行限制）。
       - **输出语言开关**：支持 `自动` / `简体中文` / `繁體中文` / `English` / `日本語` 独立控制模型回复语种，不影响界面语言与人设理解。
       - **思考与检索**：可分别开关 **允许联网搜索** 和 **深度思考模式**（在支持推理链的模型上开启思考；`<think>` 等思考正文不会显示在聊天记录里，仅正常计入思考 Token）。
       - **消息发送时间**：可选「按设备当前时间」或「由 AI 根据对话推算时间」。在 AI 推算模式下，时间通过结构化函数参数（`set_send_time`）或专门的补充解析接口写入，不会混进正文文本里，还可调节五档聊天频率倾向（`高频` / `偏高频` / `均衡` / `偏低频` / `低频`）。
     - **接口与成员**：设置全局共享 API（供未单独填 Key 的成员兜底使用），也可在此总览或单独进入每个角色の設定；长按左侧成员头像同样可以进入 **单角色设定**（可一键填入依据 25 时成员官方性格整理的角色预设、调温度、换专属模型或单独的 API Key）。

3. **右侧成员状态感知、自由互动与实用工具**
   - 左侧成员当前的 **语音聊天 / 在线 / 静音 / 离线** 状态会实时送入模型上下文（例如谁在语音开着麦、谁静音了、谁离线不在）。成员离线时不会被点名回复；发消息时在开头或句中 `@某人` 可以指定该成员优先回答。
   - AI 会按语境自己决定何时顺手 `@` 另一位成员，或发出贴合工作场景的 **文件卡片**（如图片草稿、音频 Demo、歌词文本等）。
   - 输入框的 **`Aa` 加粗切换** 会实际作用于发出的消息。长按任意消息可进行 **编辑**、**重新生成** 或 **删除**；回复途中可随时点击停止生成，或直接导出 `.txt` 纯文本聊天记录。
   - 点击右上角**黄色圆点**打开 **成员自由互动**：
     - **标准连聊**：按固定秒数（`2–20 秒`）让在线成员轮流接话。
     - **陪伴模式**：在设定的最小时长与最大时长之间随机等待发言（支持 `5 秒 – 30 分钟`）。处于「AI 推算时间」模式时，每轮等待多少秒，消息上面显示的时间就自然往后推多少；处于「按设备当前时间」模式时则仍按真实时间走。可勾选是否在等待间隙随机切换成员上下线或语音静音状态。再次点击黄色圆点即可停止。
   - **API 用量监测**：直接读取各家接口响应中实际返回的输入、输出、思考、缓存和总 Token 以及每次调用明细，区分「本次会话（可手动清零）」与「历史累计」，不会为了查余额而多发额外请求；如果上游没有返回某个字段，会如实标为 `未知`。
   - **会话复制到主页面**：点击菜单中的 **「会话复制到主页面」**，填入新对话名称即可把当前 AI 聊天流原样复制到主工作区继续手动改时间、补插媒体或做自动播放录像。

---

### 三、开源 UI 模板与 Nightcord 风格 Skill（`#template`）

如果只想要一个干净的 Nightcord 窗口壳子（不带这里的角色编辑和播放逻辑），可以直接复用内置的模板页：

- **进入方式**：点左上角 `25時、ナイトコードで。▾` 菜单里的 **「开源 UI 模板」**，或直接访问 `#template` / `?view=template` / `/template`。
- **页面内包含**：
  - 支持桌面端与手机宽度切换的实时预览。
  - 完整色板表（点击色值即可复制 Hex 代码）。
  - 双版本即用代码：**React + Tailwind (`NightcordTemplate.tsx`)** 与单文件 **HTML (`nightcord-ui-template.html`)**，支持复制与下载。
  - **Nightcord 风格指南 Skill 入口 (`SKILL.md`)**：页面顶部专门留了跳转与一键下载入口，源码切换栏也新增了 `Style Skill (SKILL.md)` 标签页。这份 Skill 详细写明了全站配色阶梯、窗口栏与侧边栏像素尺寸、响应式抽屉写法、SVG 通道/头像路径、各类弹窗卡片模板以及常见的踩坑避让规则，适合直接保存为 `SKILL.md` 交给 AI 编程助手按这套风格搭建页面。

---

### 四、隐形访问计数、`/admin` 页面与 Cloudflare Pages 部署

仓库里内置了一套对访客零感知的访问统计（主页不展示任何数字或入口链接），直接配套 **Cloudflare Pages**、**Pages Functions** 和 **Cloudflare D1**：

1. **原理与相关文件**
   - `src/App.tsx`：只要当前不在管理页路由，会在挂载后静默请求一次 `fetch('/api/hit').catch(() => {})`。
   - `functions/api/hit.js`：收到请求后通过 D1 绑定 `DB` 执行 `UPDATE site_stats SET total = total + 1 WHERE id = 1`，成功返回 `204` 空响应（`Cache-Control: no-store`），失败返回 `HTTP 500`。
   - `functions/api/count.js`：通过 D1 绑定 `DB` 查询 `SELECT total FROM site_stats WHERE id = 1`，正常返回 `{"count": 整数}`，查询失败或缺少记录时返回 `{"count": null, "error": ...}` 与 `HTTP 500`。
   - `migrations/0001_create_site_stats.sql`：创建 `site_stats` 表并写入 `id = 1, total = 0` 的初始化 SQL 文件。
   - `public/admin/index.html`：完全独立的静态页面（未挂载主站 SPA 脚本，但视觉沿用 Nightcord 风格），打开即调用 `/api/count` 填入总访问次数并展示完整的历史更新日志。
   - `public/_redirects`：配置了 `/admin  /admin/index.html  200`（以及 `/template`、`/ai` 静态重写规则且无循环跳转），确保访问 `/admin` 时直接命中独立静态页。
   - `wrangler.jsonc`：按纯 **Cloudflare Pages** 格式配置（包含 `"pages_build_output_dir": "./dist"` 与 `d1_databases` 绑定 `DB -> nightcord-db`，不包含 Worker 专属的 `main`、`assets` 或 `observability` 字段）。

2. **Cloudflare 后台配置清单**
   - **构建命令**：`npm run build`
   - **构建输出目录**：`dist`（`package.json` 已将 `esbuild` 对齐为 `^0.28.0` 以匹配 Vite 8）
   - **D1 数据库绑定**：绑定名称 `DB` -> 数据库 `nightcord-db`（部署前需先在 D1 Console 执行 `migrations/0001_create_site_stats.sql`）

---

### 五、本地开发、测试与目录结构

```bash
npm install      # 安装依赖
npm run dev      # 启动本地开发服务器 (默认端口 3000)
npm run build    # 生成生产包到 ./dist (含 dist/admin/index.html 与 dist/_redirects)
npm run lint     # TypeScript 类型检查 (tsc --noEmit)
npx tsx --test src/utils/nightcordState.test.ts src/utils/aiClient.test.ts
```

> 说明：本地运行 `vite` 开发服务器时没有 Cloudflare Pages Functions 运行时，`/admin/index.html` 上访问量显示不可用（`HTTP_404` / `NON_JSON`）属于正常现象，部署到 Cloudflare Pages 并配好上述环境变量后会正常显示统计数字。自定义第三方 AI 接口同样需要上游服务端支持浏览器 CORS 跨域请求。

主要目录说明：

- `functions/api/hit.js`、`functions/api/count.js`、`migrations/0001_create_site_stats.sql`：Cloudflare Pages Functions D1 计数接口与建表迁移 SQL
- `public/admin/index.html`、`public/_redirects`：独立统计与更新日志页、Pages 重写规则
- `src/App.tsx`：主应用状态调度（正常创作 / 沉浸 / 播放模式 + AI 模式 + 模板子页路由）
- `src/components/Sidebar.tsx`：服务器下拉栏、频道、成员状态列与长按状态切换菜单
- `src/components/ChatArea.tsx`：消息流渲染、文件卡片、音视频播放器、长按菜单与行内编辑
- `src/components/RoleComposerBar.tsx`：底部多角色切换、时间选择器、加粗 `Aa` 与媒体发送工具条
- `src/components/PlaybackSetupModal.tsx`：流速 / 等距播放配置、今日锚定及定时状态事件查看
- `src/components/AiGlobalSettingsModal.tsx`、`CharacterAiModal.tsx`、`AiAutoChatModal.tsx`、`AiUsageModal.tsx`、`CopyAiToMainModal.tsx`：AI 模式设置、自由互动/陪伴控制、Token 监测与复制到主页面
- `src/components/UiTemplateSubpage.tsx`：开源 UI 模板子页面（预览 + 色板 + `.tsx` / `.html` / `SKILL.md`）
- `src/utils/aiClient.ts`：纯前端直连四类接口协议、真实模型列表拉取、`set_send_time` 结构化解析及思维链剥离
- `src/utils/nightcordState.ts`、`localStorageStore.ts`：状态流转、时间夹紧校验、本地备份解析与 IndexedDB 缓存管理
- `src/utils/nightcordTemplateCode.ts`、`nightcordSkillCode.ts`：开源模板源码与 Nightcord 风格 Skill（`SKILL.md`）内容

---

## 日本語ガイド

非営利の「25時、ナイトコードで。」（Nightcord）風ファンメイドWebアプリです。深夜作業通話チャンネルのUIをベースに、ロール切替での会話作成・メディア送信・流速自動再生・ブラウザ直結AIチャット・再利用可能なUIテンプレート／デザインSkill・Cloudflare Pages 向けステルスアクセス集計を備えています。

> 動画チュートリアル：[Bilibili](https://www.bilibili.com/video/BV1EgyWzfEtm) ｜ [YouTube](https://www.youtube.com/watch?v=-9kCDzlmh4s)

### 主な機能

1. **右上3色ドットによる表示・作成モード切替**
   - **青い点（ロール切替モード）**：
     - 発言キャラ（`K`・`雪`・`えななん`・`Amia`）の切替、新規キャラ追加、カスタムアイコン設定、キャラ削除に対応。
     - 画像（カード表示／原図プレビュー）、**MP4**、**MP3**、マイク録音、テキストファイル（展開表示付き）の送信に対応し、送信前のファイル名変更も可能です。
     - 入力欄の **`Aa`** で太字送信、**`♪`** 挿入、**`時刻`** ボタンで `2000年〜3000年` の任意送信日時を指定可能（直前のメッセージより前の日時は指定不可）。
     - アイコン長押しで `@メンション`、メッセージ長押しで削除、左メンバー長押しで「オンライン／ボイスチャット／オフライン」切替および「状態切替に時間を設定」、マイクアイコンクリックでミュート切替ができます。
     - **原版準拠配色・iOS 入力対応**：全体配色を原版 Nightcord（深紫 `#3E365B`・淡紫 `#51476A`・ファイルカード `#6B6483`・3色ドット `#45DDFD` / `#FFDD57` / `#FE55A8`・上部境界線 `#29203B` / `#2C2946`）に揃え、iOS で入力後にキーボードを閉じた際のビューポートずれを自動復帰します。
   - **黄色い点（没入モード・起動時の初期状態）**：
     - 編集欄をすべて隠す閲覧専用画面です。操作言語を中国語や英語に切り替えても、キャラ名と没入画面のUI文言は日本語のまま維持されます。
   - **赤い点（自動再生モード）**：
     - 「送信時刻の流速（完全実時間／等比例 `10×–300×`）」または「固定時間間隔（`0.5秒〜60秒`）」で再生（全ステップ最短 `0.5秒`）。
     - 「今日の日時に固定」／「再生中のメッセージ日時を基準（24時跨ぎで昨日・今日が変化）」、開始位置、予約済み状態切替イベントの同時再生を設定できます。

2. **会話管理とバックアップ（左上 `25時、ナイトコードで。▾`）**
   - 会話の切替・新規作成（空／テンプレート複製）・削除、操作UI言語切替（`中文` / `日本語` / `EN`）。
   - JSON バックアップは通常会話・予約状態イベント・カスタムキャラ・**AI 会話と設定**・操作言語・`IndexedDB` 内のローカルメディアをまとめて書き出し／読み込みできます。

3. **ブラウザ直結 AI 会話モード（`#ai` / `?view=ai` / `/ai`）**
   - **完全クライアント直結**：OpenAI 互換・DeepSeek 公式・Google Gemini・Anthropic Claude に対応。モデル一覧取得では選択中のエンドポイントが実際に返したモデルのみを表示し、API キーと会話ログは `localStorage` のみに保存します。
   - **青い点（AI 全体設定・3タブ）**：自分の名前・アイコン・立ち位置・共通背景、モデル出力言語（`自動` / `简体中文` / `繁體中文` / `English` / `日本語`）、Web 検索、**深い思考モード**（思考テキストを画面から隠しトークン数のみ集計）、短め／ふつう／くわしくの文長リズムと上限文字数（`40–2000`）、追い返信確率、構造化 `set_send_time` による送信時刻決定と5段階ペース設定をまとめて調整できます。
   - **黄色い点（フリートーク／寄り添いモード）**：「通常連続」と **「寄り添いモード」**（`5秒〜30分` のランダム間隔、AI 時刻推算モードでは待機時間分だけ送信時刻が進行し、端末時刻モードは影響を受けません）を選べます。途中のランダム状態切替にも対応し、再度黄色い点を押すと停止します。
   - **メンバー長押し -> AI 設定＆状態連携**：25時メンバー4名の公式設定に沿ったプロンプトプリセット入力に対応。現在の通話／オンライン／ミュート／オフライン状態は AI コンテキストへ自動連携されます。
   - **使用量モニター・操作・メインへ複製**：左メニュー内に全体設定・**API 使用量モニター**（今セッションと累計の実測トークン）・**通常会話へコピー**・**AI ガイド**を統合。メッセージ長押しで編集・再生成・削除、`Aa` 太字入力、`.txt` 書き出しにも対応しています。

4. **オープンソース UI テンプレート & Nightcord スタイル Skill（`#template`）**
   - 左上メニュー「UI テンプレート」または `#template` から開けます。PC／スマホ幅プレビュー、クリックコピー可能なカラーコード、**`NightcordTemplate.tsx`**、単一 HTML、さらに今回追加された **Nightcord スタイル Skill（`SKILL.md`）** の閲覧・コピー・保存が可能です。

5. **Cloudflare Pages 向けアクセス集計 & 独立 `/admin` ページ**
   - 通常ページ表示時に `/api/hit` へサイレント送信し、Cloudflare D1（`DB` -> `nightcord-db` の `site_stats` テーブル）を原子加算します。メイン UI には一切表示しません。
   - `/admin` は `public/admin/index.html` と `public/_redirects`（`/admin /admin/index.html 200`）で独立配信され、`/api/count` 経由で総アクセス数を取得し更新履歴を表示します。
   - デプロイ前に Cloudflare D1 Console で `migrations/0001_create_site_stats.sql` を実行し、Pages の D1 バインディングに `DB` を割り当ててください。

---

## English Guide

A non-profit **"25-ji, Nightcord de."** fan-made web workspace recreating the late-night channel interface. You can author roleplay logs with custom dates and media files, replay them chronologically or at scaled speed, talk with the members through a zero-backend AI group chat mode, grab a clean open-source UI shell + `SKILL.md` style guide, or deploy it directly on Cloudflare Pages with silent Analytics Engine visit tracking.

> Video Tutorials: [Bilibili](https://www.bilibili.com/video/BV1EgyWzfEtm) | [YouTube](https://www.youtube.com/watch?v=-9kCDzlmh4s)

### 1. Main Workspace & Auto-Playback (Top-Right 3 Dots)

- **1st Cyan Dot — Role-Switch / Authoring Mode**:
  - Switch between `K`, `雪`, `えななん`, and `Amia`, or add/edit/remove custom characters and upload local avatars.
  - Send images (classic Nightcord filename card or inline image preview), **MP4** videos, **MP3** audio files, live microphone voice recordings, and expandable text attachments with editable filenames.
  - Toggle **`Aa` bold**, insert **`♪`**, and pick any custom date/time (`2000–3000`, prevented from predating the previous message).
  - **Gestures**: Long-press character pills/avatars to insert `@mention`; long-press messages to delete; long-press sidebar members to switch `Online / Voice Chat / Offline` (with optional timed transitions stored silently for playback); click mic icons to toggle mute.
  - **Canonical Palette & iOS Keyboard Fix**: Uses the canonical Nightcord color palette (`#3E365B`, `#51476A`, `#6B6483`, `#45DDFD` / `#FFDD57` / `#FE55A8`, `#29203B` / `#2C2946`) and automatically restores viewport layout after dismissing the iOS Safari keyboard in Edit mode.
- **2nd Yellow Dot — Immersive Mode (Default on Launch)**:
  - Hides all authoring controls and locks input. Character names and the Immersive chat view stay in authentic Japanese even when the control UI is switched to Chinese or English.
- **3rd Red Dot — Auto-Playback Mode**:
  - Replays messages (and optionally scheduled sidebar status transitions) starting from empty or any chosen message.
  - Choose **Timestamp Flow** (`Exact Real-Time` or `Proportional 10x–300x`) or **Fixed Interval** (`0.5s – 60s`), all respecting a `0.5s` minimum step floor, plus **Anchor to Today** vs **Dynamic Midnight Rollover** (`昨日` / `今日`).
- **Top-Left Menu (`25時、ナイトコードで。▾`)**:
  - Switch/create/delete conversations, switch UI language (`中文` / `日本語` / `EN`), export/import full JSON backups (including AI chats, configs, language, and IndexedDB media), two-step cache clear, and reopen the 6-step walkthrough.

### 2. Zero-Backend AI Group Chat Mode (`#ai` / `?view=ai` / `/ai`)

- Open **AI Chat Mode** from the top-left `25時、ナイトコードで。▾` dropdown. Connects straight from the browser to **OpenAI-compatible**, **DeepSeek**, **Google Gemini**, and **Anthropic Claude** endpoints; API keys and logs stay strictly in `localStorage`.
- Fetching models renders only models actually returned by your endpoint.
- **Cyan Dot (AI Settings — 3 Tabs)**: Configure your profile/avatar & shared setting, model output language (`Auto` / `简体中文` / `繁體中文` / `English` / `日本語`), Web Search toggle, **Deep Thinking toggle** (strips `<think>`/thought prose from chat while still logging reasoning tokens), reply cadence (`Short` including crisp single-line/word replies, `Normal`, or `Detailed` with a `40–2000` char ceiling), follow-up banter probability, and autonomous `set_send_time` timestamping across 5 chat frequency presets.
- **Yellow Dot (Group Auto-Chat & Companion Mode)**: Run steady turn-by-turn banter or **Companion Mode** (`5s–30m` randomized waits; advances timestamps naturally under AI-Inferred Timing while leaving Real-Time clock unaffected), with optional random voice/online/mute/offline shifts. Click the Yellow Dot again to stop.
- **Sidebar Long-Press -> AI Settings & Status Sync**: Updated official-lore character presets for `K`, `雪`, `えななん`, and `Amia`; live voice/online/muted/offline presence is passed into model context. Models naturally decide `@mentions` and contextual file attachments.
- **Tools Inside the AI Dropdown**: Consolidated AI Settings, **API Usage Monitor** (tracks actual reported tokens per session & all-time without extra API calls), **Copy Chat to Main**, `.txt` transcript export, long-press **Edit / Regenerate / Delete**, and **Aa** bold message sending.

### 3. Open-Source UI Template & Nightcord Style Skill (`#template`)

- Open via **UI Template** inside `25時、ナイトコードで。▾` or go straight to `#template`, `?view=template`, or `/template`.
- Includes Desktop/Mobile live shell preview, click-to-copy palette tokens, clean **`NightcordTemplate.tsx`** and **`nightcord-ui-template.html`** source exports, plus a dedicated top entry and **`Style Skill (SKILL.md)`** viewer/download tab containing exact Nightcord design rules, SVG paths, component snippets, and anti-patterns for AI coding tools.

### 4. Stealth Visit Counter, `/admin` Page & Cloudflare Pages Setup

- **How it works**: Main routes run a silent background `fetch('/api/hit').catch(() => {})` wired to `functions/api/hit.js`, which atomically increments `site_stats.total` (`WHERE id = 1`) in Cloudflare D1 (`DB` binding). Zero counters or admin links appear in the main app.
- **`/admin` Route**: Served directly from static `public/admin/index.html` via `public/_redirects` (`/admin  /admin/index.html  200`), displaying total visits from `/api/count` (`SELECT total FROM site_stats WHERE id = 1`, returning `{ count: null, error }` with HTTP 500 on failures) alongside the full release changelog.
- **Cloudflare Pages Configuration (`wrangler.jsonc` & `migrations/0001_create_site_stats.sql`)**:
  - Build command: `npm run build` -> output directory `./dist` (`esbuild@^0.28.0` aligned for Vite 8)
  - Binding: `d1_databases` binding `DB` -> `nightcord-db` (pure Pages config, no Worker-only `main`/`assets` keys)
  - Run `migrations/0001_create_site_stats.sql` in the Cloudflare D1 Console before deployment (no Analytics Engine credentials required).

### 5. Local Development & Commands

```bash
npm install
npm run dev      # Dev server on port 3000
npm run build    # Build production bundle into ./dist
npm run lint     # tsc --noEmit
npx tsx --test src/utils/nightcordState.test.ts src/utils/aiClient.test.ts
```

> Note: Plain `vite` dev mode does not run Cloudflare Pages Functions (`/api/count` returns unavailable locally until deployed to Cloudflare Pages with credentials). Custom AI API endpoints must permit browser CORS requests.

---

## 二创声明、开源协议与版权 / 免責事項・ライセンス / Disclaimer, License & Credits

- **Fan-Work Disclaimer / 二创声明 / 二次創作について**：
  - 本项目为非盈利**同人二次创作作品**，仅供个人娱乐、交流与前端学习使用，与官方无任何关联。
  - 本プロジェクトは非営利の**ファンメイド二次創作作品**であり、公式とは一切関係ありません。
  - This project is a non-profit **fan-made derivative work** for personal entertainment and technical study, and is not affiliated with the official rights holders.
- **Original IP Copyright / 原作版权 / 著作権**：
  - 原作中的角色设定、名称、图像原型及 **Nightcord（25時、ナイトコードで。 / ナイトコード）** 相关知识产权与版权均归 **SEGA**（及原著作权方）所有。
  - キャラクター設定・名称・ビジュアル原案および「25時、ナイトコードで。」（Nightcord）に関する権利は **SEGA** および原著作権者に帰属します。
  - Character designs, names, visual motifs, and **Nightcord** intellectual property belong to **SEGA** and the original copyright holders.
- **Open-Source License / 开源协议 / ライセンス**：
  - 本项目自身的原创代码、UI 模板及风格规范 Skill 采用 **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)**（署名-非商业性使用-相同方式共享 4.0 国际许可协议）开源。使用或二次分发时请保留原作者署名、禁止商业用途，并以相同协议共享；此协议不影响 SEGA 对原作内容享有的权利。
  - 本プロジェクトのオリジナルコードおよび UI テンプレート・スタイル Skill 部分は **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)**（表示 - 非営利 - 継承 4.0 国際）の下で公開されています。
  - Original source code, UI template implementations, and the Style Skill in this repository are licensed under **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)** (Attribution-NonCommercial-ShareAlike 4.0 International), without affecting SEGA's rights over the original IP.

### 相关链接 / リンク / Links

- **Homepage / 个人主页 / 個人ページ**：[https://esahhk.xyz](https://esahhk.xyz)
- **GitHub**：[https://github.com/esahhk/nightcord_fan](https://github.com/esahhk/nightcord_fan)
- **Bilibili / B站主页**：[https://space.bilibili.com/2058030122](https://space.bilibili.com/2058030122)
- **Video Tutorial (Bilibili) / B站视频教程 / 動画ガイド（Bilibili）**：[https://www.bilibili.com/video/BV1EgyWzfEtm](https://www.bilibili.com/video/BV1EgyWzfEtm)
- **Video Tutorial (YouTube) / YouTube 视频教程 / 動画ガイド（YouTube）**：[https://www.youtube.com/watch?v=-9kCDzlmh4s](https://www.youtube.com/watch?v=-9kCDzlmh4s)
- **Issue Report / 问题反馈 / お問い合わせ**：[esahhk@outlook.com](mailto:esahhk@outlook.com)
