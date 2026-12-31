# 追加・性能変更の原典と計算経路

[標準手順](POKEMON_ADDITION_STANDARD.md) STEP 2の参照・記録方法。下表はv201と[調査時の上流](https://github.com/nitoyon/pokesleep-tool/tree/59b08da54e29bcda9f877be31dc832a4618bdc1a)での探索起点。毎回、最新remote mainと[上流](https://github.com/nitoyon/pokesleep-tool)を確認し、採用commitとファイルのblobを固定する。行番号や過去の固定値を現行根拠にしない。

- [公式ニュース](https://www.pokemonsleep.net/news/)で名称・実装日・対象・効果・調整日時を確認。上流掲載だけで実装済みとしない。
- 非公開確率・式はpokesleep-toolの値・合理的近似を主要根拠にできる。作戦室の承認仕様と現行計算との差を記す。必要なら攻略・検証Wiki等で条件を補う。
- 採用時点の上流 `LICENSE.md` と帰属表示を確認し、MIT対象のコード等を再利用する際は著作権・許諾表示を保つ。大量転載を避ける。画像は別途[配布元の条件](https://github.com/PokeAPI/sprites/blob/master/LICENCE.txt)と権利表示を確認し、データの許諾から画像利用可否を推定しない。

## 値の照合

上流Pは `src/data/pokemon.json`、訳は `src/i18n/ja/`、計算ファイルは `src/util/` 配下。作戦室の初期値は `f1/f1-b-target-source-v1.json` と `f1/f1-b-help-traits-v1.json`。`f1/f1-b-source-audit-v1.js` の69個体由来66種族・フォームの監査を実効値検証と分ける。

|項目|上流の探索先・単位|作戦室で突合する値・条件|
|---|---|---|
|名称・識別|P `name/id/form/arrival/type/specialty`、訳 `pokemons.json` 英名キー、`data.json`|公式日英名、図鑑番号＋形態、タイプ、得意。`app/e7-species-v59.js` と `e7-master-v122.js` の両方を確認|
|進化|P `ancestor/evolutionCount/evolutionLeft/isFullyEvolved`、`src/data/pokemons.ts` の `getDecendants`|`f1/f1-b-legal-build-v2.js` の `additionalForm/auditBuild`。無進化 −1、進化回数・残り回数、分岐とゲーム内条件を区別|
|時間・所持|P `frequency` 秒/回、`carryLimit` 個、`PokemonIv.ts` の `getBaseFrequency/frequencyWithHelpingBonus/carryLimit`|`f1/f1-b-base-rates-v1.js` の `evaluate`。基礎所持に進化加算5個×非負回数を一度だけ反映。リボン・サブ補正を別計算|
|確率|P `ingRate/skillRate/rateNotFixed`、IVの `ingredientRate/skillRate`|食材・発動の百分率を1回だけ100で割る。性格・サブ適用後の小数、切捨て位置、推定フラグを照合|
|きのみ・食材|IV（`PokemonIv.ts`）の `berryCount`、`Berry.ts` の `getBerryStrength`、P `ing1..3.name` と `c1..c3`|タイプ対応、個/回、エナジー/個。候補A/B/Cと枠別個数を交差照合。`getIngredient` と `app/e7-ingredient-quantities-v79.js` の `get` を比較|
|スキル|P `skill`、訳 `skills.json` のコード別 `name`、`MainSkill.ts` の `getMaxSkillLevel/getSkillValue/getSkillSubValue/getSkillRandomRange`|`f1/f1-c-skill-values-v1.js` の `maxLevel/skillValue`。各Lvの主・副・範囲、エナジー、個数、回数、確率ポイント等を区別|
|発動・支援|IV `isSkillSpecialty`、`PokemonStrength.ts` の `getMewSkillRate`、`HelpCount.ts`|通常ストックはスキル・オール2、他1。発動条件、対象、自分を含むか、支援上限、特殊 `MEW_RATES/SPECIAL_FOODS` を確認|
|個体・取込|IV `normalize`、訳 `data.json`、`Formatter/BoxExporter.ts`|`app/e7-box-csv-v50.js` の `parseBox/syncPlan`。CSV・TSVの18列、性格とミント、サブ解放Lv10/25/50/70/80、リボン時間0/200/500/1000/2000と所持加算0/1/3/6/8|
|画像|公式形態と配布元の画像ID|`app/e7-sprites-v59.js` の `spriteUrl/VARIANTS/COSTUME_BASE`。図鑑・フォームIDを直用せず、別キャッシュ、未取得オフライン時の代替表示を確認|

独立計算の例は中立性格・補正なしで、基礎秒数にLv係数 `(501−Lv)/500` を適用。速度補正はおてつだいボーナス込み上限35%、性格・リボン込み係数の小数4桁切捨てとキャンプ時の1.2除算の順を確認する。食材枠はLv30・60で増え、通常の1回当たり枠別期待個数は食材確率×個数÷解放枠数。同一食材は合算する。特殊選択は別に確認する。

## 製品で追う順序

1. `app/e7-box-individual-stats-v105.js` の `calculate` と情報不足表示、`f4/f4-f1b-roster-adapter-v1.js` の `adapt/inspect/automatic` を比較。特別編成は `legalSpecialTeam` と候補・手動選択の双方を確認する。
2. `f3/f3-b-production-scenario-v1.js` の `calculate/recommend`、`f4/f4-c-auto-v112.js` の `assessHealer/nightScores/propose`、`f4/f4-c-diverse-candidates-v125.js` の `selectTeams` を追う。
3. `f4/f4-m1-lite-energy-v128.js` の `withEvent` でイベント・EX・料理、`f4/f4-collection-v197.js` の `project/step/valid` で回収間隔・満杯・睡眠・経過検算を確認。`app/e7-proposal-worker.js` と画面で同じ定義を使うか調べる。
4. `f4/f4-c-real-storage-v112.js` の `ability/boxBasis`、`app/e7-f4c-integrated-v112.js` の `drawAdopted/changedInputs`、`f5/f5-midweek-v119.js` の `elapsedPart/openingSkillState` で保存値と現在参照値を分ける。

5. [個体別の経路](CODE_MAP.md#効果の定義と追跡)で、主効果と副効果に別々の出典を付ける。`MainSkill.ts` はレベル値、`Team/Skill` は対象・同席・適用順の確認先。回復は `ChargeEnergySMoonlight`、`EnergizingCheer`、`EnergizingCheerNuzzleSkill`、`CookingPowerUpMinus` を確認し、F1の `recoveryPoints`・`isPartner` と計算側の性格補正・上限・夜間消耗を分ける。きょううんは `IngredientDrawSuperLuck` の抽選区間と `forecastDraw` → `drawFood` → 所持制限を突合する。
6. 作戦室で採用した近似（単体回復の最低群65%と全体35%、12系列など）は実ゲームの内部仕様と区別する。今回の採用基準は `MainSkill.ts` blob `353259baa62cb6fe3bbd6463cd5c427044443445` と対応するスキル別の処理。つきのひかりSL6は43と追加50%、きょううんは4種各0.215と食材なし0.14。変更時は原典を再固定する。`choose`、`checkpoint`、`selectedForecast`、`reviewMessages` と[該当試験](GAME_UPDATE_CHECKLIST.md#作戦の選択試験)まで追う。

## 調整の切り分け

公式告知の対象・適用日時と、該当変更commit・必要な親commitのblobを照合し、対象フィールドだけを比較する。過去の個別調整を追い、初期固定値と最新版の全差分から、過去の別調整・誤記訂正・上流独自の推定更新を除く。

- 上流未反映でも公式確定値は対象・単位が一致すれば採用可。公式倍率は直前のゲーム値、基準量、丸めが確定した場合に一度だけ適用する。
- 推定値は既承認の近似に収まり影響を説明できる場合に限り、推定と明記する。日時・条件・丸めを揃えても重大な不一致が残る場合は管理判断へ。既存の明示規則（例として計算時だけミント欠落を未使用扱い）を除き、根拠不足、null、unknown、先行仮値は保留し、0や他種の数値で埋めない。

## 案件記録欄

対象・項目ごとに記入する。該当しない欄は理由を添える。

```text
依頼区分／参照日／日英名・図鑑ID・フォーム／対象範囲／適用日時・時区
公式・補助URL／上流リポジトリ・commit・親／パス・blob・フィールド
項目・単位／初期固定値／現行製品実効値／ゲーム調整直前値／調整後値（追加は新値）
採用値・式・丸め／採用理由・既調整との差／近似・限定・未評価／影響範囲
製品反映版・候補SHA／独立期待値・検証結果／未確認・再検討条件
```
