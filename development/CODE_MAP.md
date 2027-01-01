# 機能別の実装・試験索引

保守45-D-R1（v218/2基準の候補） 予測期間は `f5/f5-midweek-v119.js` の
`displayEnergy → forecastHistory → ledgerPrefix`。保存済み残期間は origin より前だけを補い、
`f4/f4-energy-anchor.js` の resume では再開時は12系列、状態リセット時は前回 at からの台帳差分だけを加える。
既食は一度だけ。before は比較・食材・げんきに戻さない。通常カードと確認画面は
`app/e7-f4c-integrated-v112.js` の drawEnergy を共用し、予測注意は drawReview だけ。flash の操作警告は維持。
境界は `tests/weekly-forecast-period.test.cjs`、旧版からの継承と表示は `tests/f3-cooking-anchor.test.cjs`、
`tests/strategy_browser.py`、`tests/preview_browser_f4c_v112.py` で確認。

1. 最新の remote main の HEAD・tree と調査基準を照合し、正式製品の commit と管理統合後の HEAD を区別する。
2. [ロードマップ冒頭](ROADMAP_CURRENT.md)で現行版・採否・進捗を確認。対象の承認仕様と最新完了記録を照合し、後続の正式決定を優先する。古い「現行」「次工程」「未着手」は記録当時の情報。過去の依頼文は今回の実行許可にならない。
3. 該当行の入口と試験から読み、右欄の条件で広げる。仕様は承認資料、挙動は対象の正式ソースで確認する。食い違う場合は索引だけで修正を決めない。

ゲーム仕様の改定は[ゲーム更新手順](GAME_UPDATE_CHECKLIST.md)で根拠と変更前後を記録し、[横断試験](../tests/game-spec-consistency.test.cjs)と分野別の動作試験を選ぶ。

## 画面から採用まで

- 正式root [index.html](../index.html) が [U2 準備](../app/U2_Prep_Local_Ingredients_20261109_v50_E7.html)・[U3 作戦](../app/U3_Strategy_UI_20261109_v50_E7.html)・[U4 BOX](../app/U4_Box_Preview_20261109_v50_E7.html) の iframe を保持。[共通通知](../app/e7-feedback-v66.js)と[画面間bridge](../app/e7-unified-bridge-v51.js)を確認。classic script のグローバルAPIは画面ごとに読込み順を追う。ファイル名の vXX は歴史的な識別子を含み、現行製品版を示すとは限らない。
- U3 の `saveEventConditions` で条件を保存。以下「統合」は[作戦UI](../app/e7-f4c-integrated-v112.js)。`propose` → `proposalInputs`・`runProposal` → [提案Worker](../app/e7-proposal-worker.js)。`importScripts` の順と依存注入を確認。週開始前は [F4](../f4/f4-c-auto-v112.js) の `propose`、週途中は [F5](../f5/f5-midweek-v119.js) の `reference`。前作戦なしの初回と既採用からの再提案を区別する。
- 送信する `context`・`options`・`models` と週途中の `previous`・`plans`、応答の `id`・`generation`・`result` を統合で照合。仮提案の確認後、メイン側の `adopt` が U3 の `proposalCurrent` や入力の変化を再検査し、週間は[保存](../f4/f4-c-real-storage-v112.js)、週途中は F5 の `adopt` へ。F1 は個体・スキル、F3 は準備、[回収](../f4/f4-collection-v197.js)と[M1](../f4/f4-m1-lite-energy-v128.js)は生産・評価の共通経路。
- 予測表示は統合の `drawReview`・`drawAdoptedEnergy` → `drawEnergy` → F5 の `displayEnergy`。[集計試験](../tests/f5-midweek-v119.test.cjs)で期間区分と経過分を確認。採用検証にも使う `energySummary` の残期間値と区別する。

## ポケモン・BOX

追加・性能変更は[標準手順](POKEMON_ADDITION_STANDARD.md)から[原典と反映先](POKEMON_ADDITION_SOURCES.md)・[検証表](POKEMON_ADDITION_CHECKLIST.md)・[依頼文](POKEMON_ADDITION_PROMPT.md)へ。表示・登録・提案・保存を別々に確認する。

|変更|最初の実装と試験|追加確認の条件|
|---|---|---|
|新規追加|[F1合法性](../f1/f1-b-legal-build-v2.js) `ADDITIONAL_FAMILIES` → [構成試験](../tests/f1-b-legal-build-v2.test.cjs)|U3・U4は[種族](../app/e7-species-v59.js) → [画像](../app/e7-sprites-v59.js)が `PokeMaster.species` の名前と画像IDをMapに保持 → [マスター](../app/e7-master-v122.js)がPokeMasterを置換。後段だけでは画像に反映されない。[食材数量](../app/e7-ingredient-quantities-v79.js)・CSV・特殊枠も確認。初期固定原典を置換しない|
|既存性能|初期収録は固定値と[基礎率](../f1/f1-b-base-rates-v1.js)等の実効値を区別。追加系統は上記プロフィール。[基礎率試験](../tests/f1-b-base-rates-v1.test.cjs)|[保守26](MAINTENANCE_26_COMPLETION_20261220.md)と[個体・Worker試験](../tests/maintenance26.test.cjs)。補正が変われば旧作戦の読込みと継続F5成功を別に検証|
|BOX登録・CSV・詳細|[CSV](../app/e7-box-csv-v50.js) `parseBox`・`syncPlan` → U4 `validBox`。[取込試験](../tests/e7-box-csv-v50.test.cjs)|[詳細](../app/e7-box-individual-stats-v105.js) `calculate` と[編成](../f4/f4-f1b-roster-adapter-v1.js) `adapt` の補正を分ける。並び・重複変更は保存 `replaceBox` と台帳・本人性も確認|
|メインスキル|[スキル値](../f1/f1-c-skill-values-v1.js) `skillValue` → [数値試験](../tests/f1-c-skill-values-v1.test.cjs)|全所持種、上限・丸めは保守26。発動分布は[ストック試験](../tests/f13-stock.test.cjs)、回収 `project`、F5 `directPerCast`、下の週間・残期間へ|

### [保守39・統合総点検の採用範囲と制約](MAINTENANCE_39_V213_COMPLETION_20261229.md)

- フォームと効果は[F1](../f1/f1-b-legal-build-v2.js)の `additionalForm` から[名簿](../f4/f4-f1b-roster-adapter-v1.js)の `adapt`、[回収](../f4/f4-collection-v197.js)の `project` へ。[主副の資格](../f4/f4-c-healer-policy-v100.js)と[探索](../f4/f4-c-healer-search-v100.js)を区別。[保守39試験](../tests/maintenance39.test.cjs)で性格・抽選・兼任・料理補助・ゾーンを追う。観測の保存と取消は[保存](../f4/f4-c-real-storage-v112.js)の `saveZone` と[週途中](../f5/f5-midweek-v119.js)を照合。
- [週間提案](../f4/f4-c-auto-v112.js)では交代後の特別枠と候補制限の順を[限定修正試験](../tests/s3-limited.test.cjs)で確認。最終料理後は同試験と回収・週途中で参考額と袋を区別。代替料理の鍋入力は[U3](../app/U3_Strategy_UI_20261109_v50_E7.html)と[画面試験](../tests/phase5_alt.py)を参照。
- ミュウはF1の `mewSelection`・`MEW_RATES` と[資格試験](../tests/f4-m4-v139-shard-mew.test.cjs)、コピーは回収の `copyDirect` と[同席評価試験](../tests/s5c.test.cjs)。[表示判定](../f5/f5-midweek-v119.js)の `selectedOmissions` → `reviewMessages` → [提案確認](../app/e7-f4c-integrated-v112.js)の `drawReview` で対象枠を確認。[注意書き試験](../tests/maintenance37.test.cjs)の `M42` で除外後の選出とコピー系の単独・統合表示、[画面回帰](../tests/preview_browser_f4c_v112.py)で提案と採用を確認。下の保守38の定義数と注意対象は当時の範囲。

### [保守38の17フォームと衣装識別](MAINTENANCE_38_COMPLETION_20261226.md)

- [F1合法性](../f1/f1-b-legal-build-v2.js)の `speciesName` は `norm` 後に `costumes` の6名称だけ空白省略を吸収。`additionalForm` から追加15定義へ。同種のHalloween／Halloween2だけ同一定義を参照し、年度や個体IDは推定しない。通常生産は上表の `adapt` へ。
- [スキル値](../f1/f1-c-skill-values-v1.js)の `maxLevel`・`skillValue` で固定かけら（Lv8、`NON_ENERGY`）と未評価の特殊効果を区別。[表示判定](../f5/f5-midweek-v119.js)の `selectedOmissions` → `reviewMessages` → [提案確認](../app/e7-f4c-integrated-v112.js)の `drawReview` は対象期間の選出個体の注意を重複除去。過去・残り0のACTIVEを除き、`CONTEXT_REQUIRED` 全体を注意対象にしない。
- [画像](../app/e7-sprites-v59.js)の `imageName` → `costume` は `COSTUME_BASE` に限定し、タマザラシのリースを共通の帽子より先に判定。`icon` の `data-costume` → [共通CSS](../app/e7-pokemon-detail-shared-v81.css)の `::after` で右下12/16/20px。画像URLは `spriteUrl`、読み上げは `accessibleName`。
- [関連回帰](../tests/maintenance37.test.cjs)の `M38 17 physical forms`、`M38 all 86`、`M38 legal levels`、`M38 costume spelling`、`M38 review warnings`、`M38 six costumes`、`M38 costume backgrounds` と [F6更新試験](../tests/preview_browser_f6_release.py) を参照。

### [保守37の追加対象と索引](MAINTENANCE_37_COMPLETION_20261226.md)

- [固定原典](../f1/f1-b-target-source-v1.json)の `targets` と追加系統を区別。F1合法性の `norm` → 非公開 `additionalByName` → `additionalForm` でフォームを解決。追加内の空名・重複は構築時、固定原典との衝突は `validateSource` で拒否。`auditBuild` から進化回数・残り、食材枠、スキル上限を追う。きのみ・タイプはマスター、時間・所持は基礎率と詳細・編成の両経路を照合する。
- 画像は `spriteUrl` と `icon`、読込失敗は `apply` の `img.onerror` と代替表示を確認。CSV同期・同種別個体は[保存](../f4/f4-c-real-storage-v112.js)の `ability`、`boxBasis`、`adoptionTeamIssue` から下の復旧・世代検査へ。[保守37試験](../tests/maintenance37.test.cjs)の `M37 collision`、`M37 all 886`、`M37 CSV`、`M37 form sprite` が入口。

### [保守36の連携と保存](MAINTENANCE_36_COMPLETION_20261226.md)

- [プロフィール変換](../f4/f4-f1b-roster-adapter-v1.js)の特別枠 → スキル値の `legalSpecialTeam`（380＋381のみ例外）。[回収](../f4/f4-collection-v197.js)で交代前の実編成を渡す。`berryBurstEnergy` → `meteorCounts` はドラゴン種族IDの異なり数と380同居時の本人加算、`teamHelpYield` → `teamHelpQuantity` は381同居時の波動回数と本人以外4匹への各1/2配分を確認。
- `linkPairs`（各上位2体）・`linkTeams`（追加最大2組）→ [日中](../f4/f4-c-diverse-candidates-v125.js) `selectTeams` の一般枠補完とF4の自動睡眠 `nightScores`・夜間固定再生。[夜間改善保護](../tests/maintenance32.test.cjs)の「M36-C extra night needs an actual gain without a dropped meal」を併読。
- F5の過去・ACTIVE引継ぎと未来再選出、[保存](../f4/f4-c-real-storage-v112.js) `adoptionTeamIssue` の本人性・特別枠再検査、[詳細](../app/e7-box-individual-stats-v105.js)の「計算未対応」は[保守36試験](../tests/maintenance36.test.cjs)へ。統合と提案Workerのgenerationも照合。
- 保存済み週への切替は[復元完了待ち](../tests/preview_browser_e7_v53_audit.py)、統合 `synchronize` の初期化ロック・世代確認後の選択読取と `frozenPlan` は[初期化競合](../tests/phase5_alt.py)で確認。[更新試験](../tests/preview_browser_f6_release.py)は過去版をメモリ配信し、現行は実ファイルで確認する。

## 作戦・時計・料理

|変更・判断資料|最初の実装と試験|追加確認の条件|
|---|---|---|
|イベント登録・選択・条件変更|U3 `e7OpenSavedEvent`・`saveEventConditions`（ロック後の `checkedSaveTarget` と共通不足判定 `appendEventBasics`）、[候補取込](../app/e7-f2-event-catalog-v1.js) → [F2試験](../tests/f2-event-source-integration.test.cjs)|未確定と保存済みの差、他タブ・採用競合は[画面結合試験](../tests/phase5-browser.test.cjs)の `phase6_events.py`|
|週間提案・[候補探索](V125_A_DIVERSE_CANDIDATES_DELIVERY_20261120.md)|F4 `evaluate` → [順位評価](../f4/f4-c-item-aware-rank-v101.js) `rank`・`simulate`。[候補生成](../f4/f4-c-diverse-candidates-v125.js) `selectTeams` → [候補試験](../tests/f4-v125-diversity-oracle.test.cjs)|回収の `stateComparison`（探索）と `resultComparison`（評価）は `comparisonTotal` で参考値を加算。単独の `strategyFrontier`・`rankingScore` も照合。[軽量評価方針](V125_B_LIGHTWEIGHT_ENERGY_SURPLUS_POLICY_20261120.md)、M1 `withEvent`、[統合数値試験](../tests/f4-m1-v128-integrated-rank.test.cjs)。候補順・同点順・近似・丸めに触れたらF5とWorkerも比較|
|個体別評価・週間／残期間|[提案ボタン](../app/e7-f4c-integrated-v112.js) → [Worker](../app/e7-proposal-worker.js) → F4 propose／F5 reference → [候補](../f4/f4-week-comparison.js) choose → [時系列](../f4/f4-energy-state.js) run。回復対象 targets → settle → cast → teamHelpYield|[途中再開](../f4/f4-energy-anchor.js) resume・finish → [保存](../f4/f4-c-real-storage-v112.js) attachForecast・selectedForecast → [期間表示](../f5/f5-midweek-v119.js) displayEnergy → drawEnergy。 [境界試験](../tests/f3-integration.test.cjs)・[採用と再開](../tests/f3-cooking-anchor.test.cjs)|
|F4・F5 最終編成改善|通常・独立戦略、睡眠、追加食材の選定後に F4 `improve`。G 主副再利用 → C 日中1巡 → T 最終料理後。F4 `bindReplay` は cookedRecipeId、F5 `search` は在庫起点・recipeId を維持し、確定後に封印|[改善判定](../tests/maintenance32.test.cjs)・[統合](../tests/f4-f5-v175-healer-priority.test.cjs)・[Worker](../tests/maintenance26.test.cjs)。`strategyComparison` は改善前。採否は各食成立率と回復を守った週間・残期間エナジー。保存構造は維持|
|[ヒーラー](MAINTENANCE_01_HEALER_SELECTION_20261206.md)・編成合法性|F4 `assessHealer`・`shortlistHealerPairs` → [選出試験](../tests/f4-f5-v175-healer-priority.test.cjs)|特殊枠はスキル値 `legalSpecialTeam`、[方針](../f4/f4-c-healer-policy-v100.js) `daytimeScreen`。睡眠・再提案・採用時も確認|
|[睡眠編成](V126_PERSISTENT_SLEEP_TEMPLATE_20261120.md)|自動は F4 `selectNight`、手動は統合 `saveNight` → 保存 `saveSleep`。[引継ぎ試験](../tests/f4-v126-persistent-sleep-template.test.cjs)|イベント削除時の共通テンプレート、BOX変更、経過済みの夜を確認|
|[回収・各種時計](MAINTENANCE_19_C_APPROVED_SPEC_20261215.md)|[ゲーム週](../f4/f4-b-game-week-v1.js) `build` の週境界・編成窓と `collectionOffsets` の回収時刻を分ける。回収 `pieces`・`step` → [回収試験](../tests/maintenance19.test.cjs)|食事は代替料理 `mealIndex`、[実績期限](MAINTENANCE_15E_PREP_SKILL_MEAL_BOUNDARY_20261214.md)は保存 `skillMealPeriod`。回収変更時は F4・F5、実績、`elapsed`・`validPlan` と旧保存予測も照合|
|週途中初回・再提案・[月曜早朝](MAINTENANCE_28_COMPLETION_20261221.md)|F5 `anchorIssue`（在庫鮮度）・`canConfirmBreakfast`・`reference` の `initial` → [残期間試験](../tests/f5-midweek-v119.test.cjs)|朝食は `breakfastDecision`、在庫控除は `breakfastAdjustment`、応答は `matchesBreakfast`、採用時は `adopt` で再読込。12-J・M28・19B2-I01・R5Gを確認。探索は `searchPair`・`search`、過去枠と ACTIVE は `statusFor` から追う|
|料理評価・[代替料理](M5_ALT01_APPROVED_SPEC_20261216.md)|M1 `recipeEnergy`・`strategyMealCredit` と[代替料理](../app/e7-alternative-meal.js) `best` を分ける。[代替試験](../tests/phase5-alt.test.cjs)|鍋・最低残数・追加食材に触れたら[残数試験](../tests/f4-m2-v129-future-meal-reserves.test.cjs)、週間・残期間と画面結合試験へ|
|イベント・鍋補正|[M1](../f4/f4-m1-lite-energy-v128.js) `inspectEvent`・`event`・`withEvent`、鍋成立は `potProbability`。[F3](../f3/f3-m3-event-v131.js) `adjust` は `withEvent` を共用し、準備用は `resolveSaved`・`pendingPrepPot` → `projectPot` で実効容量を算出|[M1イベント](../tests/f4-m1-v128-lightweight-event-energy.test.cjs)・[鍋シナリオ](../tests/f4-m2-v130-pot-scenarios.test.cjs)・[F3整合](../tests/f3-m3-v131-event-alignment.test.cjs)を同時確認|
|新食材・新料理|[マスター](../app/e7-master-v122.js)・[料理表](../app/e7-recipes-v122.js) → [追加・移行例](../tests/v122-nuts-81-recipes-migration.test.cjs)。[ロードマップ](ROADMAP_CURRENT.md)の「公開食材と料理の追加」は移行事例。新食材体系は標準手順の特殊対応を確認|食材追加は旧在庫、F3、画像・特徴、表示順、[アイコン試験](../tests/e7-v123-nut-icon-parity.test.cjs)、SWの対象も照合|

### 早朝の朝食と時刻（保守44-A）

- 保守46-A（採用済みのみ）。`drawAdopted` は通常差分と `morningSave` を分ける。早朝の未確定時に採用基準より新しい当日E2保存があれば同量でも選択可。差分だけなら再提案のみ。非表示でも旧作戦の観測を続け、調理済の証明と30分制限は実行時に別途確認する。[土曜F4・F5の回帰](../tests/maintenance46.test.cjs)と `python3 -B tests/maintenance44_browser.py` で初回・全曜日境界・保存後・取消・確定後を確認する。

- [統合](../app/e7-f4c-integrated-v112.js) の `breakfastKey`・`showBreakfast`・`saveProof` → [F5](../f5/f5-midweek-v119.js) の `earlyDay`（週開始04:00からの日数、朝枠開始未満）・`breakfastDecision`。月曜は枠0が前週末尾、火〜日は前夜の睡眠を残す。選択時刻は画面、編成・生産の起点は在庫保存。07:30以降は月曜初回のみ既存の選択を維持。
- F5 の `target` は調理済の朝枠。探索・[M1](../f4/f4-m1-lite-energy-v128.js) の `nextMealCredit`・`strategyMealCredit` から除き、選出後に `finalizeForecast` が過去へ戻す。`openingSkillState` と [個体別再開](../f4/f4-energy-anchor.js) の `resume` で消費を一度だけ扱う。確定済みなら再生前に料理を外す。予約表示と代替料理は統合の `drawSlots`・`altKey`。
- 月曜は `earlyBreakfast`、火〜日は F5 の任意の `earlyDays`（ビット1〜6）。[回収](../f4/f4-collection-v197.js) の `planCheck`・`validPlan` と[保存](../f4/f4-c-real-storage-v112.js) の `forecastKey` に、存在時だけ含める。応答・採用の `matchesBreakfast` で継承元と照合。旧在庫控除 `breakfastUse` とは別。[数値試験](../tests/f5-midweek-v119.test.cjs)の M44 と[画面試験](../tests/maintenance44_browser.py)を参照。

### 食材ゲットSと探索時間

- [スキル値](../f1/f1-c-skill-values-v1.js)の `isIngredientMagnet` が通常・Presentを識別。`averageIngredientEnergy` で基礎値平均にフィールド倍率を一度反映。[イベント](../f4/f4-m1-lite-energy-v128.js)の `withEvent` と `skillLevelBonus`、実効Lvの個数、`windowStock`・`appendStock` の回収可能な発動期待数を `ingredientMagnetReference` で結ぶ。
- [F4](../f4/f4-c-auto-v112.js) `propose` → `magnetMean` → `nightScores`・`selectNight` と[順位](../f4/f4-c-item-aware-rank-v101.js) `rank`・`simulate`。[F5](../f5/f5-midweek-v119.js) `reference` → `magnetValues`・`teamValue`・`comparison`。[回収](../f4/f4-collection-v197.js)の `magnetReference` と `magnetUnpriced` を分け、在庫・最終予測への直接加算がないことを[F4固定再生](../tests/f4-m1-v128-integrated-rank.test.cjs)と[F5最終回収](../tests/f5-midweek-v119.test.cjs)、保守37試験の `M37 weekly` で確認。
- 性能比較は `adapt` の有効数と種族構成を別々に固定。F4の `choose` → `evaluate` で夜編成の代替案が生じたときの `itemRank.rank` 呼出回数も比較する。

### 週間編成カード・現在時間帯の強調

- [配色](MAINTENANCE_25_COMPLETION_20261218.md)は U3 の `#slots .slot.current-slot`（外枠・グラデーション）と `#slots .slot.current-slot .slot-title`（見出し色）から。配色だけなら F4・F5 の探索変更は不要。
- [強調対象](MAINTENANCE_24_COMPLETION_20261218.md)は統合 `markCurrentSlot`。採用状態、履歴・凍結、表示日を確認。日付・枠更新は `refreshAdoptedDay`・`refreshBoundary`、描画は `drawSlots`、詳細展開は `details.meal-details`、代替操作は `addAlternative`。
- [Node起動元](../tests/f4-c-v110-baseline-proposal.test.cjs) → [Chromium](../tests/preview_browser_f4c_v112.py) `expect_slot` が対象枠・計算済みCSSを検査。表示変更時は保守25のAndroid受入項目から視認性、曜日切替・復帰、個体・料理操作を選ぶ。

### タップ時の表示

[index](../index.html)・[U2](../app/U2_Prep_Local_Ingredients_20261109_v50_E7.html)・[U3](../app/U3_Strategy_UI_20261109_v50_E7.html)・[U4](../app/U4_Box_Preview_20261109_v50_E7.html)は各文書が[共通CSS](../app/e7-feedback-v66.css)の `:root` を読み込む。標準タップ色は `-webkit-tap-highlight-color`。選択中・現在枠・フォーカス・入力・文字選択・コピーは別に確認する。保守37試験の `M37 each independent screen` と[ブラウザ単体](../tests/maintenance19.py)で読込・動的要素を検査。

## 在庫・保存・復旧

|変更・判断資料|最初の実装と試験|追加確認の条件|
|---|---|---|
|実在庫・備蓄|U2 → [E1](../app/e7-e1-core-v84.js) `applyInventorySave`、[所有者試験](../tests/e7-v78-inventory-ownership.test.cjs)。[F3](../f3/f3-stockpile-v120.js) `requiredOpeningStock` → [備蓄試験](../tests/f3-stockpile-v120.test.cjs)|準備設定の対書込みは[準備設定](../app/e7-prep-settings-v120.js) `writePair`。目標・実在庫・予測消費を分け、失敗時は保守27へ|
|[食材画像の一括読取](MAINTENANCE_09_UI02_INVENTORY_SCREENSHOT_PLAN_20261213.md)|[画像Worker](../app/e7-stock-worker.js) [保守33](MAINTENANCE_33_COMPLETION_20261225.md)の `header` → `checkTotalShape`（合計・容量両側の結合数字を正規化前に拒否）→ `totalDigit`（全桁の補正前後を照合）・`footerTop / cardState`（下端仮認識）→ [取込](../app/e7-stock-import.js) `response / combine`（形式・別画像の完全表示・合計・矛盾・案内）→ [画素・応答試験](../tests/stock-recognition.test.cjs)・[読取試験](../tests/ui02-stock.test.cjs)|U2 `scanOptions` は通常在庫、U3 は代替料理側の `PokeStockImport.bind` で別入力。認識変更は[特徴](../app/e7-stock-features.json)・[画像](../app/assets/ingredients/)・両画面と代替試験を確認|
|準備スキル・実績|統合 `commitSkills` → 保存 `saveSkills`・`readSkills` → [保存結合試験](../tests/f4-c-v112-integrated-auto-storage.test.cjs)|`storedSkillOrigins`・`readSkillOrigins` で過去の保持と現在利用を区別。空欄・v1 の 0・v2/v3 の明示0を一律扱いせず、期限・削除・復元も確認|
|[イベント削除・M28-E-I01](MAINTENANCE_29_COMPLETION_20261221.md)|[削除](../app/e7-event-delete-v71.js) `snapshot` が対象列挙、`validActualSkills` が実績の世代別検査、`remove` が再照合・削除・巻戻し。[削除試験](../tests/e7-v71-calendar-delete.test.cjs)の `actual-skills contract` で同一原文の読取・由来保持・削除を照合し、`M29` で破損・巻戻しを確認（同ファイルから [削除画面試験](../tests/preview_browser_e7_v71.py)も起動）|現行保存出力、過去の正規実績、破損、所有者違い、確認中の変更、失敗後の原文・別イベント保護を照合。現在の鮮度条件で削除可否を決めない|
|採用済み作戦・履歴・凍結・UNDO|保存 `ownerSuffix`・`readPlan`、F5 `key`・`read`、統合 `frozenPlan`・`synchronize` → 保存結合・残期間試験|書込み範囲の変更は保存 `commitLocal`・`commitUndo`・`recoverUndo`、画面結合試験の `phase5_f5_undo.py` へ|
|バックアップ・復元・[初期化障害](MAINTENANCE_27_COMPLETION_20261221.md)|[設定](../app/e7-settings-v56.js) `readStore`・`parseBackup`・`replaceStore` → [設定試験](../tests/e7-v56-browser.test.cjs)|通常整理は `resetOldPlans`、復元は `parseBackup` → `checkedPlans` の strict 経路。回収 `validPlan` の親省略と親なし確定（null）は別。19D・19E1、`recoverBox` と[保守27試験](../tests/maintenance27.test.cjs)|

## 版更新・PWA・試験の選び方

- 機能差分と版追随を分ける。[保守29の更新例](MAINTENANCE_29_COMPLETION_20261221.md)では index の `application-version`、[SW](../e7-sw-v50.js) の `CACHE` に加え、SWの実行世代応答・indexの照合と統合、提案Worker、設定、F4、保存、回収、M1、F5 の `generation` が対象。回収予測の `collectionVersion`、原典照合用 `sourceCommit`、各保存形式の `version` は通常の版更新に連動させない。
- 資産変更は SW `FILES`、画面・Workerの参照、[公開入力検証](../scripts/verify-publication.mjs)・[公開ガード](../tests/e7-pre-f1-publish-guard.test.cjs)・[検証workflow](../.github/workflows/publish-app.yml)へ。更新時は[オフライン試験](../tests/e7-m5-offline-fetch.test.cjs)、[F6](../tests/f6-release-browser.test.cjs) → [更新試験](../tests/preview_browser_f6_release.py)で旧画面・保存・再起動を確認。入力検証、正式CI、Pages実配信照合、Android実機受入は別判定。
- [package.json](../package.json) の `npm run check` は公開入力検証後に `tests/*.test.cjs` を実行。単体例は `node --test tests/maintenance26.test.cjs`。UI回復は[Node起動元](../tests/e7-ui01-proposal.test.cjs) → [Chromium](../tests/preview_browser_ui01_recovery.py) の `markers`。BOX・UNDOごとに最後の通過点を確認。保存・SWは隔離する。
- F6の旧資産と[F2画面試験](../tests/f2-pre-f3-browser.test.cjs) → [旧版対照](../tests/preview_browser_f2_pre_f3.py)にはGit履歴が必要。[保守19](../tests/maintenance19.py)・[更新](../tests/ui01_update.py)（旧版履歴が必要）・[競合](../tests/ui01_races.py)は別実行。[独立期待値](../tests/f13-oracle.cjs)・[旧作戦例](../tests/fixtures/v158-v196-plans.json)は補助資料。
- [正式CI](../.github/workflows/ci.yml)は[ci-scope](../scripts/ci-scope.mjs)が判定。development 直下の許可名Markdown追加・変更だけで差分・履歴・参照条件等を満たす場合は docs。製品・試験・開発スクリプト変更や判定不能時は full（`npm run check`）。限定実行で正式CIを代替しない。

## 週間と途中再開の変更点

- Worker の提案用 p は入出力境界の添字。canonicalSearch は探索中だけ順序を固定し、rosterKeys は抽選を個体・回収点・用途・発動回に対応させる。台帳の本人同定は identities と sameLedger で行う。
- 鍋拡張（個）と料理チャンス（％ポイント）は readSkills・readSkillOrigins → F5 openingSkillState の observed で項目別に適用を判断。updates の null は系列維持、0 は明示値。連結時は [elapsed](../f4/f4-energy-anchor.js) で観測時点まで再生して適用。連結不能時は同じ起点の投影を cookingStart に渡す。週初の openingSeed を現在値として再利用しない。[引継ぎ試験](../tests/f3-cooking-anchor.test.cjs) で調理直後と旧作戦、実績0と自動を照合。
- 起点は UTC ミリ秒。稼働の端数 ms と未回収 helps は個体別。決済後の再開、直前案の固定献立、採用時の残期間予測を分ける。過去不明時の100・空所持は仮定。食事回復なし、控え据置。人数不足は INSUFFICIENT_FILLERS、探索失敗は LINK_CONTRAST_INCOMPLETE と区別。
- 正規の旧予測を保存したまま、採用1案だけ individualForecast v1 を付ける。before と energy は区分別の未丸め過去・残り。所持の単位は個数。旧方式へ戻るときはその予測一式を使い、注意は確認時だけ判定する。期間変更時は breakfastAdjustment と旧 energySummary の検査も残す。新たな依存は Worker と SW の両方を確認。

### 効果の定義と追跡

- [F1](../f1/f1-c-skill-values-v1.js) の `TABLES`・`recoveryPoints`・`isPartner` を正本にする。つきのひかりは自己回復表を共有し、追加対象を自己回復前に抽選。マイナスは鍋と回復を独立に上限処理する。[個体別計算](../f4/f4-energy-state.js) の `prepare` で対応範囲、`targets` で同席と対象、`settle` で補正と上限を判定。`traits` と `rosterKeys` はミント欠落を計算上だけ未使用に揃える。
- [M1](../f4/f4-m1-lite-energy-v128.js) の `forecastDraw` が食材候補・単量・確率を供給する。きょううんは `drawFood` が残り区間で食材なしを返す。`cast` で単量を再び確率倍しない。`takeTeamHelpFood` で所持制限、`meal` で料理を確認。予定料理を作れなければその料理の加点・消費なし。
- `compound` は抽選済みの1発を `grant` に渡す。ビルドアップの食材とマジカルフレイムの鍋を再加算しない。[回収](../f4/f4-collection-v197.js) の `advanceZone`・`zonePrice`・`reprice` はサイコブレイク後の単価、`disguise` は初回成功分。`collect` は同じ回収での変更前に単価を確定する。
- [週間比較](../f4/f4-week-comparison.js) の `choose` は確定過去を除外。再生に必要な個体は `schedule` で検査する。手持ちのみは件数、他候補は見送り、現在案と重要連携の比較不能は `CURRENT_UNSUPPORTED` と `LINK_CONTRAST_INCOMPLETE` を区別。`KEEP_CURRENT` は個体別比較で元案を選んだ結果。
- [再開](../f4/f4-energy-anchor.js) の `projectedFlow` は既存の投影をID変換し、`elapsed` は新規実績を観測時点で反映。`checkpoint` は12系列別に `zone`（0.1%単位、最大240）と `unknown`、actors の任意末尾に未成功確率と未回収単価加重和を保存。初回成功の履歴不明時は翌朝まで追加分を見込まない。交代や再提案では初期化しない。
- 作戦確認だけで `selectedOmissions` が現在以降の採用枠を確認し、`reviewMessages` が `selectedForecast` の評価対象を除外。未発動・上限は未対応と区別。追加発動のみ未反映、コピー2技の統合、夜間限定、同席条件を確認する。履歴から現在のBOXへ遡らず、採用後はスキル注意を描画しない。イベント同意は別扱い。
- [選択試験](GAME_UPDATE_CHECKLIST.md#作戦の選択試験)を参照。新しいブラウザ依存を加える時は画面・Worker・SW・[試験ローダー](../tests/strategy-host.cjs)を同時に確認。配信世代を変える時は更新試験の直前版の固定履歴と新規導入の資産数・実体を確認する。

## 索引の保守

移動・改名、責務や正本、試験入口・起動元が変わった箇所だけ直す。主要機能の追加・廃止時は入口を加除する。版更新だけなら更新不要。行番号・試験総数・数値仕様は転記しない。

## ミュウのかけらとツボツボの回復
- f1/f1-b-legal-build-v2.js MEW_RATES → base-rates → roster-adapter。pokesleep-tool db3b2eec20faa3037a6848d4d54ffb2ad62c37db PokemonStrength.ts:308–323,358–362 の参照推定4%（公式値ではない）。発動は通常、かけらは非加点。
- f1-c-skill-values-v1.js → f4-energy-state.js effects/prepare/cast。ジュース分を除く全体回復のみ。小数感度は通常技限定。F4/F5再開・保存後の表示は strategy-week、f4-energy-state、maintenance44_browser で確認。変更時は node --test tests/healer-components.test.cjs tests/f4-m4-v139-shard-mew.test.cjs tests/maintenance37.test.cjs も実行。
