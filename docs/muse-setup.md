# Muse への導入手順（TimeTree-MCP）

Muse（Meta のパーソナルエージェント）に TimeTree-MCP を入れ、定期確認まで動く状態にするための手順です。エンジニアでない人に紹介する場合も、相手の Muse がこの手順を最後まで実行できることを前提にしています。

> **紹介する人へ:** リモートログイン（スマホでログインできる仕組み）が入っているブランチ／リリースの URL を渡してください。入っていないブランチのトップ URL を渡すと、相手がログイン画面（127.0.0.1）をスマホから開けずに詰まります。マージ済みならリポジトリのトップ URL で問題ありません。未マージの間は、ブランチ URL（例: `https://github.com/ODU33104/TimeTree-MCP/tree/feat/remote-login`）を渡し、「このブランチで入れて」と伝えてください。

## 全体の流れ

1. clone → build
2. ログイン（セッション保存。パスワードは保存しない）
3. Muse コネクタ登録（`connector.yaml` + `CONNECTOR.md` の配置）← **ここを飛ばすと定期確認が失敗します**
4. コネクタ検索で見つかることの確認
5. 読み取りテスト
6. （任意）定期確認のスケジュール作成

## 1. clone → build

Muse のワークスペース内のコネクタ用ディレクトリに置くのが推奨です。

```bash
mkdir -p ~/workspace/custom-connectors/custom.timetree
cd ~/workspace/custom-connectors/custom.timetree
git clone https://github.com/ODU33104/TimeTree-MCP.git
cd TimeTree-MCP
# リモートログインが未マージの間はブランチを切り替える
git checkout feat/remote-login
npm ci
npm run build
```

Node.js 22 以上が必要です。

## 2. ログイン

ブラウザを開ける環境なら:

```bash
node dist/index.js login
```

Muse の VM のようにログイン画面（127.0.0.1）をユーザーのスマホ／PCから開けない環境では、リモートログインを使います。

1. `node dist/index.js login --remote-init` で単体 HTML ログイン画面を生成する。
2. その HTML を HTTPS で開ける場所（例: Cloudflare Pages）に置く。**ファイルとして開くと WebCrypto が使えず暗号化できない**ため、必ず HTTPS で開く。
3. ユーザーがスマホ／PCで開いてメール／パスワードを入力すると、暗号化コードが表示される。平文パスワードは流れない。コードは30分で失効するので、失効したら再生成して再デプロイする（同じ URL が使える）。
4. ユーザーが貼り返したコードを標準入力で渡す:

```bash
node dist/index.js login --remote-complete
```

成功するとセッション Cookie だけが `~/.config/timetree-mcp/session.json`（権限600）に保存され、以後は環境変数なしで起動できます。パスワードは保存されません。

## 3. Muse コネクタ登録（必須）

Muse は `~/workspace/custom-connectors/custom.<provider>/` にある `connector.yaml`（登録情報）と `CONNECTOR.md`（使い方）でコネクタを発見します。**この2ファイルがないとコネクタ検索で見つからず、定期確認などの自動実行が「確認できない」として静かに失敗します。** clone しただけでは登録されません。

同梱のセットアップスクリプトで配置できます（冪等。既存ファイルがテンプレートと異なる場合は上書きせず `--force` を要求します）:

```bash
node scripts/setup-muse-connector.mjs
```

配置先を変える場合:

```bash
node scripts/setup-muse-connector.mjs --dir ~/workspace/custom-connectors/custom.timetree
```

手動で配置する場合は `templates/muse/connector.yaml` と `templates/muse/CONNECTOR.md` をコネクタディレクトリへコピーし、CONNECTOR.md 内の `__REPO_PATH__` を clone 先の絶対パスに置き換えてください。

## 4. コネクタ検索で見つかることの確認

Muse の `muse.connector_search` で「TimeTree」を検索し、`custom.timetree` が返ることを確認します。返らなければ `connector.yaml` の配置漏れ・置き場所違いです。ここを確認せずに「導入完了」と言わないでください。

## 5. 読み取りテスト

読み取り専用で起動し、実アカウントで1回読めることを確認します。

```bash
TIMETREE_READ_ONLY=true node dist/index.js
```

MCP 経由で `check_connection` → `list_calendars` → 直近の `get_events`（`start_after` / `start_before` は Unix ミリ秒）が成功すれば完了です。

既定は読み取り専用です。予定の作成・変更・削除などの書き込みは、ユーザーが明示的に依頼し内容を確認したときだけ、読み取り専用を外して実行してください。

## 6. 定期確認を作る場合

朝・昼・夕などに確認させる場合は、スケジュール（cron）の本文に次を具体的に書いてください。曖昧な本文だと、実行側が確認方法を確立できず静かに失敗することがあります。

- コネクタ文書のパス（`~/workspace/custom-connectors/custom.timetree/CONNECTOR.md`）
- 起動コマンド（`TIMETREE_READ_ONLY=true node <repo>/dist/index.js`、stdio）
- 対象カレンダー名（例: 家族、ひのきしん関係）と、登録者で絞る場合はその条件（登録者名が取得できない場合は対象カレンダーの直近予定で判断し、その旨を添える）
- 対象期間（例: 今日から3日以内）
- 大切なことだけ伝える／何もなければ静かにする
- **接続に失敗した場合は静かにせず、失敗をユーザーに伝える**

本文例:

```text
TimeTreeを確認し、大切なことだけユーザーに短く伝える。何もなければ何も送らない。
- コネクタ文書 ~/workspace/custom-connectors/custom.timetree/CONNECTOR.md を読む。セッション保存済みで環境変数なしに起動できる。TIMETREE_READ_ONLY=true node ~/workspace/custom-connectors/custom.timetree/TimeTree-MCP/dist/index.js をstdioで起動する。
- list_calendars で対象カレンダーのcalendar_idを得て、get_events（start_after/start_before、Unixミリ秒）で今日から3日以内の予定を確認する。
- ユーザー本人が登録した大切そうな予定を優先する。登録者名が取得できない場合は対象カレンダーの直近予定で判断し、その旨を添える。
- 接続に失敗した場合は、失敗したことをユーザーに伝える（静かにしない）。
```

スケジュール作成後は、最初の実行結果が実際にユーザーへ届くかまで確認してください。「実行が成功した」だけでは届いたことになりません。
