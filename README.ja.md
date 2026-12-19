# Nightcord (25時、ナイトコードで。)

[简体中文](README.md) · **日本語** · [English](README.en.md)

---

非営利の **「25時、ナイトコードで。」（Nightcord）** ファンメイド Web アプリです。深夜作業チャット画面をベースにしており、開いた直後からそのまま会話を作れる **編集モード** になっています。発言キャラの切替・画像や音声の投稿・時刻指定・タイムライン再生に対応し、右上の黄色いボタン一つで閲覧専用の没入表示へ切り替えられます。

このほか、ブラウザ直結の AI グループ会話モード、再利用用のオープンソース UI テンプレート、2配色を切り替えて見られるステージ画面（`#stage`）、各 OS 向けクライアントのダウンロードページ（`/downloads`）、管理用アクセスカウンター（`/admin`）を備えています。

> 動画ガイド：[Bilibili](https://www.bilibili.com/video/BV1EgyWzfEtm) ｜ [YouTube](https://www.youtube.com/watch?v=-9kCDzlmh4s)

---

## 1. メイン画面の機能（編集・没入・自動再生）

起動時の初期状態は **編集モード** です。右側の **黄色ボタン** またはウィンドウ右上の **青・黄・赤** のドットで切り替えます。

1. **編集モード（初期状態／青い点）**
   - **キャラ切替と会話ごとのメンバー管理**：入力欄上のバーに `K`・`雪`・`えななん`・`Amia` が並びます。クリックで発言役を切り替え、長押しまたは右クリックで入力欄へ `@メンション` を差し込めます。右側のボタンから名前・独自アイコンの編集やメンバー追加・削除ができ、カスタムキャラを全会話へ一括追加／一括削除することも可能です（会話ごとのメンバー構成も独立して保たれます）。
   - **本文入力とそのまま編集**：左の **`Aa`** で太字、**`♪`** で音符挿入、右側ボタンで送信やマイク録音を行えます。送信済みメッセージは右端の **`···`**（または長押し／右クリック）から編集・削除でき、`昨日` / `今日` の日付区切りも自動で再計算されます。
   - **メディア・テキスト添付**：画像（ファイル名カード表示／原図プレビュー選択可）、`MP4` 動画、`MP3` 音声、`.txt` / `.md` の展開表示付きカードを送れます。送信前のファイル名変更にも対応しています。
   - **送信日時の指定**：**`時刻`** から `2000〜3000年` の日付と時刻を指定でき、直前のメッセージより前にならないようチェックが入ります。
   - **左サイドバーのステータス**：メンバー行の **`···`**（または長押し／右クリック）から **「オンライン／ボイスチャット／オフライン」** を変更できます。「状態切替に時間を設定」を付けると画面には出さずタイムラインに保存され、自動再生時にその順で状態が変わります。通話中アイコン横のマイクボタンでミュートも切り替えられます。
   - **配色とモバイル対応**：原作基準の配色（`#3E365B` / `#51476A` / `#6B6483`・上部二重区切り線 `#29203B` / `#2C2946`）を採用し、iOS でソフトキーボードを閉じた後のビューポートズレを補正します。またビルド出力は ES2015 / Chrome 74 相当へ下げているため、古めの Android WebView でも動作します。

2. **没入モード（黄色ボタン／黄色い点）**
   - 編集バーや操作コントロールをすべて隠し、下部入力欄をロックします。操作言語を中国語や英語にしていても、没入表示中はキャラ名・画面構成ともに原版日本語のままで表示されるため、そのままスクリーンショットや録画に使えます。戻るには青い点を押します。

3. **自動再生モード（赤い点）**
   - 設定モーダルから開始すると自動で没入画面に入り、ログを順に流します。
     - **再生ペース**：送信時刻どおり／`10×〜300×` 等比例加速の **「送信時刻の流速」**（最小 `0.5秒`、等比例時は1ステップ最大 `1分`）と、**「固定時間間隔」**（`0.5秒〜60秒`）を選択可能。
     - **日付の扱い**：「今日に固定」または日付跨ぎで `昨日`・`今日` が更新される進行モードに対応。
     - **ステータス連動**：時刻付きで記録しておいた入退室・通話変化を同時に再生するかを切り替えられます。再生中に赤い点をもう一度押すと停止・設定し直せます。

4. **左上メニュー（`25時、ナイトコードで。▾`）**
   - 会話の切替・新規作成（空／テンプレート複製）・削除・UI 言語切替（`中文` / `日本語` / `EN`）。
   - **JSON バックアップ書出し／読込み**：通常会話・予約状態イベント・キャラ設定・AI 会話と設定・言語設定・`IndexedDB`（`nightcord_local_media_v1`）内のメディアを一括保存・復元できます。キャッシュ全消去は2段階確認付きです。
   - **ソフトウェアDL・プライバシーポリシー**：キャッシュ消去の下に「ソフトをダウンロード」ボタン、一番下にプライバシーポリシーのリンクがあります（初回ガイドの下部からも開けます）。

---

## 2. ブラウザ直結 AI 会話モード（`#ai` / `?view=ai` / `/ai`）

左上メニューの **「AI 会話モード」** から開きます。サイト側のサーバーは会話を中継せず、ブラウザから各 API エンドポイントへ直接通信します。API キーや送信先・履歴はブラウザの `localStorage` にだけ残ります。

1. **対応プロトコルとモデル取得**
   - **OpenAI 互換**・**DeepSeek**・**Google Gemini**・**Anthropic Claude** の形式と主要プリセットを内蔵。
   - 「一覧取得」では実際に返されたモデル ID のみを表示し、一覧 API がない先でもモデル名を手入力して接続テストできます。

2. **設定（青い点）と会話ごとのメンバー管理**
   - **会話ごとの設定と一括適用**：青い点または左メニューの「設定」は、標準では開いている AI 会話だけに保存されます。他の AI 会話にも揃えたいときは画面下の「全 AI 会話に適用」で反映できます。
   - **メンバー追加・編集・削除**：左サイドバーの「メンバー追加」や各メンバーの「···」（長押し・右クリック）から、この会話へのメンバー追加・編集・削除（必要なときだけ全会話へ同期）、4 名の初期設定入力や個別モデル・キー設定が行えます。
   - **返信バランスと時刻**：追い返信のオン／オフと確率（`0%–100%`）、返信文量（**短め** / **ふつう** / **くわしく**、くわしく時は `40–2000` 文字の上限指定可）、出力言語（`自動` / `简体中文` / `繁體中文` / `English` / `日本語`）、Temperature、**Web 検索**と**深い思考**（`<think>` ブロックは画面に出さずトークン集計のみ反映）の切替に対応。時刻は「現在時刻」か構造化 `set_send_time` から選べ、現在のオンライン／通話中／ミュート／オフライン状態もそのままモデル側へ共有されます。

3. **フリートーク・使用量モニター・メインへ複製**
   - **黄色い点** でメンバー同士の自動会話（`2–20秒` 固定間隔、または `5秒〜30分` ランダム待機の「寄り添いモード」＋ランダム状態変化）を起動・停止できます。
   - 左メニュー内に **API 使用量モニター**（今セッションと累計の実測トークン表示）、**通常会話へコピー**、**メイン画面へ戻る** をまとめています。

---

## 3. クライアント配布・UI テンプレート・ステージ画面

1. **ソフトウェアダウンロードページ（`/downloads` / `?view=downloads` / `#downloads`）**
   - GitHub Actions（`.github/workflows/sync-software-release.yml` と `scripts/sync-software-release.mjs`）が `esahhk/nightcord-software` の Release メタデータだけを `public/app/version.json`・`public/app/update.json`・`public/app/releases/catalog.json` へ自動同期します。過去のリリース情報も残しつつ、大きいインストーラ本体を Git や Pages の配信物に入れない構成です（Cloudflare Pages の 25 MiB 制限回避）。
   - アクセス端末の OS（`Android` / `Windows` / `macOS` / `Linux` / `iOS`）を自動判別し、通常は `https://download.esahhk.xyz/app/releases/{version}/{filename}`、必要時はワンクリックで GitHub Releases 予備リンクへ切り替えられ、`SHA-256` のコピーも可能です。

2. **オープンソース UI テンプレート（`#template` / `?view=template` / `/template`）**
   - 画面シェルだけを別プロジェクトに流用したい場合に、デスクトップ／モバイル幅プレビュー、カラーコードのワンクリックコピー、**React + Tailwind (`NightcordTemplate.tsx`)**、単一 **HTML (`nightcord-ui-template.html`)**、**`SKILL.md`** を書き出せます。

3. **Nightcord ステージ画面（`#stage` / `?view=stage` / `/stage`）**
   - 左メニューから開ける閲覧ページで、`colors` と `colorslist2` の2テーマを切り替えられます。

---

## 4. アクセス集計・`/admin` ページ・エラー診断

メイン画面の見た目に触れず、**Cloudflare Pages + Pages Functions + Cloudflare D1** で来訪総数だけを数えています。

- `src/utils/analyticsCount.ts`：管理ページ以外のオンライン HTTP(S) 画面を開いた際、`navigator.sendBeacon('/api/hit', '')` を優先送信し、使えない環境では `GET /api/hit` にフォールバックします。
- `functions/api/hit.js`：`POST` / `GET` / `HEAD` / `OPTIONS` に対応し、D1 バインディング `DB` で `UPDATE site_stats SET total = total + 1 WHERE id = 1` を実行（成功時 `200` / `204`、CORS と `Alt-Svc: clear` 付与、未設定時は `500`）。
- `functions/api/count.js`：`SELECT total FROM site_stats WHERE id = 1` を返します。
- `public/admin/index.html`：独立した静的管理ページ（古い WebView 向け ES5 記法）。総訪問数と更新履歴、API キー類を伏せ字にしたエラー診断モーダルを表示します。
- `migrations/0001_create_site_stats.sql`・`wrangler.jsonc`：テーブル初期化 SQL と `DB -> nightcord-db` のバインディング設定。本番ビルドは `npm run build`、出力先 `dist`。

---

## 5. ローカル開発とテスト

```bash
npm install
npm run dev      # ローカル開発サーバー起動（ポート 3000・メモリ上で /api/hit /api/count /version.json を模擬）
npm run build    # ./dist へ本番ビルド（target: es2015 / chrome74）
npm run lint     # TypeScript 型チェック（tsc --noEmit）
npm run test:api # /api/hit と /api/count の疎通テスト
npx tsx --test src/utils/nightcordState.test.ts src/utils/softwareDownloads.test.ts src/utils/aiClient.test.ts src/utils/errorDiagnostics.test.ts scripts/sync-software-release.test.mjs
```

> 補足：`vite dev` 上の `/api/count` はセッションごとのメモリ模擬値です。実データベースの数値は Cloudflare Pages ＋ D1 へデプロイした環境でのみ動作します。AI モードで使う外部 API はブラウザからの CORS リクエストが許可されている必要があります。

---

## 6. 二次創作に関する注意・ライセンス・リンク

- **二次創作について**：非営利の個人制作による二次創作 Web アプリです。公式とは一切関係ありません。
- **原作の権利**：「25時、ナイトコードで。」（Nightcord）およびキャラクター・名称・ビジュアル原案の著作権・知的財産権は **SEGA** ならびに原著作権者に帰属します。
- **ライセンス**：リポジトリ内のオリジナルソースコード・UI テンプレート・スタイルガイドは **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)** で公開しています。

リンク：

- 個人サイト：[https://esahhk.xyz](https://esahhk.xyz)
- GitHub：[https://github.com/esahhk/nightcord_fan](https://github.com/esahhk/nightcord_fan)
- Bilibili：[https://space.bilibili.com/2058030122](https://space.bilibili.com/2058030122)
- 動画チュートリアル（Bilibili）：[https://www.bilibili.com/video/BV1EgyWzfEtm](https://www.bilibili.com/video/BV1EgyWzfEtm)
- 動画チュートリアル（YouTube）：[https://www.youtube.com/watch?v=-9kCDzlmh4s](https://www.youtube.com/watch?v=-9kCDzlmh4s)
- 連絡先：[esahhk@outlook.com](mailto:esahhk@outlook.com)
