# TimeTree（custom.timetree）— 非公式 TimeTree-MCP

非公式MCPサーバー [ODU33104/TimeTree-MCP](https://github.com/ODU33104/TimeTree-MCP) で TimeTree カレンダーを読み取るための Muse カスタムコネクタ。読み取り中心の運用を前提とする。

> **警告：非公式。** TimeTree, Inc. 非公認で、TimeTree Webアプリの未文書化エンドポイントを使用する。仕様変更でいつでも動かなくなる可能性がある。利用は人間らしい頻度に留める。

## 導入場所

| 項目 | パス / 値 |
|---|---|
| コネクタディレクトリ | `~/workspace/custom-connectors/custom.timetree/` |
| リポジトリ（clone） | `__REPO_PATH__` |
| 実行ファイル | `__REPO_PATH__/dist/index.js`（ビルド済み） |
| セッション | `~/.config/timetree-mcp/session.json`（mode 600、セッションCookieのみ。パスワードは保存しない） |
| 要件 | Node.js 22+ |

`session.json` は秘密情報として扱い、共有・コミット・外部送信しない。

## 起動方法（MCP stdio）

```bash
TIMETREE_READ_ONLY=true node __REPO_PATH__/dist/index.js
```

- MCPサーバー名 `timetree-mcp`、stdio トランスポート。
- ログイン済みなら環境変数（メール／パスワード）は不要。保存済みセッションで起動する。
- セッション失効時は再ログインする（下記）。

## ログイン・再ログイン

通常（ブラウザを開ける環境）:

```bash
cd __REPO_PATH__ && node dist/index.js login
```

VM・クラウド等でログイン画面（127.0.0.1）をスマホ／PCから開けない場合（リモートログイン）:

1. `node dist/index.js login --remote-init` で単体HTMLログイン画面を生成する。
2. そのHTMLをHTTPSで開ける場所（例: Cloudflare Pages）に置き、ユーザーがスマホ／PCで開いてメール／パスワードを入力する。ファイルとして開くとWebCryptoが使えず暗号化できないため、必ずHTTPSで開く。
3. 画面に表示される暗号化コードだけをユーザーが貼り返す（平文パスワードは流れない。コードは30分で失効、失効したら再生成して再デプロイ）。
4. `node dist/index.js login --remote-complete` にコードを標準入力で渡す。成功するとセッションCookieだけが保存される。

## 運用ルール（読み取り中心）

- **既定は `TIMETREE_READ_ONLY=true` で起動する。** 予定の確認・要約・空き時間・競合チェックなど読み取り用途に使う。
- 書き込み（イベント作成・更新・削除、メモ、コメント等）は、ユーザーが明示的に依頼し内容を確認したときのみ、読み取り専用を外して実行する。書き込みはカレンダー共有メンバー全員に見える。
- 取得は必要最小限に留める（期間・件数を絞る）。まず `list_calendars` で `calendar_id` を得てから他ツールを使う。
- 時刻は入力がUnixミリ秒（`get_events` は `start_after` / `start_before`）、出力がISO 8601（UTC）。
- 定期確認で接続に失敗した場合は、静かにせず失敗をユーザーに伝える。

### 読み取り専用モードで使える主なツール

`check_connection`、`list_calendars`、`get_current_user`、`get_events`、`search_events_across_calendars`、`find_available_slots`、`detect_event_conflicts`、`get_updated_events`、`list_memos`、`list_event_comments`、`get_calendar_labels`、`get_calendar_members`、`get_holidays`、`get_recent_activity`

## 動作確認

導入後は必ず次を確認する:

1. `muse.connector_search` で「TimeTree」が見つかる（見つからなければ `connector.yaml` の配置漏れ）。
2. 読み取り専用で起動し `check_connection` → `list_calendars` が成功する。
3. 直近の予定を1回読める。

手順の全体はリポジトリの `docs/muse-setup.md` を参照。
