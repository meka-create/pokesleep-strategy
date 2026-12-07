# 保守13 C13-01限定独立検証・C13-02/03 メインスキル先行検証

調査日 2026-12-07 JST。対象 v183 / main `3f89078554fa2d668bf2816c398d43e1f8808e1f` (#315)。#313先行調査、#314実装、#315追加計画を再利用。アプリ・テスト・版数・保存・配信資産変更なし。ユーザー個別指示に基づく文書限定PR。保守13の全完了ではない。

## 1. 基準・検証手段・出典

- [#314 PR CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/47811573632) SUCCESS、[統合後CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/47812260126) SUCCESS、[公開入力](https://github.com/meka-create/pokesleep-strategy/actions/runs/47812260182) SUCCESS。753件×2、公開入力5件・93資産・Pages SUCCESSは既存報告。#315 [main CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/47812850510) SUCCESSを再確認。今回全回帰は再実行していない。Pagesの実ファイル直接照合・Android受入はこの記録で完了扱いしない。
- [pokesleep-tool](https://github.com/nitoyon/pokesleep-tool/tree/072c27baae610db4abda773a28ed12f144efdf47) の最新main同SHAを取得。src/data/pokemon.json、src/i18n/ja/skills.json、src/util/MainSkill.ts、PokemonIv.ts、PokemonStrength.tsを確認。固定上流663bf018からの更新有無を比較。MIT [LICENSE.md](https://github.com/nitoyon/pokesleep-tool/blob/072c27baae610db4abda773a28ed12f144efdf47/LICENSE.md) を確認。コード・大量データの取り込みなし。上流との一致は同一系統データとの照合であり独立実測ではない。
- [エナジー最適化ツール](https://simulator.tofumentalpapa.com/optimizer.html) 2026-12-03 v7.3の説明を取得。energy_data.json読込エラーのため実出力・内部JS・利用条件は未確認、転載なし。固定編成の実出力比較は残存。
- [検証Wiki：メインスキル](https://wikiwiki.jp/poke_sleep/メインスキル)、[食材セレクト](https://wikiwiki.jp/poke_sleep/メインスキル/食材セレクト)、[きのみバースト](https://wikiwiki.jp/poke_sleep/メインスキル/きのみバースト)、[おてつだいサポート](https://wikiwiki.jp/poke_sleep/メインスキル/おてつだいサポート)、[おてつだいブースト](https://wikiwiki.jp/poke_sleep/メインスキル/おてつだいブースト)、[いやしのはどう](https://wikiwiki.jp/poke_sleep/メインスキル/げんきエール/いやしのはどう)、[推定確率一覧](https://wikiwiki.jp/poke_sleep/ポケモンの一覧/食材確率・スキル発動確率の推定値一覧) の公開情報。参照日は2026-12-07。公式食材加算・EX出典は先行調査記録を参照。現行ゲームの全仕様を公式に検証済みとはしない。
- ローカルGit取得はDNS不可。GitHub接続で対象SHAのファイル取得、JSの機械比較、取得済みの純粋なCommonJSモジュールを隔離JS実行環境で評価（F1合法個体、withEvent、F3 adjust、skillValue、teamHelpYield、pot/tasty/draw）。合成データのみ。Node/ブラウザの統合回帰は独立再実行していない。全22スキルの全実行経路の動的テストではない。
- 正本 ROADMAP_LIGHTWEIGHT_MIDLEVEL_20261120.md、ROADMAP_CURRENT.md、DEVELOPMENT_EXECUTION_POLICY_20261113.md、Issue #302。固定げんき・発動天井なし・料理Lv70・有界探索・回復のエナジー二重加算禁止を維持。

## 2. C13-01 限定独立検証：PASS（修正差分の範囲）

F1 f1-b-base-rates-v1.js evaluate L153–185は有効枠数で食材率を均等分割し同食材の個数と確率を別に集約。F4 f4-m1-lite-energy-v128.js withEvent L165–185で各食材の期待個数に追加個数×当該食材の無条件抽選確率を加算。独立導出：pを全食材率、mを有効枠数、各枠の個数q_jとすると E_i=Σ_{j:food=i}(p/m)q_j、p_i=Σ_{j:food=i}p/m、E'_i=Σ(p/m)(q_j+b)=E_i+b*p_i。全食材合計の増加はb*p。旧比例配分は枠個数が違うと誤る。上流 PokemonIv.ts L468–514の枠別加算と整合。

実行した限定検証：
- 合法フシギバナ（食材確率.266、無補正、食材確率サブなし）Lv29/30/59/60・AAA/AAB/ABC/ABA、加算0/1/2の7×3=21ケースすべて一致。100help、Lv30ミツ2/トマト4、+1は39.9/66.5、計106.4。旧35.4667/70.9333。キー・各個数を独立枠列挙から比較。
- 別の合成配列6ケース（1枠、2枠同/異、3枠AAA/AAB/ABC）全一致。例p=.3、A2/A5/B4、+1でA=.9/B=.5 per help。ABC各2/4/6、+1で.3/.5/.7。総増加.3。
- 欠落rolls、NaN、和不一致、キー不一致は4/4 BLOCKED。p=0、空マップは受理。通常の加算0および対象外は基礎値を保持。未知補正で M1_EVENT_EFFECT_UNMODELED を実確認。
- 両EXの調整関数を6条件実行：食材得意、EX加算1.5、通常0/1/2では適用量1.5/1.5/2（加算せずmax）。食材基礎A=.8/B=.2、p_A=.2/p_B=.1、結果1.1/.35または1.2/.4。一致。EXイベント生成・好物/効果の全組合せは今回独立再実行せず、既存#314 EXテストを利用。
- F3 m3.adjustの実行で補正プロファイル、発動率.1→.15、Berry Burst Lv6+2→6、食材.5/.25→.625/.375を確認。非対象は不変。F3 UI app/e7-f3-prep-goals-v88.js L277–310→adjust→v124.calculate L105–124、F4 auto.propose L371→diverse selectTeams→itemRank L349–374、F5 midweek L221→productionRates/produce L349–408の実経路をソース追跡。補正値が食材・所持消費へ届く。
- #314にはF1境界、F3採用作戦、F4候補/最終、F5残り夕食、両EX・ブラウザ移行テストが存在。既存CIで成功。独立統合実行は未実施。既存期待値（F3目標17、F4食材18.75で料理成立、F5食材25で夕食成立）は実装記録を参照。今回はそれらを新規実行値として扱わない。

判定：C13-01の食材別配分差分に新規修正必須事項なし。限定独立検証PASS。F3の既存所持上限伝搬差（下記C13-03-02）、F5通常所持上限（E12-02）、未知補正（保守14）は別件。正式配信・Android実機受入・全統合の独立実行は未確認。保守12/14後に影響範囲再確認。

## 3. C13-02 全現行対応基礎データの機械照合

F1固定66種（f1-b-target-source-v1.json）＋legal-build-v2.js additionalFormsのアローラロコン/キュウコン2種＝68。全68種の上流同名種族のmainSkill/skill、skillRate、specialty、日本語スキル名、F1 skillMaxとskill-values maxLevelを照合：68/68一致、差異0、対象欠落0、当該基礎項目未確認0。上流isSkillSpecialtyはSkills/All、現行F4/F5/teamHelpStockCapも同じ。2stock 23種、1stock 45種。選択スキルのミュウ12候補も上流VersatileCandidatesと集合一致。ミュウは基礎データ一致とは別に選択時発動率・実際の評価が部分対応（後述）。全特殊合法ビルドの動的検証は未実施。

|スキル識別子（上流）|種族数|Lv上限|ストック1/2|効果量・作戦上の判定|
|---|---:|---:|---:|---|
|Charge Energy S|8|6|8/0|固定回復値一致、回復価値未算入・部分 A/D|
|Charge Strength M|4|7|1/3|一致・対応 A|
|Helper Boost|3|6|0/3|同タイプ異種数1～5全30値一致・対応 A/E|
|Charge Strength S (Random)|10|7|10/0|全7Lv範囲一致・対応 B|
|Ingredient Magnet S|6|7|6/0|一致、最終参考換算なし・部分 C|
|Energizing Cheer S|4|6|3/1|一致、回復価値未算入・部分 D|
|Cooking Power-Up S|6|7|4/2|一致、条件付料理評価・対応 A/E|
|Charge Strength S|6|7|6/0|一致・対応 A|
|Energy for Everyone S|3|6|0/3|一致、固定げんき代理・対応 A/D|
|Ingredient Draw S|1|7|0/1|一致、サンドパンの3食材集合一致・部分 E|
|Berry Burst|1|6|0/1|自身・味方個数一致・対応 A|
|Charge Strength M (Bad Dreams)|1|7|0/1|一致、げんき副作用未算入/睡眠のみ・部分 D|
|Tasty Chance S|4|6|2/2|一致、料理成功率状態・対応 A/E|
|Energy for Everyone S (Berry Juice)|1|6|0/1|回復値一致、副効果未算入・部分 D|
|Ingredient Magnet S (Present)|1|7|1/0|食材値一致、アメ副効果・最終参考換算なし・部分 C/D|
|Metronome|1|7|0/1|状態依存、未評価・未対応 F|
|Charge Strength S (Stockpile)|1|7|0/1|状態依存、上流に長期近似あり・未対応 F|
|Dream Shard Magnet S (Random)|1|8|0/1|平均値一致、エナジー加算なし・目的上対応 A|
|Extra Helpful S|3|7|3/0|一致・対応 A/E|
|Versatile|1|8|0/1|選択候補一致、かけら選択のみ生産許可・部分 F|
|Skill Copy (Transform)|1|7|1/0|状態依存、未評価・未対応 F|
|Energizing Cheer S (Heal Pulse)|1|6|0/1|回復・追加help量一致、回復部分未算入・部分 A/D|

合計22種類。機械比較で固定テーブル16種類全一致、Helper Boostの30値・Random Chargeの7範囲全一致、計18/22の数値量・範囲を照合済み。補助表のBerry Burst味方個数とHeal Pulse追加helpも上流と一致。上流のStockpile長期近似、Presentのアメ追加4、Berry Juiceの取得率、Versatile追加アメ等は現行非実装であり値の一致と扱わない。4種類（Metronome/Stockpile/Transform/Versatile）は状態依存の完全効果量照合未完。最大Lvは全22一致。上表の目的上の計算対応10・部分9・未対応3（状態依存未評価を明示）。既知の共通近似は全スキルに残るため「対応」は厳密実行検証のPASSではない。部分/未対応12。基礎データ差異0は独立実測と区別する。

## 4. C13-03 共通計算と種類別評価

### 共通
F1 evaluate L130–145：発動率=trunc4(基礎率×性格補正×(1+.18×サブスキル重み和)) は上流PokemonIv.ts L195–211と同構造。速度、キャンプ、Lv、性格、サブ、リボンと分離。F4 withEventで発動率×イベント倍率、EX同種はmax、1上限、EXメイン+1とイベントLv加算はスキル上限でclip。実行で.1×1.5=.15、Lv6+2→6。既定の発動天井/げんき時系列なしを維持。Allの対象条件、特殊なスキル食材倍率等は保守14へ。F4 held stockを回収境界で消費、F5通常所持上限差はE12-02、min(cap,n*p)上振れはF13-01。回復の性格・受取側条件は固定げんき下で実時間効果に変換しない。スキルLv補正と発動回数は区別。サブLv上昇の二重加算をしない（実スキルLv入力）。全合法・全イベント実行境界は未確認。

### 種類別経路
F1 skill-values、F4 candidate f4-c-diverse-candidates-v125.js / final f4-c-item-aware-rank-v101.js collect、F5 midweek directSkillPerHelp/produce/applyPrepCast、睡眠 auto.nightScores の該当箇所を追跡した。F3採用作戦 v124 は通常おてつだい食材の保守的控除のみで、スキル食材・支援を確定控除しない（既定方針）。F3スキルを使う料理成立評価はF4/F5側。
- Charge S/M/Random：直接エナジーは候補・F4/F5最終・睡眠評価に実Lvで反映、FBを効果に1回。実行 Lv7・FB60%で5140/10973、Random Lv1 FB0=500。Randomは各151点のceil平均、上流平均後ceilと端数差 B。発動期待1回当たりで比較。Bad Dreamsは睡眠のみ、直接効果あり、味方回復コストは固定げんきの前提差 D。日中候補除外を維持。
- 回復：auto.assessHealer L47–75 は全体回復系（ツボツボ派生含む）の効果×発動率×固定高げんきhelp、適格性・主副・回復優先を分離。rankingScore L234–242 は回復を総エナジーに足さない。自分・ランダム回復を同じ主ヒーラーと見なさない。性格や回復対象による時間変化を無理にエナジー換算しない。受取側補正・実回収・ストックでの閾値差はF13-01に引継ぎ。
- Berry Burst：候補/最終/睡眠の各team unitで自身30×自身単価＋味方5×味方4匹単価和（Lv6）。単価100・味方計400なら5000、実行一致。通常きのみ個数・きのみ数Sはスキル個数に重ねない。ジュカインが対象。派生のDisguise/Draco Meteor等は現行68種に含まれず、対応漏れとしない。外部実出力比較は未実施。
- Extra Helpful/Helper Boost/Heal Pulse：F1 teamHelpQuantity/Yield/settleTeamHelpは受取側の調整済み生産率を使用。ランダム1匹（自身含む）を5匹等分、ブーストは同タイプ異種数に依存し全5匹、Heal Pulseは自分以外2匹を等確率近似。実行1発、全員1helpあたり100エナジー、A .5/B .25個、Lv7サポート12help→1200/A6/B3、Lv6同タイプ3種ブースト8×5=40help→4000/A20/B10、Lv6パルス4×2=8help→800/A4/B2。一致。即完了分から追加スキル発動を再帰加算しない。食材バッグの余裕で按分、F4/F5で別枠加算。F4/F5実行状態の重複・上限・切替・週境界はE12-02/F13-01に引継ぎ。ラティオス同伴追加効果は今回の68種にラティオスなし。特別ポケモン制約の全例・睡眠境界の実行確認は残存。
- 料理チャンス・鍋拡張：共通M1 expectedTastyCast/potCast、候補の料理成立/最終の料理エナジーへ反映。実行2stock、期待発動1、料理チャンスLv6→0/10/20ptの確率.25/.5/.25、鍋Lv7→0/31/62個も同率。既存カーネルの料理後リセット、日曜基礎鍋2倍・キャンプ処理、料理成功の期待値は先行検証と整合。持越し歴史再演はE12-01。実発動分布はF13-01。
- 食材セレクト：サンドパンのpoolはpumpkin/corn/potato（順序差のみ）。F4候補・最終/F5でdrawを料理成立確率として扱う。2stock期待1、各発動確率.5、抽選3食材、Lv7 18個、必要A18なら1-(1-1/6)^2=11/36、A18+B18なら2*(1/6)^2=1/18、実行一致。3機会上限・普通食材優先は保守的近似B、持越し・料理履歴はE12-01。F3確定控除しない。
- 食材ゲット・Present：F1値は一致、候補supportWeightは考慮するが最終F4/F5には基礎食材エナジーの参考換算なし。下記C13-03-01。アメやゆめのかけらをエナジーに足さない。Presentの副効果は非エナジーなので実用上の優先度低。Dream Shard Randomは目的上0エナジー（量の評価・表示は別）。
- ミュウ：legalは12候補を認識するがF1発動率null、adapterはDream Shard Random選択のみ通常生産を許可。上流getMewSkillRate L308–323には選択別の推定値あり。現行基準の未対応明示を維持、拡張の採否はF13-02。Versatile追加アメや追加効果の成功率の完全評価は未実施。
- Stockpile/Metronome/Transform：context requiredでF4/F5直接値なし。上流Stockpileの長期平均、最適化ツールの25%吐出し/9回上限近似・コピー元期待値は参考候補。固定編成で価値・ループ除外・Lv上限・対象・副作用を比較してから採否。全未対応スキルを自動実装しない。

## 5. 新規指摘・既存工程への引継ぎ

### C13-03-01 食材ゲットSの参考換算欠落（中、C、Chat候補）
対象カメックス等6種、デリバード1種。f4-c-diverse-candidates-v125.js L17–59, L191–201では食材ゲットLv/発動率を候補レーンに使用。f4-c-item-aware-rank-v101.js collect L165–191では直接、支援、Burst、Tasty、Draw、Pot以外skillUnpricedへ。f5-midweek-v119.js L314–408でも換算なし。ロードマップは出典確認済み抽選対象の基礎エナジーを別枠で参考換算と規定。例：Lv7標準24個×1発、抽選対象食材の平均基礎エナジーを仮に100とする合成条件なら参考2400、現行0（実ゲームの平均100を主張しない）。Presentなら17個→1700、アメは0エナジー。推奨：抽選対象の根拠と解放済み食材の扱いを確定、独立の参考値とし、同一食材を料理成立・バッグ・余剰加点に同時投入しない。候補/最終/F5/睡眠の同一方針、未評価表示、イベント倍率/FBを適切な位置で確認。備蓄目標の確定控除はしない。採否・算入か参考別表示かは管理会話判断。回帰：Lv1/7、標準/Present、未知抽選対象、発動0、通常/EX、候補順位・最終エナジー重複なし。抽選根拠が確定すれば局所Chat、状態横断が必要ならWork。

### C13-03-02 F3の補正後所持上限の伝搬差（中、C、Chat候補）
F4 shared withEvent はprofile.carryLimitを更新するがratesByTeammateBonus内のcarryLimitは元の値のまま。F4/F5はprofile.carryLimitを読む。F3 v124.calculate L109–124 はrate.carryLimitを読む。app/e7-f3-prep-goals-v88.js L277–310で調整後profileを実際に渡す。取得ソース実行でbase50+イベント5→profile55、rate50を確認。独立合成：1helpで計2item（食材1、きのみ1）、30help、開始空なら正しい期待食材27.5、旧25（他条件一定、丸め前）。増加補正では備蓄目標を保守的に過大見積り。シアンEXメイン+5・イベントcarryAdd/Mul・全体補正にも関係。C13-01の食材配分修正そのものとは独立。F3で調整済みprofile値を参照、または共通境界で値の契約を統一する局所修正を推奨。F3控除・F4/F5の同条件一致、通常/両EX・補正なし/あり・バッグ上限・採用鮮度を回帰。保守14に重複修正がある場合はそちらへ統合。F3統合での備蓄差は未独立実行。

### F13-02 ミュウ選択スキル評価と状態依存3種（中～低、F）
対象ミュウ、フワライド、トゲキッス、メタモン。f1-b-base-rates-v1.js L170–182、f4-f1b-roster-adapter-v1.js L64–87, L122–140、f1-c-skill-values-v1.js CONTEXTUAL。上流Mewは選択ごとの推定率を区別（例ランダムCharge/自己回復6.4%、全体回復3.37%、Burst2.84%、他一部4%）。100eligible helps・天井なし・上限前の合成例で6.4回と2.84回を同一率にできない。現行Mewのrate nullは明示的な部分対応でありデータ誤登録ではない。Stockpile上流Lv1長期平均644.3は現行未評価、実ストック状態ごとの保証ではない。コピー/メトロノームは再帰やチーム構成依存。今の対象個体で実用影響を確認し、根拠が十分で単純な評価だけ追加するか管理判断。全組合せ不要、合法合成固定編成・選択Lv上限・追加効果・イベント・コピー禁止/再帰防止・候補/最終・未評価表示を回帰。Stockpileの単純平均採用はChat候補、ミュウ選択拡張・コピー/メトロノームの横断実装はWork候補。採否未確定、無理に全対応しない。

### E12-01 / E12-02 / F13-01 / 保守14（E）
- E12-01：食材セレクト料理成立・準備スキル履歴再演。F4/F5 draw期待値の直接テストは上記。既知のpot/tasty残差を既存工程で解消。
- E12-02：通常F5 productionRatesのeligibleHelpsが通常はhelp全量、EXのみ所持制限。既知の差異を再確認。F4/F5回収前後の支援/直エナジー/食材/スキル上限を同起点で比較する。Wikiには満杯後の一部抽選の記述があるが独立実測・実装採否未確認。厳密仕様と軽量近似の差を既存工程/F13-01で評価し重複修正しない。
- F13-01：n=10,p=.1,cap1期待.65132156 vs 現行1、cap2期待.91522263 vs 現行1。天井なし独立Bernoulli前提。保守12後の固定編成で影響確認、採否はWork。ヒーラー閾値/料理成立/チーム支援/睡眠に横断する。
- 保守14：イベントAll対象の扱い、スキル食材倍率（上流PokemonStrength.ts L669–680の同種max/切捨て）、未知イベント効果の明示・安全性。現行withEventの対象はspecialty厳密一致。Allが通常の3特性対象となるか公式条件確認後、保守14で扱う。C13-01の安全停止を壊さない。
- 固定編成の外部実出力、F4/F5同起点、通常/両EX・イベント・回収時刻・各スキルの全統合実行は残存。外部ツールの時系列・発動天井・Lv上限の説明差はD。上流やWikiの情報だけで実ゲーム保証としない。

## 6. 結論・管理会話へ

C13-01修正差分の限定独立検証PASS。C13-02基礎項目68/68・効果量18/22一致、部分/未対応12（軽量版の計算対応10/22）、全状態依存効果・特殊合法ビルド・独立実測の照合は未完。C13-03は22種のソース上の評価経路を分類し、純粋関数の代表実行と新規候補2件・状態依存候補1件・既存工程への引継ぎを整理。Chat先行調査範囲の実施済みと修正/独立実行完了を明確に区別。全スキルの全経路実行、外部実出力、後続修正は未完。C13-01実機・正式配信の既存管理ゲートは維持。修正・後続工程へ自動着手しない。保守10文書限定簡易CIを適用、アプリ資産/版数更新・全体回帰・Android再受入なし。正式順序：保守12→保守14→保守13残存修正・比較検証→保守09最後の統合独立監査・最終実機受入→安定版。個人データ不使用。
