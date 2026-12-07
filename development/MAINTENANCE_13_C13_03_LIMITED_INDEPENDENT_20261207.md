# 保守13 C13-03-01・C13-03-02 限定独立検証（v185）

2026-12-07 JST。対象 main e22b3a16ec8214145c9523cc3dcce3e3131a883e（着手時一致）。PR #317/#318 全変更ファイル差分取得、現行ソース追跡。実装会話とは独立したChat。アプリ・テスト・版数・保存形式は変更しない。C13-01は既存独立PASSを維持し影響範囲のみ。保守12/14/F13-01/02の先取りなし。

## 判定
- C13-03-02：PASS（限定独立検証）。公開資産直接照合・Android受入は別ゲート。
- C13-03-01：修正必要。基礎計算、F4固定編成最終評価および代表探索、F5固定編成の予測分離は確認済み。ただしF5週最終未回収期間の参考価値過大計上を実関数で再現。F4探索にも終端評価不整合をソースで確認。保守13全体未完。安定版判定なし。

## 方法・証跡の区別
GitHub取得の固定SHA実JSを隔離V8環境でロードし、合成入力で実関数を実行。既存テストの入力構造は利用したが、基礎所持48、倍率1.25、Present Lv4/5、発動率.03/.25、週終端等の別条件を設定。全体回帰は再実行せず。ローカルGit DNS失敗、公開URL・JSの外部取得不可のためNode統合全環境・Chromium新規実行・正式配信バイト照合・Android実機は未実施。実ボックスを使用せず、合成プロファイルによる検証であり全実個体組合せを主張しない。

## C13-03-02
30help、食材/きのみ各1、合計60個。上限50→食材25、上限55→27.5。料理80個−食材期待値を切上げて55/53。独立合成F3 calculate実行で一致。旧rateのみ50→55、profile55/rate50→53、profile60→50、profile54→53、12help非飽和→68、null/NaN/0/Infinity→BLOCKED。不正rateだけの優先参照単独分離は他個体fallbackも不正だったため未確認（ソースではprofile優先）。

実時計・実event/adjust/stockpile/calculate使用の追加10条件（基礎48、既存条件と異なる容量）:
| 条件 | 補正上限 | 目標期待/実測 |
|---|---:|---:|
| 通常 |48|56/56|
| 対象+5 |53|54/54|
| 全体+5 |53|54/54|
| 対象1.25倍 |60|50/50|
| 対象外 |48|56/56|
| ワカクサEX |48|56/56|
| シアンEX |53|54/54|
| シアンEX+対象+5 |58|51/51|
| 補正済み基礎56+5、40help |61|50/50|
| 12help非飽和 |53|68/68|
全10一致、全入力不変。f3/f3-adopted-opening-v124.js calculate 106-126付近でprofile優先、undefinedのみrate互換、明示不正停止。共通withEventで一度補正、F3実備蓄に伝搬。キャンプ/所持サブスキルの基礎容量生成そのものは既存F1証跡に依存（追加実行は補正済み容量）。F3回収・食材種類別配分・保存/鮮度経路を差分で変更していない。C13-01/関連回帰は既存CI。新規問題なし。

## C13-03-01 基礎
app/e7-master-v122.js のingredientsとstrengthからキー単位で独立抽出。leek185,mushroom167,egg115,potato124,apple90,herb130,sausage103,milk98,honey101,oil121,ginger109,tomato110,cacao151,tail342,soy100,corn140,coffee153,pumpkin250,avocado162,nuts112。20名称一意、合計2863/20=143.15。辞書外非食材除外、unknown/dummy除外、欠損/名称重複/ゼロ/NaN/Infinityはnull。マスタ更新追従・固定数値なし、解放集合不要。f1/f1-c-skill-values-v1.js averageIngredientEnergy/ingredientMagnetReference実関数。
標準Lv1-7=6/8/11/14/17/21/24、Present=4/6/8/10/12/15/17。全7Lv×2派生×0/.5/1/2/1.25回×平均100/143.15の140/140一致。平均100 Lv7 0/.5/1/2回=標準0/1200/2400/4800、Present0/850/1700/3400。143.15のLv1/4/7各1回=標準858.90/2004.10/3435.60、Present572.60/1431.50/2433.55。Lv8・食材セレクトはnull、アメ副効果なし。FB/料理倍率等を参考価値に掛けない。イベント/EXの補正済みLvとrateを各経路が利用（既存CIの通常/両EX/イベント実行証跡を再利用、新規全組合せ実行なし）。未対応固有補正は保守14。

## F4/F5経路・独立結果
- diverse-candidates: 旧Magnet supportWeight除去、magnetをdirectとは別に候補/チーム/hybrid/skill/actionEnergyへ加算。selectStates/rankEnergyとstrategyFrontierに伝搬。候補の窓別carry/cap近似と最終回収モデルの粒度差あり。healer-search windowSkills/beamにmagnetReference、item-aware-rank collectで当週回収のみ、最終比較/withoutExtras/余剰再評価はenergy+reference。autoは主副/単独/代替/独立探索で比較指標、expectedEnergyは予測のみ。睡眠はwithEvent適用後、夜間時間/所持/capを使用。手動睡眠の選択契約変更なし。
- F4固定編成の実rank（searchのみ固定）：Present Lv4、発動率.03、help3600秒、FB30、当週の回収のみ。7朝×10help、7昼×13.333…help、6夕×13.333…help、6夜×7.5help=288.333…help、.03=8.65回、×10×143.15=12382.475。実値12382.475、未評価8.65回。平均null→143.15でenergy9531.667→9531.667、endingBagExpected136.167→136.167、全slots同一、直接skill0。料理なし合成条件。実rank+実healer-search+diversity：Present Lv5、.25、他より通常berry92対100、日中採用0→21窓、参考48098.4、予測136166.667→133526.667（チーム変化による差）、withoutExtras参考48098.4。夜4h selectNightは[2,3,4,5,6]→[7,2,3,4,5]。候補/最終/睡眠順位に反映。追加食材の実投入が変わる料理あり固定比較は新規実行なし、既存CI/ソースで確認。F4最終回収は終端除外を確認。
- F5：withEvent後のliveProfiles、teamValue・diversity・rank・strategyFrontier・comparePath・主副/単独・withoutExtras/独立探索に別枠伝搬。produceのmagnetはstock/berry/skillEnergy/meal/台帳に算入しない。通常F5のeligibleHelpsに所持上限が適用されない既知E12-02は別扱い。future night保護・手動・過去/活動中を差分で変更していない。
- F5実reference固定結果：11/22 18:00/23:00、11/23 00:30 JST（now+5min）で同じチーム/料理/全slots/保存map不変、meanあり/なしの予測は各7466.667/2911.111/1750で一致。最終夜だけ磁石の合成個体を含むと参考6871.2/6871.2/6012.3を計上（下記指摘）。既存CIのF5昼順位変化・採用・保存保護テストを再利用。独立探索の全戦略・合法実ボックス・全補正複合は未実行。
- app/e7-f4c-integrated-v112.js drawEnergy 471/487-489：週間予測の内訳合計と参考値表示は別、正値/未評価時のみ文言。参考値を永続保存する新項目なし。F3・バッグ・料理・余剰・過去実績に仮想食材を追加する差分なし。既存Chromium移行テスト差分とCI利用。新規実画面・実機移行未確認。

## 新規指摘
### C13-03-01-I01（重要・修正必要、実関数再現）
SHA e22b3a16ec8214145c9523cc3dcce3e3131a883e。f5/f5-midweek-v119.js reference 内 productionRates/produce 356-370,393-409、search 503-512,576-577,605-607。時計index28は FINAL_NIGHT_TRUNCATED（日曜24:00〜翌04:00）。次の回収は翌週、当週参考0がF4 item-aware-rank collect(i>1)との契約。F5はPREVIOUS_WEEK_SLEEPのみ除外し最終夜の発動を即加算。
再現：合成7個体、p6のみ標準Lv7・Skills、help3600秒、chance.5、carry100、食材生産0、berryItemsPerHelp .5、最終夜チームp2,p3,p4,p5,p6。日曜18:00または23:00在庫時点、実referenceで最終夜4h→min(2,4*.5)*24*143.15=6871.2（期待0）。月曜00:30在庫時点（当週終了前、残3.5h）→1.75*3435.6=6012.3（期待0）、status PROVISIONAL、anchorIndex28。平均nullで未評価1.75回（期待0）、予測1750・全slots・保存不変。EXやE12-02の所持上限に達しない条件なので既知不具合と独立。F5参考値過大・自動睡眠/比較の順位バイアスリスク。直接予測・在庫破壊は再現なし。
推奨：当週の実回収境界でreference/unpricedを評価。最終夕から最終夜（最後の回収後）も対象。過去/活動中保護を維持し、既存の窓別ストック近似改善F13-01とは分ける。回帰：日曜夕/深夜anchor、通常/両EX、標準/Present、未評価、固定編成予測/台帳/在庫不変、当週回収できる夜との対照、候補探索。Chat/High第一候補（境界局所修正）、状態持越し全面変更が必要ならWorkへ。

### C13-03-01-I02（中・ソース確認、実順位反例未取得）
同SHA。f4/f4-c-healer-search-v100.js search 357-360: magnetReferenceはcarryまたはindex28のみ除外。index27(日曜18:00〜24:00)は最終回収直後で翌週まで回収なしにもかかわらず候補beamへ加算。独立期待：ここだけ磁石が発動しても当週参考0。例：1回×3435.6が候補比較に加算され得るがitem-aware最終評価は0（最終回収後collectなし）。最終rankは正しいが候補枝刈りの偏りの可能性。auto夜間screenは最終夜4hにも同じmagnetMeanを渡し、F5も選択更新時に同様。これは睡眠選択の既存代理尺度との関係を要確認（実順位悪化は未確定）。I01と共に回収境界の一貫性を確認・局所修正推奨。候補beamと最終比較、最終夜/通常夜、手動維持、保守08/07独立戦略、追加食材有無。F13-01の一般ストック改善やE12-01/02の重複登録はしない。Chat/High、横断化する場合Work。I02はソースでの境界差であり全編成の実害を断定しない。

## CI・配信・残存ゲート
既存PR #318 head 67f70ae51f7cb8752a4dd237e0cd535d0d19ecf1、run47826959019/job146655655491：759/759、fail/cancel/skip0。main run47828304047/job146660242354：759/759、fail/cancel/skip0。main公開入力 run47828304192/job146660241757：5/5、93資産、v185。Pages dynamic SUCCESS。既存Chromium移行テストと回帰を新規独立実行扱いしない。公開URL/対象JSの取得不可（GitHub connectorは利用可、コンテナDNS失敗）で正式配信直接照合は未確認。v183〜185 Android未確認。運用中作戦を壊さないよう更新・PWA起動・ボックス/在庫/採用作戦・未来手動睡眠の維持・参考値と予測の区別を最新版で確認、F3/食材配分・再提案・自動/手動睡眠は必要に応じ未採用プレビューで確認。修正必要のため受入は管理会話が修正後最新版で集約することを推奨。内部算術の実機再現は不要。ユーザー承認なしにPASSとしない。

保守12 E12-01/02、12-C/B/D/E/F/G、14、F13-01/02、外部固定編成比較は残存。正式順序：今回指摘修正・限定再検証・受入→12→14→13残存修正/比較→09統合最終独立監査/最終実機→安定版。今回の独立証跡は有効範囲で再利用。文書限定簡易CI/main/Pagesは本記録PRの結果で判定。後続自動着手なし。
