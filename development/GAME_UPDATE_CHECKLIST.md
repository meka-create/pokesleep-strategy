# ゲーム仕様変更の確認手順

導入時期と対応範囲は本人指示で決める。依頼時に発表・原典の版と適用日、変更前後の値・単位・対象を記入し、完了報告と引継ぎでも同じ表を更新する。まず原典の変更一覧と作業行を突き合わせる。全経路で同じ項目が未入力なら、横断試験だけでは発見できない。

- [実装索引](CODE_MAP.md)で呼出元を確認する。個体の追加・性能変更は[標準手順](POKEMON_ADDITION_STANDARD.md)の分類と[個体検証表](POKEMON_ADDITION_CHECKLIST.md)の独立検証・負荷確認を併用し、[原典記録](POKEMON_ADDITION_SOURCES.md)と[依頼文](POKEMON_ADDITION_PROMPT.md)を参照する。
- 複数分野にまたがる変更は該当行をすべて追う。未分類の仕様はこの入口表に新しい行を追加する。数値の正本は各実装と承認した根拠に置く。

## 変更分野から選ぶ

|変更の種類|正本のファイルと識別子|主な波及先|最初の試験|保護する例外|
|---|---|---|---|---|
|01 料理・倍率|[料理表](../app/e7-recipes-v122.js) `recipes`、[M1](../f4/f4-m1-lite-energy-v128.js) `recipeEnergy`|F3備蓄、F4再生、F5、代替料理、評価説明|[M1全件式](../tests/f4-m1-v128-lightweight-event-energy.test.cjs)・[独立値](../tests/v122-nuts-81-recipes-migration.test.cjs)|固定評価と育成上限を分ける。保存の `scoreModel` は読取・生成別に更新要否を判断|
|02 食材・認識・在庫|[マスター](../app/e7-master-v122.js) `ingredients`・`strength`、[E1](../app/e7-e1-core-v84.js) `cleanInventoryValues`|F3生産・備蓄、F4読取・時系列・名簿・予約、F1平均、U2、[特徴量](../app/e7-stock-features.json)、画像・SW|[横断](../tests/game-spec-consistency.test.cjs)・[準備画面](../tests/f3-prep-browser.test.cjs)・[認識](../tests/stock-recognition.test.cjs)|旧19種の欠落許可はナッツだけ。次の追加時は旧20種を別途判断。読取時無書込|
|03 種族・衣装|[F1合法性](../f1/f1-b-legal-build-v2.js) `ADDITIONAL_FAMILIES`、[簡易表](../app/e7-species-v59.js) `species`|進化、画像、表示数量、基礎率、名簿・資格|[形態](../tests/maintenance37.test.cjs)・[数量](../tests/e7-v79-ingredient-display.test.cjs)|初期固定原典、年度別名、特殊食材と未知枠を区別|
|04 個体・BOX|[U4](../app/U4_Box_Preview_20261109_v50_E7.html) `boxKeys`、[CSV](../app/e7-box-csv-v50.js) `fields`|設定・実保存、解放、リボン、ミント、台帳・復元|[CSV](../tests/e7-box-csv-v50.test.cjs)・[合法構成](../tests/f1-b-legal-build-v2.test.cjs)|辞書と合法な選択肢、外枠と種別上限、同種別個体|
|05 スキル・特殊能力|[スキル値](../f1/f1-c-skill-values-v1.js) `skillValue`、[回収](../f4/f4-collection-v197.js) `directSkills`、[個体別](../f4/f4-energy-state.js) `targets`・`cast` と F1 の `teamHelpYield`|発動順・同席、F3、F4探索・再生、F5、注意表示|[効果](../tests/maintenance39.test.cjs)・[ストック](../tests/f13-stock.test.cjs)・[同一受取人](../tests/f4-energy-state.test.cjs)|対象外・参考値・実エナジー・未確認を明示。個体別の悪夢消耗・はどう同一対象と旧予測の注意を区別。コピーの対象名・重複も確認|
|06 島・EX・きのみ|[M1](../f4/f4-m1-lite-energy-v128.js) `AREA_FIELDS`・`EX_FIELDS`、[F4](../f4/f4-c-auto-v112.js) `FIXED`|タイプ、名簿、U3・U4、設定、F3鍋、F5|[EX](../tests/m5-ex-fields-v164.test.cjs)・[F3整合](../tests/f3-m3-v131-event-alignment.test.cjs)|地域ID順、主枠、ランダム枠、イベント指定を別に確認|
|07 イベント|[F2](../app/e7-f2-event-catalog-v1.js) `MULTIPLIERS`・`ADDITIONS`、M1 `inspectEvent`|取得・最終有効データ・組込例、U3確定、期間と対象、提案・警告|[出典と統合](../tests/f2-event-source-integration.test.cjs)・[画面](../tests/phase5-browser.test.cjs)|取込可能と計算可能を分ける。期間外・未評価・別所有者|
|08 上限・初期値・安全限界|[設定](../app/e7-settings-v56.js) `validPlayer`、[保存](../f4/f4-c-real-storage-v112.js) `skillLimits`・`PREPARATION_SKILLS`|入力、提案成立、鍋補正、実績期限、削除・復元|[保存](../tests/f4-c-v112-integrated-auto-storage.test.cjs)・[削除](../tests/e7-v71-calendar-delete.test.cjs)|既定値・上限・自動の空欄・明示ゼロを区別。[調理補正の引継ぎ](../tests/f3-cooking-anchor.test.cjs) で同じ観測の再使用、更新、旧作戦の現在値を確認。形式上の安全限界は独立|
|09 時計・週境界|[ゲーム週](../f4/f4-b-game-week-v1.js) `build`・`collectionOffsets`、E1 `phaseForEvent`|F2期間、回収、食事、F5起点、画面復帰|[回収](../tests/maintenance19.test.cjs)・[週途中](../tests/f5-midweek-v119.test.cjs)|JSTの週替り、食事と交代、深夜、表示専用の最終夜|
|10 編成・げんき・評価|[編成方針](../f4/f4-c-healer-policy-v100.js) `validate`、[順位](../f4/f4-c-item-aware-rank-v101.js) `rank`、[週間比較](../f4/f4-week-comparison.js) `choose`・`risk`|回復・睡眠・交代、主副、固定席、最終再計算、手動保存|[主副](../tests/f4-f5-v175-healer-priority.test.cjs)・[改善](../tests/maintenance32.test.cjs)・[個体別](../tests/f4-energy-state.test.cjs)|[再開](../f4/f4-energy-anchor.js) と [統合試験](../tests/f3-integration.test.cjs) を確認。並べ替え・100境界・不能枠と、下記の選択試験を使う。時系列・抽選・系列数の変更時は添付の版と旧予測への切替、Worker・SW依存も確認|
|11 保存・移行|保存 `checkedPlans`・`commitLocal`、設定 `parseBackup`、[F5](../f5/f5-midweek-v119.js) `adopt`|E1、旧作戦、UNDO、別タブ、CSV、イベント削除|[復元](../tests/e7-v56-browser.test.cjs)・[回復](../tests/e7-ui01-proposal.test.cjs)|親省略と親なし、破損保護と厳格復元、拒否時無書込・逆順巻戻し|
|12 画面・配信|[ルート](../index.html) `application-version`、[SW](../e7-sw-v50.js) `FILES`・`CACHE`|U2・U3・U4、提案・認識Worker、画像、実行世代、更新と復帰|[公開入力](../scripts/verify-publication.mjs)・[オフライン](../tests/e7-m5-offline-fetch.test.cjs)・[Worker](../tests/maintenance26.test.cjs)|公開版・実行世代・保存互換を分離。旧版の実更新は履歴が必要|

## 作戦の選択試験

[実装経路](CODE_MAP.md#効果の定義と追跡)で変更した効果と共有先を特定し、リポジトリ直下で該当行を選ぶ。軽微な変更での一律実行は不要。全回帰は `npm run check`。履歴を使う検査は通常の全履歴checkoutで行う。

|変更|コマンドと見る点|
|---|---|
|回復・消耗、ミント、主副|`node --test tests/f4-energy-state.test.cjs tests/f3-integration.test.cjs` で自然減少、睡眠、同一個体、分割・除外、条件付き見送りを確認|
|抽選・複合・選出|`node --test tests/strategy-effects.test.cjs` で区間直前・一致・直後、空き、他抽選への影響、同席、上限、単価、交代と4編成の12系列を確認。`first` は固定発動の境界専用|
|確認時の注意|`node --test tests/maintenance37.test.cjs` でフォーム・ミュウ・両コピー・対象期間。`python3 -B tests/strategy_browser.py notes alerts event` で未反映・重複・同意を実画面で確認|
|[早朝の朝食](CODE_MAP.md#早朝の朝食と時刻保守44-a)|`node --test tests/f5-midweek-v119.test.cjs` で M44・M28・12-J・19B2-I01・R5G。別途 `python3 -E -B -u -X utf8 tests/maintenance44_browser.py` で初回・再提案、在庫再保存、確定と取消、境界・他タブを確認。末尾に `initial repeat table boundaries offline scope` の任意の群名を指定可。作戦起点・前夜の未回収・残期間・日曜補正と、採用後の再読込を照合する|
|料理・再開・保存|`node --test tests/f3-cooking-anchor.test.cjs` で下記の実画面と連続状態を照合。朝食1回、残期間、各区分を合算後に丸める順序、旧予測保護を確認|
|画面を絞る|`python3 -B tests/strategy_browser.py A B C` は週間・途中初回・旧作戦。末尾は `zone rolling combo` で実績0と自動・複合、`heal warn` で回復とミント、`race offline speed` で応答・競合・配信・負荷。1群でも可。CはGit履歴が必要|
|世代・更新|`node --test tests/f6-release-browser.test.cjs tests/e7-m5-offline-fetch.test.cjs` と `node scripts/verify-publication.mjs`。履歴に直前世代を固定し、待機・再起動・オフライン・不一致拒否を確認|

ブラウザ試験は合成BOX、固定JST、隔離したローカル配信を使う。同時刻の対照だけ準備値を変更してボタンを再表示する。選択群のID・件数、前後の生値と期待式、実績0と自動、該当しない条件を記録する。未実行・予期しないskipは合格に数えない。

## 確認と引継ぎ

1. 既存期待値を「改定対象」「固定原典・互換のため維持」「変更の影響外」「根拠未確認」に分類する。先に原典から独立した代表値と境界・丸めを計算し、製品出力で一括更新しない。
2. ルートで `node --test tests/game-spec-consistency.test.cjs` を実行する。欠落、同数置換、重複、順序逆転、範囲外、片側変更を複製で一つずつ試し、該当IDと経路で失敗することを確認する。画像内容・認識精度、実機、履歴を要する更新は専用試験を別に選ぶ。
3. 同じ合成入力と時刻で変更前後を照合する。候補・理由・保存原文と書込順を記録し、旧形式の読取と明示保存、破損時の保護、復元失敗後の再試行を分ける。通常経路、代替、Workerのうち必須経路が未確認なら完了にしない。

### 依頼・完了報告・引継ぎの共通様式

1変更につき1行。各欄には「変更済／既存のまま適合／互換のため維持／対象外／未確認」のいずれかと根拠または試験先を書く。未確認なら担当、理由、再開条件を残す。

|変更項目・適用日・根拠・変更前後|管理元|入力・表示|計算・提案|保存・移行|試験と負例|配信・キャッシュ|残件|
|---|---|---|---|---|---|---|---|
|項目名、日付、出典、旧値→新値|ファイル・識別子|名称・画像・境界|F1〜F5・代替・Worker|旧形式・復元・無書込|実測・独立期待値|同梱・更新・復帰|理由・担当・再開条件|

## ミュウのかけらとツボツボの回復
- f1/f1-b-legal-build-v2.js MEW_RATES → base-rates → roster-adapter。pokesleep-tool db3b2eec20faa3037a6848d4d54ffb2ad62c37db PokemonStrength.ts:308–323,358–362 の参照推定4%（公式値ではない）。発動は通常、かけらは非加点。
- f1-c-skill-values-v1.js → f4-energy-state.js effects/prepare/cast。ジュース分を除く全体回復のみ。小数感度は通常技限定。F4/F5再開・保存後の表示は strategy-week、f4-energy-state、maintenance44_browser で確認。変更時は node --test tests/healer-components.test.cjs tests/f4-m4-v139-shard-mew.test.cjs tests/maintenance37.test.cjs も実行。
