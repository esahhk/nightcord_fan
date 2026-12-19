# Nightcord (25時、ナイトコードで。)

**简体中文** · [日本語](README.ja.md) · [English](README.en.md)

---

这是一个非盈利的 **「25時、ナイトコードで。」（Nightcord）** 同人网页项目。界面按原作 25 时深夜语音频道与文字频道的样式来做，打开后默认就是可编辑状态，方便直接写对话、挂本地图片音视频、改时间线和按节奏自动回放；点右上角的黄色按钮随时能切回干净的沉浸视图。

除此之外，仓库里还带了一个纯前端直连的 AI 群聊模式、可拆出来直接拿去用的开源 UI 模板、双主题舞台页（`#stage`）、桌面/移动端安装包下载页（`/downloads`），以及给站长看的独立访问计数后台（`/admin`）。

> 视频演示与上手教程：[B站（Bilibili）](https://www.bilibili.com/video/BV1EgyWzfEtm) ｜ [YouTube](https://www.youtube.com/watch?v=-9kCDzlmh4s)

---

## 一、主页面功能（编辑、沉浸与自动播放）

页面默认停在 **编辑模式**，可以通过顶栏右侧 **黄色按钮** 或窗口右上角 **蓝、黄、红** 三个小圆点切换状态：

1. **编辑模式（默认启动 / 蓝色圆点）**
   - **角色与独立名单**：输入区上方的创作栏默认有 `K`、`雪`、`えななん`、`Amia` 四位成员。点击可切换发言人，长按或右键能直接往输入框里插 `@对方`；点编辑或新增按钮可改昵称、传本地头像或删减成员。每个对话都有自己的一套成员名单，创建自定义角色时也可以勾选一键加到所有会话，或从全部会话里一起移除。
   - **发送与行内改稿**：输入框左侧 **`Aa`** 切换单条粗体，**`♪`** 插入音符，右侧支持发文字和实时麦克风录音。已发出的消息点右侧 **`···`**（或者长按 / 右键）可以原地修改正文或删除，删消息时相邻的 `昨日` / `今日` 日期分割线会自动重算。
   - **图片与文件**：工具栏可发图片（可选「仅显示文件名卡片」或「原图预览」）、`MP4` 视频、`MP3` 音频以及文本文件（`.txt` / `.md` 支持在卡片里直接展开）；发送前都可以改显示文件名。
   - **自定义时间**：点 **`时间`** 展开 `2000–3000` 年日期和时分选择，会自动检查时间不早于上一条消息。
   - **左侧成员状态**：点击成员行 **`···`**（或长按 / 右键）可切 **「在线 / 语音聊天 / 离线」**；勾选 **「为状态切换添加时间」** 会悄悄把变动写进时间线，自动播放到那个时间点再触发切换；语音里的成员点麦克风图标可以静音/开麦。
   - **配色与移动端适配**：沿用 Nightcord 的深紫 `#3E365B`、淡紫 `#51476A`、文件卡片 `#6B6483` 和顶部双分界线 `#29203B` / `#2C2946`，处理了 iOS Safari 键盘收起后视口停在偏移位置的问题，构建目标降级到 ES2015 / Chrome 74，老一点的 Android 9 WebView 也能直接打开。

2. **沉浸模式（黄色按钮 / 黄色圆点）**
   - 隐藏全部编辑控件并锁定底部输入框，方便直接截图或录屏。就算把菜单和提示语言切成中文或英文，沉浸画面里的成员名和频道界面也照旧保持日文原版。点蓝点随时切回编辑。

3. **自动播放模式（红色圆点）**
   - 点开弹窗配好节奏后进入沉浸视图逐条播放：
     - **流速模式**：可选 **「按发送时间流速」**（「完全按发送时间流速」按真实分钟间隔推进，或 `10×–300×` 等比例加速；单步最少 `0.5 秒`，等比例单步最长 `1 分钟`）或 **「固定时间间隔」**（`0.5 秒 – 60 秒`）。
     - **日期基准**：「锚定在今日时间」或者「不锚定（随播放时间推进）」，跨 24 点自动翻新昨日/今日分割线。
     - **联动左侧状态**：可选择是否按录好的时间线同步触发成员上下线和语音进出。播放中途再点红点可调整或停止。

4. **左上角菜单（`25時、ナイトコードで。▾`）**
   - 切对话、新建空白对话或从模板复制、删掉自建对话、切换操作界面语言（`中文` / `日本語` / `EN`）。
   - **本地导出与导入（JSON）**：把普通对话、定时状态事件、成员配置、AI 对话与设置、界面语言和 `IndexedDB`（`nightcord_local_media_v1`）里的图片音视频一起打成一个包；清空缓存带两步确认。
   - **隐私说明与下载入口**：清空缓存下方放了 **「下载软件」** 入口，最底部可以点进 **「隐私协议」** 查看本地数据与请求说明（首次引导弹窗下方也有入口）。

---

## 二、AI 对话模式（`#ai` / `?view=ai` / `/ai`）

在左上角 `25時、ナイトコードで。▾` 里点 **「AI 对话模式」** 进入。网站不经手你的消息内容，所有接口请求直接从浏览器发给你填的服务商，API Key、地址和对话记录只存在浏览器本地 `localStorage`。

1. **协议与模型列表**
   - 支持 **OpenAI 兼容接口**、**DeepSeek**、**Google Gemini** 和 **Anthropic Claude**，内置了常见官方服务商预设地址。
   - 点「获取列表」只展示接口实际返回的模型；没提供模型查询接口的服务端也可以手写模型 ID 后点连接测试。

2. **设置（蓝色圆点）与成员管理**
   - **当前会话优先、按需应用到全局**：打开「设置」默认只修改当前 AI 会话的身份、背景、时间节奏和接口连接；如果需要让全部 AI 会话共用这套配置，点底部「应用到全局」即可。
   - **每会话增删改成员**：在左侧成员栏点「添加成员」，或点成员右侧「···」（长按 / 右键）可以改昵称头像、只从当前会话移除，或者同步增删到全部会话，也能单独进入每个成员的人设与模型/Key 配置（支持四位成员预设人设）。
   - **发言节奏与回复控制**：可调成员接话概率（`0%–100%`）、回复长度（**简短** / **适中** / **详细**，详细模式下可在 `40–2000` 字间指定上限）、回复语言（`自动` / `简体中文` / `繁體中文` / `English` / `日本語`）、温度，以及独立开关 **联网搜索** 和 **深度思考**（`<think>` 内容会从消息流过滤掉，只统计思考 Token）。时间推算支持「当前时间」或结构化参数 `set_send_time`，成员的在线 / 语音 / 静音 / 离线状态也会实时同步给模型。

3. **自由互动、用量统计与复制到主页面**
   - 点 **黄色圆点** 开启群成员自主发言（固定 `2–20 秒` 轮流发，或者 `5 秒 – 30 分钟` 随机间隔的「陪伴模式」，可顺带随机切换语音和上下线状态）。
   - 左上角菜单集中了 **API 用量监测**（本轮与累计真实返回 Token）、**会话复制到主页面**（转成普通对话继续改或做回放）和 **返回主页面**。

---

## 三、客户端下载页、UI 模板与舞台视图

1. **客户端下载页（`/downloads` / `?view=downloads` / `#downloads`）**
   - 元数据通过 GitHub Actions（`.github/workflows/sync-software-release.yml` + `scripts/sync-software-release.mjs`）自动从 `esahhk/nightcord-software` 的 Release 同步到 `public/app/version.json`、`public/app/update.json` 与 `public/app/releases/catalog.json`，保留历史版本记录而不把大型安装包放进仓库或 Pages 构建产物里（避开 Cloudflare Pages 单文件 25 MiB 上限）。
   - 页面会自动识别当前设备平台（`Android` / `Windows` / `macOS` / `Linux` / `iOS`），默认走 `https://download.esahhk.xyz/app/releases/{version}/{filename}`，并保留一键切到 GitHub Releases 备用地址与 `SHA-256` 校验码复制。

2. **开源 UI 模板（`#template` / `?view=template` / `/template`）**
   - 只想复用 Nightcord 界面壳子时，可在左上角菜单打开：带桌面/手机宽度实时预览、点色块复制 Hex 色值，以及 **React + Tailwind (`NightcordTemplate.tsx`)**、单文件 **HTML (`nightcord-ui-template.html`)** 和 **`SKILL.md`** 导出。

3. **Nightcord 舞台视图（`#stage` / `?view=stage` / `/stage`）**
   - 在左上角菜单进入，提供 `colors` 与 `colorslist2` 两套配色主题切换。

---

## 四、访问计数、`/admin` 与报错诊断

仓库配了一套对前端界面无打扰的访问统计，线上跑在 **Cloudflare Pages + Pages Functions + Cloudflare D1**：

- `src/utils/analyticsCount.ts`：在线打开非管理页的 HTTP(S) 页面时，优先用 `navigator.sendBeacon('/api/hit', '')` 触发一次打点，失败时回退到 `GET /api/hit`；离线协议与 `/admin` 路由跳过。
- `functions/api/hit.js`：兼容 `POST`、`GET`、`HEAD`、`OPTIONS`，通过 D1 绑定 `DB` 执行 `UPDATE site_stats SET total = total + 1 WHERE id = 1`（返回 `200` / `204` 并带上 CORS 与 `Alt-Svc: clear`），绑定缺失或未初始化时明确报错 `500`。
- `functions/api/count.js`：读取 `SELECT total FROM site_stats WHERE id = 1` 返回 `{"count": 数值}`。
- `public/admin/index.html`：独立静态页（同时保留 ES5 写法兼容老旧内核），展示总访问量、版本更新日志，以及可复制诊断文本的报错详情面板。
- `migrations/0001_create_site_stats.sql` 与 `wrangler.jsonc`：建表及 `DB -> nightcord-db` 绑定配置；线上构建命令为 `npm run build`、输出目录为 `dist`。

---

## 五、本地开发与测试

```bash
npm install
npm run dev      # 启动本地 Vite 开发服务器（端口 3000，内存模拟 /api/hit、/api/count 与 /version.json）
npm run build    # 构建生产产物到 ./dist（target: es2015 / chrome74，自动复制 version.json 与 src/assets）
npm run lint     # TypeScript 类型检查（tsc --noEmit）
npm run test:api # 运行 /api/hit 与 /api/count 可用性测试
npx tsx --test src/utils/nightcordState.test.ts src/utils/softwareDownloads.test.ts src/utils/aiClient.test.ts src/utils/errorDiagnostics.test.ts scripts/sync-software-release.test.mjs
```

> 补充说明：`npm run dev` 下虽然内置了 `/api/hit` 和 `/api/count` 的内存模拟，但真实的线上统计数据只在部署到 Cloudflare Pages 并绑定 D1 `nightcord-db` 后生效；在 AI 模式下接入第三方接口，需要目标接口允许浏览器跨域（CORS）。

---

## 六、二创声明、协议与链接

- **二创声明**：非盈利同人二次创作网页，仅作个人交流、演示与前端学习用途，与官方没有任何关联。
- **原作版权**：「25時、ナイトコードで。」（Nightcord）及相关角色、名称与视觉原型版权均归 **SEGA** 及原著作权方所有。
- **开源协议**：本项目原创代码、UI 模板及风格规范采用 **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)**（署名-非商业性使用-相同方式共享 4.0 国际）。

相关链接：

- 个人主页：[https://esahhk.xyz](https://esahhk.xyz)
- GitHub 仓库：[https://github.com/esahhk/nightcord_fan](https://github.com/esahhk/nightcord_fan)
- B站主页：[https://space.bilibili.com/2058030122](https://space.bilibili.com/2058030122)
- B站视频教程：[https://www.bilibili.com/video/BV1EgyWzfEtm](https://www.bilibili.com/video/BV1EgyWzfEtm)
- YouTube 视频教程：[https://www.youtube.com/watch?v=-9kCDzlmh4s](https://www.youtube.com/watch?v=-9kCDzlmh4s)
- 问题反馈：[esahhk@outlook.com](mailto:esahhk@outlook.com)
