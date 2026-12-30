<p align="center">
  <img src="docs/assets/icon.svg" alt="" width="96" height="96">
</p>

<h1 align="center">TimeTree MCP</h1>

<p align="center">
  Claude、Codex、Cursor などの MCP クライアントから TimeTree カレンダーと会話できます。
</p>

<p align="center">
  <a href="https://github.com/ODU33104/TimeTree-MCP/releases"><img src="https://img.shields.io/github/v/release/ODU33104/TimeTree-MCP?label=release" alt="最新リリース"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-Hant.md">繁體中文</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.zh-Hans.md">简体中文</a> · <a href="README.it.md">Italiano</a> · <a href="README.th.md">ไทย</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.ms.md">Bahasa Melayu</a>
</p>

> [!NOTE]
> 個人利用向けの非公式プロジェクトです。TimeTree, Inc. とは無関係で、TimeTree の承認やサポートも受けていません。TimeTree Web アプリの非公開エンドポイントを使うため、いつでも動作が変わる可能性があります。詳細は [DISCLAIMER.md](DISCLAIMER.md) を参照してください。
>
> これは [ehs208/TimeTree-MCP](https://github.com/ehs208/TimeTree-MCP)（MIT）の独立したフォークで、ここで管理しています。TimeTree のパスワードを AI のチャットに貼り付けないでください。MCP クライアントの環境設定にだけ入力します。

AI アシスタントに次のように聞くだけです。

- 「今週の家族カレンダーをまとめて。予定の重なりはある？」
- 「最後に歯医者に行ったのはいつ？」
- 「土曜の 19 時に家族カレンダーへ夕食の予定を追加して。」
- 「この旅行プランを予定と持ち物メモにして。」
- 「今日カレンダーを変更したのは誰？何を変えた？」

<p align="center">
  <img src="docs/assets/demo-ja.gif" alt="Claude Desktop が TimeTree カレンダーの1週間の予定をまとめて重なりを指摘し、予定の移動と追加を行う例" width="760">
</p>

## できること

- **カレンダーを読む。** 日付、キーワード、ラベルで予定を絞り込み、繰り返し予定は実際の日付に展開します。
- **複数のカレンダーをまたいで見る。** 最大5つのカレンダーを一度に検索し、空き時間を探し、重なっている予定を見つけます。この3つのツールは読み取り専用です。
- **コメントの画像を読む。** 無料会員が投稿した画像も含め、予定のコメントに添付された画像を AI クライアントに渡せます。
- **頼めば変更する。** 予定、メモ、コメントの作成、更新、コピー、削除と、ラベル名や色の変更ができます。繰り返し予定は1回分だけ、またはその回以降をまとめて変更・削除できます。
- **バーチャルメンバーを管理する。** 子どもやペットなど TimeTree アカウントのないメンバーを追加、変更、削除できます。
- **変更を把握する。** ある時点以降に変わった予定と、最近だれが何を変えたかを確認できます。
- **文脈がわかる。** カレンダーのメンバーと国ごとの祝日を取得します。
- **自分のパソコンで動く。** メールアドレスとパスワードは TimeTree にだけ送信し、セッションはメモリにだけ保持します。

## 対応範囲と制限

- **v0.9.0 のツールは33個。** [ツール](#ツール)を参照してください。メモと予定のチェックリスト項目は読み書きできますが、項目を1つずつ完了にするツールはありません。参加状況の項目は RSVP 操作としては公開していません。
- **読み取り専用モード。** stdio では既定で書き込みツールも使えます。読み取り専用ツールだけを一覧に出して許可するには、Claude Desktop 拡張機能では設定の「読み取り専用で使う (Read-only mode)」にチェックを入れ、git clone では MCP の `env` に `TIMETREE_READ_ONLY=true` を設定します。
- **ローカル専用。** サーバーは自分のパソコン上で stdio 経由で動きます。ホスト型やリモートのサービスはなく、このリポジトリにあるリモート接続用のコードはサーバーを持たないセキュリティ規則の集まりです。ChatGPT モバイルアプリからの接続は試していません。
- **未対応。** 写真・ファイルのアップロード、アルバム、RSVP、プレミアム添付、カレンダーの双方向同期。
- **未検証。** 自動テスト以外のタイムゾーンや夏時間の端ケース、およびすべての TimeTree アプリ機能。互換性は TimeTree の非公開エンドポイントと MCP クライアントに依存します。
- **言語。** 英語・日本語・韓国語は詳細版です。その他10言語は短い導入用の要約です。

開発中の `main` は41ツールです（カレンダーの変更を伴わない接続操作など、制限モードで許可するものは24）。v0.9.0 のリリースタグは従来の33ツールのままです。TimeTree・Googleの比較プレビュー、ICS書き出し、ローカルGoogle OAuth認証と読み取りを追加しました。繰り返し・終日予定は不正確な変換を避けるため書き出しを中止します。実際の同期書き込みと定期同期は未完成です。詳細は [Calendar Bridge](docs/CALENDAR-BRIDGE.md) を参照してください。

## インストール

### Claude Desktop（macOS、Windows）: ワンクリック拡張機能

1. [最新リリース](https://github.com/ODU33104/TimeTree-MCP/releases)から `timetree-mcp-<バージョン>.mcpb` をダウンロードします。
2. ファイルを開きます。Claude Desktop にインストール画面が表示されます。
3. TimeTree のメールアドレスとパスワードを入力し、拡張機能を有効にします。

Git や Node.js のインストール、設定ファイルの編集は不要です。macOS と Windows の Claude Desktop に含まれる Node.js で動作します。

### Claude Code（clone 不要）

Node.js 22 以上と Git が必要です。GitHub のリリースタグ `v0.9.0` から直接インストールします。

```bash
claude mcp add --scope user timetree -e TIMETREE_EMAIL=your-email@example.com -e TIMETREE_PASSWORD=your-password -e TIMETREE_INSTALL_SOURCE=npx -- npx -y github:ODU33104/TimeTree-MCP#v0.9.0
```

初回起動はサーバーのビルドで数分かかることがあるため、Claude Code の起動時に `MCP_TIMEOUT`（ミリ秒）を長めに設定してください。このコマンドではパスワードが Claude の設定ファイルに平文で残ります。残さない方法と、Windows PowerShell・macOS/Linux 用のコマンド: [docs/MCP_CLIENTS.md](docs/MCP_CLIENTS.md)

### Claude Code、Codex、Cursor などのクライアント

Node.js 22 以上と Git が必要です。

**コーディングエージェントに任せる。** Claude Code、Codex などのエージェントに次の内容を貼り付けます。

> Clone `https://github.com/ODU33104/TimeTree-MCP`, enter the cloned directory, run `npm ci && npm run build`, then configure my MCP client with a server named `timetree` that runs `node /absolute/path/to/TimeTree-MCP/dist/index.js` (use the real cloned path). Store `TIMETREE_EMAIL` and `TIMETREE_PASSWORD` only in the MCP client environment configuration, and never hardcode or print secrets.

**インストーラーを実行する。** clone とビルドを行い、クライアントごとの設定例を表示します。

```bash
curl -fsSL https://raw.githubusercontent.com/ODU33104/TimeTree-MCP/main/TimeTree-MCP-install.sh | bash
```

<details>
<summary>手動インストール</summary>

```bash
git clone https://github.com/ODU33104/TimeTree-MCP.git
cd TimeTree-MCP
npm ci
npm run build
```

まずブラウザで一度だけログインします（Google カレンダーの OAuth のような流れです）。保存されるのはセッション Cookie だけ（`~/.config/timetree-mcp/session.json`、権限 600）で、パスワードは保存されません。

```bash
node dist/index.js login
```

サーバーが VM やクラウドなど、ブラウザで開けない場所にある場合はリモートログインを使います。`login --remote-init` が単体で動くログイン画面（HTML ファイル、通信なし）を生成するので、それをスマホや PC で開いて入力すると暗号化されたコードが表示されます。そのコードだけを貼り返し、`login --remote-complete`（コードを標準入力へ）で完了します。パスワードが平文で送られることはなく、コードは30分で失効します。

次に MCP クライアントへサーバーを追加します。設定にメールアドレスやパスワードは不要です。macOS の Claude Desktop の例です（`~/Library/Application Support/Claude/claude_desktop_config.json`）。

```json
{
  "mcpServers": {
    "timetree": {
      "command": "node",
      "args": ["/absolute/path/to/TimeTree-MCP/dist/index.js"]
    }
  }
}
```

GUI クライアントが `node` を見つけられない場合は、`command -v node` で表示される絶対パスを `command` に指定します。

</details>

クライアントごとの設定（Claude Code、Codex、Cursor、Windsurf、VS Code、Antigravity など）: [docs/MCP_CLIENTS.md](docs/MCP_CLIENTS.md)

Muse（Meta のパーソナルエージェント）へ入れる場合は [docs/muse-setup.md](docs/muse-setup.md) を最後まで実行してください。コネクタ登録（`node scripts/setup-muse-connector.mjs`）まで含みます。clone しただけではコネクタは登録されず、定期確認が静かに失敗します。別の人に紹介するときは、リモートログインが入っているブランチ／リリースの URL を渡してください。入っていないブランチだと、スマホの人が開けないログイン画面で詰まります。

このプロジェクトは npm で公開していません。GitHub リリースか、このリポジトリの clone からインストールします。サーバーは TimeTree のパスワードを扱うため、スクリプトは実行前に必ず内容を読んでください。

## 更新

新しいバージョンが出ると、サーバーがツールの応答に一度だけお知らせを追加し、アシスタントから伝えられるようにします。無効にするには MCP の `env` に `TIMETREE_UPDATE_CHECK=false` を設定します。

- **Claude Desktop 拡張機能:** [最新リリース](https://github.com/ODU33104/TimeTree-MCP/releases)から新しい `.mcpb` をダウンロードして開きます。
- **Git clone:** インストールフォルダで `git pull origin main && npm ci && npm run build` を実行し、MCP クライアントを再起動します。

詳しい手順: [docs/UPDATING.md](docs/UPDATING.md)。変更履歴: [CHANGELOG.md](CHANGELOG.md)。

## ツール

| 分類 | ツール |
|---|---|
| カレンダー | `list_calendars`, `create_calendar`, `get_current_user` |
| 予定 | `get_events`, `get_updated_events`, `create_event`, `update_event`, `delete_event`, `copy_event` |
| 複数カレンダー読み取り | `search_events_across_calendars`, `find_available_slots`, `detect_event_conflicts`（読み取り専用） |
| Calendar Bridge（mainのみ、試験的） | `preview_calendar_bridge`, `preview_google_calendar_bridge`, `export_calendar_bridge_ics`（読み取り専用） |
| Googleカレンダー（mainのみ、試験的） | `connect_google_calendar`, `google_connection_status`, `list_google_calendars`, `get_google_calendar_events`, `disconnect_google_calendar`（予定の書き込みなし） |
| 繰り返し予定 | `update_event_occurrence`, `delete_event_occurrence` |
| メモ | `list_memos`, `create_memo`, `update_memo`, `delete_memo` |
| コメント | `list_event_comments`, `get_event_comment_image`, `add_event_comment`, `update_event_comment`, `delete_event_comment` |
| ラベルとメンバー | `get_calendar_labels`, `update_calendar_labels`, `get_calendar_members`, `get_calendar_virtual_members`, `create_virtual_member`, `update_virtual_member`, `delete_virtual_member` |
| 診断 | `check_connection`（読み取り専用） |
| その他 | `get_holidays`, `get_recent_activity` |

`create_calendar` は名前（1〜20文字）と用途の明示を必須とします。メンバー招待は行わず、タイムアウト・サーバーエラーでは再試行しません。
作成後の応答を検証できない場合は、再実行前に既存のカレンダーを確認してください。

`list_event_comments` は添付画像の情報も返します。`get_event_comment_image` で1枚ずつ取得し、stdio 経由で MCP 標準の画像データとして返します。クライアント側がツールの画像応答に対応している必要があります。JPEG・PNG・GIF・WebP、最大 5 MiB に対応し、画像はメモリにだけ保持してディスクには保存しません。予定に直接添付されたプレミアムのファイルと画像のアップロードは対象外です。

パラメータと使用例: [COMMANDS.md](COMMANDS.md)

## Googleカレンダー接続（開発中のmainのみ）

ローカルのMCPサーバー環境変数 `GOOGLE_OAUTH_CLIENT_ID` に、自分で作成したGoogle Cloudの **デスクトップアプリ用OAuthクライアントID** を設定します。Google Calendar APIと同意画面の設定も必要です。必要な場合は `GOOGLE_OAUTH_CLIENT_SECRET` も環境変数に設定します。認証コードやコールバックURLをAIチャットに貼り付けないでください。

`connect_google_calendar` で取得したURLを、**MCPサーバーが動く同じ端末のブラウザ**で開きます。認証受付は127.0.0.1だけ、期限は5分です。アクセストークン・更新トークンはプロセスのメモリにのみ保存し、終了時に消えます。認証後は `list_google_calendars` と `preview_google_calendar_bridge` で読み取り・比較を行えます。

この実装はChatGPTモバイルなどのリモート接続用認証ではありません。Googleへの予定書き込み・定期同期・トークンの永続保存は未対応です。MCP Apps非対応のClaude・Gemini等でも、MCPツール自体はJSON/テキストで利用する設計です。

## GitHub Actionsなしのローカル検証

`npm ci && npm run typecheck && npm test && npm run build` をローカルのNode.js環境で実行します。無料枠の消費を避けるため、GitHub Actionsの3ワークフローはリポジトリから削除しました。

## プライバシーとセキュリティ

- メールアドレスとパスワードは MCP クライアントの設定、または Claude Desktop 拡張機能の設定にだけ保存され、TimeTree にだけ送信されます。
- セッション Cookie と CSRF トークンはメモリにだけ保持し、ディスクには書き込みません。
- ログではパスワード、Cookie、トークンをマスクします。
- 起動時に新しいバージョンを確認するため GitHub に 1 回リクエストを送ります。認証情報やカレンダーデータは送信しません。

## トラブルシューティング

**原因がわからない**: AI アシスタントに `check_connection` の実行を頼んでください。ログインできるか、サーバーのバージョン、更新の有無、読み取り専用かどうかを調べ、次にすることを伝えます。ツールが失敗したときの応答は、`[AUTH_FAILED]` や `[NETWORK]` などの分類コードで始まり、続けて次にすることが書かれます。

**一覧の項目が一部足りない**: TimeTree の応答の一部が想定外の形式でも、一覧は残りの正しい項目を返し、除外した件数を `skipped_items` で知らせます。

**"Missing required environment variables"**: MCP 設定に `TIMETREE_EMAIL` と `TIMETREE_PASSWORD` を設定します。Claude Desktop 拡張機能の場合は、設定を開いて入力し直します。

**ログインに失敗する**: 同じメールアドレスとパスワードで TimeTree Web アプリにログインできるか確認します。このサーバーはメールアドレスとパスワードでのログインのみ対応しています。

**カレンダーや予定が表示されない**: アカウントにカレンダーがあるか確認し、クライアントの MCP ログを見てください。TimeTree の Web API が変わった可能性があるため、[Issue](https://github.com/ODU33104/TimeTree-MCP/issues) で知らせてください。

質問や不具合の報告は [GitHub Issues](https://github.com/ODU33104/TimeTree-MCP/issues) で受け付けています。

## 仕組み

サーバーはメールアドレスとパスワードで TimeTree Web アプリにログインし、Web アプリと同じエンドポイントを呼び出します。セッションが切れると再ログインし、リクエストは毎秒 10 回までに制限して HTTP 429 では再試行します。予定の多いカレンダーもすべてのページを読み込みます。

書き込みリクエストには CSRF トークンが必要で、サーバーがログイン後に TimeTree の Web ページから取得します。

## コントリビュート

Issue と Pull Request を歓迎します。[CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。

## クレジット

このプロジェクトは [ehs208/TimeTree-MCP](https://github.com/ehs208/TimeTree-MCP) のフォークです。upstream のコントリビューターの皆さんに感謝します。

<a href="https://github.com/ehs208/TimeTree-MCP/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ehs208/TimeTree-MCP" alt="upstream contributors">
</a>

[@eoleedi](https://github.com/eoleedi) による [TimeTree-Exporter](https://github.com/eoleedi/TimeTree-Exporter) の API に関する知見を参考にしています。

## ライセンス

MIT。[LICENSE](LICENSE) を参照してください。TimeTree, Inc. とは関係ありません。[DISCLAIMER.md](DISCLAIMER.md) を参照してください。
