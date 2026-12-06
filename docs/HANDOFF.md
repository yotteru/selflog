# HANDOFF: 残量アプリ（selflog）の開発（2026-11-29）

## 現在地（1行）
v1.1 のあとの細かい直し（今日の目安・お金の枠・名前で調べるの出どころ・記録一覧の月日など）まで main に反映済み（12/4 にホームを栄養の円とお金の棒に、12/5 に円は時計回りに減る・割合なし・iPad 横向きで2列・大きな円の目安の一言なし・調べるは栄養成分のページ優先、12/6 に週・月のお金を日めくりのマスに）。流れは `docs/WORKLOG.md`。

## 決定事項
- 仕様の正本は `docs/CLAUDE_CODE_INSTRUCTIONS.md`（§5.5 が今の画面と動き、§5.6 がやめたこと（戻さない）、§3.3・§6 に今の形、§10 が決めたことと理由）。作業前に §5.5・§5.6 と `docs/WORKLOG.md` の新しい分を読む。手順と確認は `docs/setup-*.md`。入口は `README.md` — 理由: 役割を分けて重複させない。
- セキュリティ・個人情報は `CLAUDE.md` が最優先。秘密の値と個人情報をリポジトリ・コミット・チャットに入れない。作者メールは `208667756+yotteru@users.noreply.github.com` だけ — 理由: リポジトリが公開。
- Supabase は shiori と同じプロジェクト。DB は `zanryo` / `zanryo_private` スキーマ、関数は `zanryo-*`、シークレットは `ZANRYO_*` — 理由: 無料枠のプロジェクト数の上限。
- DB の変更は `supabase/sql/` に番号を足した新しいファイル（次は `08_...sql`）で作り、利用者が SQL Editor で流す。流済みのファイルは書き換えない。各ファイルの先頭に二重実行の確認を入れる。`supabase db push` は使わない — 理由: shiori のマイグレーション履歴と混ざる。
- 新しい関数は作ると誰でも実行できるので、ファイルの最後で `revoke` / `grant` を書く。書き込みは security definer の RPC、テーブルは RLS で本人だけ — 理由: 見えないことに頼らない。
- アプリは、新しい SQL を流す前の DB でも動くようにする（無い列・関数はエラーにせず機能を隠す） — 理由: 反映（push）と SQL の実行の順番がずれるため。
- Gemini は無料枠だけ（課金を有効にしない）。写真と名前で調べるの読み取りは `gemini-flash-lite-latest`。名前で調べるの Web 検索は Tavily（無料プラン、シークレット `ZANRYO_TAVILY_API_KEY`） — 理由: Gemini 2.5 がこのプロジェクトで使えなくなり、Gemini 3 以降の検索つきは課金が要る（12/3）。
- 画面の原則（利用者の希望）：ゲージは満タンから減る、ホーム・記録一覧・期間はページがスクロールしない、下のタブは固定、よく押すものは画面の下、ホームは見るだけ、左右スワイプで日付・期間を移動、週は月曜はじまり、週・月の目標は記録の有無にかかわらず日数分（必ず記録する前提）。
- 利用者は「反映任せる」と言っている：その会話の作業ブランチと `main` の両方に push してよい（2026-11-25 に改めて「今後もプッシュしていい」と確認済み）（main への push で GitHub Pages に自動で置かれ、iPhone のアプリも自動で入れ替わる）。PR は作らない。
- 説明は日本語で、とても分かりやすく短く。途中経過の一言も日本語（利用者の希望。`CLAUDE.md` にも書いた）。`.claude/settings.json` の UserPromptSubmit フックが、毎回のメッセージに日本語の決まりを足す（12/3〜）。
- 作業のたびに `docs/WORKLOG.md` に書き足す（変えたこと・理由・試してやめたこと・利用者がやること）。作業を5回ほど続けたら、また会話の始めに整合性を確かめて結果を同じファイルに書く（利用者の希望）。
- お金は枠に分ける：食費（key money、平日1,000・休日2,000）・交際費（1か月1万）・買い物（1か月2万）。単位が円のターゲットはどれもお金として扱う。

## 未決事項
- 11/24 までの流れを `docs/WORKLOG.md` に書き足すか（提案済み・利用者の返事待ち。今は仕様 §10 とコミットの記録で追える）。
- ウィジェット（Scriptable `widget/zanryo.js`）の見た目の作り直し：利用者が保留中。言われるまで触らない。
- `docs/CLAUDE_CODE_INSTRUCTIONS.md` §10 の未決2件（円形の初期項目、記録直後の強制更新）は、ウィジェットの作り直しのときに決める。

## 次のアクション
1. 12/6 のホームの週・月のお金（日めくりのマス・ペースより X 余裕・日・週・月の順）が実機でどうか聞く。
1. 利用者に、Edge Function `zanryo-estimate-nutrition` を貼り直してもらい（12/5 の検索の変更）、「調べる」で栄養成分のページが出典に出るか聞く。12/5 の直し（円が時計回りに減る・割合なし・お金の目安は縦線・iPad 横向きで2列）が iPad と iPhone でどうか聞く（iPad で見切れたのが縦向きか横向きかも）。ホームの新しい形（栄養の円＋お金の棒、12/4）を使ってみてどうかを聞く（「使わないと分からない」とのこと）。あわせて 12/3 のホームの円（円1）・期間の棒グラフと、12/2 の直し（入力欄の幅・グループのプルダウンと整理・あとからプリセットに・グループの折りたたみ）が実機でどうかを聞き、不具合があれば直す。＋の画面の「よく使う」（上位6つ）を残すかも聞く（私が足したもの）。
2. 利用者の次の要望に取りかかる。作業ごとに：`npx tsc -p .` と `npm test`（今 230 件）→ 画面の変更は下の「画面の確かめ方」で iPhone 16 の大きさで見る → 文書を直す（`CLAUDE.md`「記録と整合性」の6つ。コードと同じコミットに入れる）→ 下の秘密の確認 → 作者メールを確かめてコミット → 2つのブランチに push。
3. コミットする前の秘密の確認（何も出なければよい）：`git grep -nIE "AIza[0-9A-Za-z_-]{20,}|sb_secret_|gmail\.com" -- . ':!package-lock.json'`

## 画面の確かめ方（リポジトリには入れていない）
- `VITE_SUPABASE_URL=https://example.supabase.co VITE_SUPABASE_ANON_KEY=x npx vite build` → `npx vite preview --port 4173`。
- Playwright（入っているものを `require(<npm root -g>/playwright)` で読む）で、`https://example.supabase.co/**` を `route` で横取りして偽のデータを返す（`rpc/daily_summary`、`rpc/range_summary`、`rpc/day_info`、`/entries`、`/targets` など）。認証は localStorage の `zanryo-auth` に偽のセッションを入れる。画面は 393×852（iPhone 16）。
- 前の会話の確かめ用スクリプトは一時フォルダにあり、新しい会話には残らない。必要なら同じやり方で作り直す。

## 資産
- アプリ：`src/`（画面 `screens/`、部品 `components/`、ロジックとテスト `lib/`）。公開先 `https://yotteru.github.io/selflog/`。
- DB：`supabase/sql/00〜07, 10, 99`（一覧は `supabase/sql/README.md`。利用者は 07 まで流済み（07 は 12/2 に流し直し。WORKLOG 12/1））。テスト `supabase/tests/`（PGlite）。
- Edge Function：`supabase/functions/zanryo-estimate-nutrition/index.ts`、`zanryo-widget-summary/index.ts`（利用者がダッシュボードに貼って置く。変えたら貼り直しを頼む）。
- 文書：`README.md`、`CLAUDE.md`、`docs/`（仕様・各段階の手順・受け入れ基準・メールの非公開・作業ログ `WORKLOG.md`・この引き継ぎ）。

## 次セッションへの開始指示（コピペ用）
「selflog リポジトリの docs/HANDOFF.md と CLAUDE.md を読んで。着手前に不明点を全部質問して。なければ次のアクション1から開始して。説明は日本語で。」
