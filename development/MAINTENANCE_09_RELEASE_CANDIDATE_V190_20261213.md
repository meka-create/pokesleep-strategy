# 保守09 第8工程 8-A　正式公開候補 v190（2026-12-13 JST）

**2026-12-14 JST 最新管理確定：第10工程 Android集約実機受入PASS・v190安定版確定。全10工程完了（10/10）。** [正式root](https://meka-create.github.io/pokesleep-strategy/) v190、97 PWA資産。監査A〜L全12分野PASS、7指摘解消、必須未解決0。第9工程正式公開と第10工程の代表実用受入を完了。従前の「第10工程未実施」「安定版未確定」等は履歴。本決定を優先する。

[ユーザー実機受入・管理判定](https://github.com/meka-create/pokesleep-strategy/pull/356#issuecomment-7676238652)：Pixel 7a Android17 正式root PWA。10分類すべてPASS（更新・保存保持、イベント/フィールド、準備/在庫/実績、UI-02画像入力、UI-01処理中表示、週間/再提案/睡眠、BOX/ミュウ/除外、画面/通知/復旧、オフライン、日付/週境界/通常運用）。ユーザー備考「大体PASS。詳細は実用しながら確認していく。睡眠編成カードの自動と手動の切り替えボタンデザインがダサいのだけ気になった。」代表実用操作の受入として合格、詳細全条件を実機網羅したとは扱わない。未確認詳細は通常運用で確認、既存PC独立証跡を継承。自動/手動切替ボタンの外観は非阻害UI改善候補（未着手、別途仕様・実装承認）。機能不良とは区別し、安定版確定を妨げない。追加製品変更・全面監査は実施しない。

正式公開製品 971aaa68e0e8ba6e67a3219efd22481ed856bc68 / tree 3fa947d800d96625f6243921bbe80663a41798f9。最終PR/main各820/820、公開入力97、Pages成功、実配信97/97一致。公開完了文書コミット aea60f6213787c46fcb2ee47ffca7466565a541f の[CI実ログ](https://github.com/meka-create/pokesleep-strategy/actions/runs/49135108329/job/151146947259) もfull820/820、失敗/取消/skip/TODO各0、v190/97資産、[Pages](https://github.com/meka-create/pokesleep-strategy/actions/runs/49135106308) SUCCESS。文書直接pushは一意のmerge PR証跡がないためCIが安全側fullに分類した（手動再実行ではない）。安定版完了記録も文書のみで製品・試験・公開資産を変更しない。公開製品SHAと管理記録後main HEADを区別。既知制約は維持する。

---

**以下は第10工程完了前の履歴。**

**2026-12-14 JST 最新管理確定：第9工程 v190正式公開完了（9/10）。** [正式root](https://meka-create.github.io/pokesleep-strategy/) はv190、97 PWA資産。第1〜8工程完了・監査A〜L全12分野PASS・7指摘解消・必須未解決0を維持。ユーザー承認済み第9工程9-A〜F全ゲートPASS、9-G管理完了処理。第10工程Pixel 7a Android17集約実機受入・安定版確定は未実施。v189正式版・第9工程承認待ち等の従前記載は履歴。本決定を優先する。

[最終PR #356](https://github.com/meka-create/pokesleep-strategy/pull/356)：base 6348e80f3f0654236a106dffa1098d937ee0d482、固定head 14b3444475788539383a8bcb85eb02855fb98de1、予定merge f30cd326c387f3517b2c2eb7a6ecb5edb2b0483d、実公開main 971aaa68e0e8ba6e67a3219efd22481ed856bc68、最終候補/予定/実統合tree 3fa947d800d96625f6243921bbe80663a41798f9 完全一致、親順base→head。最終PR [CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/49133461827/job/151141733251) と [main CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/49134076679/job/151143690602) は各820/820 PASS・失敗/取消/skip/TODO各0、実checkout一致。 [Verify publication inputs](https://github.com/meka-create/pokesleep-strategy/actions/runs/49134076750/job/151143690921) 同一main・v190/97資産・5/5 PASS。[native Pages](https://github.com/meka-create/pokesleep-strategy/actions/runs/49134075225/job/151143759823) 同一SHA deployment SUCCESS（01:27 JST）。[配信照合・管理判定](https://github.com/meka-create/pokesleep-strategy/pull/356#issuecomment-7676064102) PASS：01:34:26/01:34:49 JST キャッシュ回避/通常双方root HTTP200・index同一・v190、97/97 HTTP200・SHA256一致、SW本体別枠一致、manifest/参照/追加4資産整合、未取得・不一致0。以後の完了記録は文書のみ、公開済み製品・試験・資産を変更しない。製品公開SHAと管理記録追加後のmain HEADを区別する。

### 第9-F 実配信照合の補足
Local報告を管理受理（管理Chatによる配信バイト直接再取得ではない）。固定commitがLocalに未取得だったため固定treeの各blob IDと一致したLocal Git内容を比較元に使用。SW FILES重複なし97件、両取得97/97一致、別枠e7-sw-v50.js一致。application-versionとSW CACHE v190、登録先同名、scope ./。manifest e7-manifest-v50.webmanifest、id ./U5_Integrated_20261109_v50_E7.html、start_url/scope ./、クエリ付きmanifest/アイコン2件も一致。UI-01 app/e7-proposal-worker.js、UI-02 app/e7-stock-import.js・app/e7-stock-worker.js・app/e7-stock-features.json 一致。開始終了remote main不変・作業ツリーclean、読取専用、CI再実行・保存操作・Android受入なし。指定Sol6.2 Lowに対し実績Astra6.3 Low、高速OFF確認不能。決定論的バイト照合のため今回限り管理許容、再実行不要。約1分45秒、共有週残89%、個別消費不明。証跡ファイルなし、Localスレッド01a27040-435a-7c03-ba2a-b43bf50090bfの実行履歴のみ。第10工程では通常利用の代表操作を優先、実データ破壊や全PC合成条件の重複実行を求めない。未確認条件はPASS扱いしない。

---

**以下は第9工程完了前の履歴。**

**2026-12-14 JST 最新管理確定：UI-02内部完了・8-D再確定。第1〜8工程内部完了（8/10）、監査A〜L全12分野PASS、旧6件＋UI02-I01の計7件解消、必須未解決0。** 正式main `6348e80f3f0654236a106dffa1098d937ee0d482`・v189維持。第9工程main統合・v190正式公開はユーザー着手承認待ち、第10工程Android受入・安定版確定は未着手。旧94資産候補・UI-02未完了・画像待ち記載は履歴。本決定を優先する。

[PR #355](https://github.com/meka-create/pokesleep-strategy/pull/355) を固定head `40b8441239617f54c07e73553d72e6af38301f73` でintegrationへmerge。base `dfca1fd2c2aa8b761e18916f13eaa5732a7e4e45`、予定merge `57d156938a49ea10b71bae30112268d2df4a6e3f`、実統合 `2b2fba75d7101167847baec2e8121cd211fad2e9`、候補・予定・実統合共通tree `3c4a594f0e9b56e385de4f15961cdf6b9d385056`、親順base→head直接確認。 [最終CI実ログ](https://github.com/meka-create/pokesleep-strategy/actions/runs/49131080332/job/151134088923) 予定SHA checkout・820/820 PASS・失敗/取消/skip/TODO各0・v190公開入力97資産。管理文書のみ追加して再固定（自己参照SHAは記載せず、実HEADと差分で照合）。[独立PASS管理記録](https://github.com/meka-create/pokesleep-strategy/pull/355#issuecomment-7675767348)、[最終監査記録](MAINTENANCE_09_FINAL_INDEPENDENT_AUDIT_V190_20261213.md)。

現行公開入力97資産は8-Aの93資産にUI-01 Worker 1件、UI-02の app/e7-stock-features.json・app/e7-stock-import.js・app/e7-stock-worker.js 3件を加えたもの。旧93/94資産記録は履歴。正式root・manifest ID/start_url/scope・SW登録先・保存キー維持。旧画像/正解/証跡は未収録。製品と試験の固定基準は上記実統合tree。管理文書更新後のintegration HEADを第9工程の固定候補として扱う。

---

**以下は従前の決定・検証履歴（最新管理確定を優先）。**

**履歴（8-A初回候補）**：8-DでUI-01を含む最終候補に更新済み。初回93資産からWorker1資産追加で最終94資産。最終基準・監査結果は [8-D記録](MAINTENANCE_09_FINAL_INDEPENDENT_AUDIT_V190_20261213.md) を参照。本記録の初回SHAと93資産一覧は当時の証跡。

## 基準と固定条件

- 正式版は [main の v189](https://meka-create.github.io/pokesleep-strategy/)（6348e80f3f0654236a106dffa1098d937ee0d482）。v190 は内部候補。
- 第1〜7工程は内部完了、必須未解決指摘0件。第7工程統合 80138de9883b0e12c8307b56a926d22a3e215624、検証済み tree fed2feb3d5cab52c91b1d79716af0f406502bda4。[工程CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/49095069944/job/151020082399) は813/813、失敗・取消・skip・TODO各0、限定独立再検証合格。
- integration/maintenance-12-14-13 の base b4c6c89cbaa0df315ae3baeaa261d018576a62bc、tree e6a46e822ed4ef8f550b18de6884d22c420cd300。main 比40先行・遅延0。第7工程統合後の差は管理文書4件のみ。
- この記録を含む候補SHA・予定マージSHA・両tree・CI実checkoutと集計は同じDraft PRの本文に記録する。base維持、両tree一致、予定マージでの自動全体回帰合格が候補固定条件。管理承認・内部統合後のintegrationで同一内容を確認し、別セッションの8-B監査基準とする。

## 公開構成と互換性

製品差分は index.html の application-version（v189 → v190）と e7-sw-v50.js の CACHE（pokesleep-strategy-root-v189 → pokesleep-strategy-root-v190）の2行。F1/F3/F4/F5、飽和二項分布、ミュウ、フワライドA案、提案対象外と手動睡眠、再採用時の備蓄目標、空配列と未設定の等価性、保守14・ホリデー2026を含む機能実装は第7工程から不変。localStorageキー、在庫・実績・履歴・安定個体IDの保存処理も不変。

Pagesはmain直下のindex.html。公開検証は読取専用、CI条件・配信方式は変更なし。e7-manifest-v50.webmanifest は原文維持。ID ./U5_Integrated_20261109_v50_E7.html、start_url・scope と SW 登録scope は ./、表示名「作戦室」とアイコンも維持。旧入口 e7-preview/ と dist/index.html はなし。SWの待機・有効化・旧キャッシュ整理は維持。

## 自己検証（Local、合成データ）

- npm run build 合格。SWのFILESは93件、重複・不正パス・欠落なし。mainからbaseまでの製品変更32件すべてを収録。HTML直接参照、画像・アイコン、src/master.js・recipes.js と間接取得のF1固定JSON 2件を確認。開発用fixture・テスト・調査資料・個人データの追加なし。
- 公開ガードとオフラインfetchのNode試験は8/8合格。node --check はSWと収録JS 49件で合格。
- tests/preview_browser_f6_release.py はv189をmainの実物に固定し、既存のv172からの更新経路にv189→v190を追加。Chromiumで待機中のv189維持、旧画面終了後の世代交代、オフライン再起動、manifest同一性、保存文字列一致を確認。Windowsの試験サーバーで接続中断ログあり、全アサーション合格。
- 別途ローカルの /pokesleep-strategy/ でオフライン時の作戦・準備・ボックス各iframeの本文表示と93件全件のfetch成功を確認。

## 引継ぎと制約

第7工程で原典待ち中にOFF→ONとした際、5秒以内に推薦要素が出ない事象を1回観測。単独9回・同順一括1回の再試行は全成功。誤候補・保存破損なし、原因未特定。必須未解決指摘には含めず、8-Bで非同期処理が最新状態を反映するか確認し、第10工程の実機確認へ引き継ぐ。

8-Aでは実データ・実機を使用していない。計算の全面独立検証を含む8-B、候補の内部統合、第9工程main統合・正式公開と配信後照合、第10工程Android受入・安定版確定は未実施。

## 公開入力一覧（SWのFILES順、登録スクリプト自体は別）

1. `index.html`
2. `e7-manifest-v50.webmanifest`
3. `app/U2_Prep_Local_Ingredients_20261109_v50_E7.html`
4. `app/U3_Strategy_UI_20261109_v50_E7.html`
5. `app/U4_Box_Preview_20261109_v50_E7.html`
6. `app/e7-select.css`
7. `app/e7-select.js`
8. `app/e7-feedback-v66.js`
9. `app/e7-feedback-v66.css`
10. `app/e7-event-delete-v71.js`
11. `app/e7-inventory-scope-v78.js`
12. `app/e7-e1-core-v84.js`
13. `app/e7-footer-nav-v84.js`
14. `app/e7-f2-event-catalog-v1.js`
15. `src/master.js`
16. `src/recipes.js`
17. `app/e7-master-v122.js`
18. `app/e7-recipes-v122.js`
19. `f3/f3-prep-optimizer-v1.js`
20. `f3/f3-stockpile-v120.js`
21. `f3/f3-adopted-opening-v124.js`
22. `f3/f3-m3-event-v131.js`
23. `app/e7-prep-settings-v120.js`
24. `app/e7-f3-prep-goals-v88.js`
25. `f1/f1-b-legal-build-v2.js`
26. `f1/f1-b-base-rates-v1.js`
27. `f1/f1-b-target-source-v1.json`
28. `f1/f1-b-help-traits-v1.json`
29. `f3/f3-b-production-scenario-v1.js`
30. `f4/f4-chronological-core-v1.js`
31. `f4/f4-f1b-roster-adapter-v1.js`
32. `f4/f4-b-game-week-v1.js`
33. `f4/f4-b-e7-readonly-v1.js`
34. `f4/f4-c-healer-policy-v100.js`
35. `f4/f4-c-diverse-candidates-v125.js`
36. `f4/f4-c-healer-search-v100.js`
37. `f1/f1-c-skill-values-v1.js`
38. `f4/f4-c-cooking-skills-v102.js`
39. `f4/f4-m1-lite-energy-v128.js`
40. `f4/f4-c-item-aware-rank-v101.js`
41. `f4/f4-c-stable-box-ids-v1.js`
42. `f4/f4-c-auto-v112.js`
43. `f4/f4-c-real-storage-v112.js`
44. `f5/f5-midweek-v119.js`
45. `f4/f4-m2-meal-reserves-v129.js`
46. `f4/f4-m2-pot-scenarios-v130.js`
47. `f4/f4-m3-plan-alignment-v132.js`
48. `f3/f3-m4-food-preference-v133.js`
49. `app/e7-f4c-integrated-v112.js`
50. `app/e7-box-csv-v50.js`
51. `app/e7-ingredient-quantities-v79.js`
52. `app/e7-species-v59.js`
53. `app/e7-sprites-v59.js`
54. `app/e7-pokemon-detail-shared-v81.js`
55. `app/e7-pokemon-detail-shared-v81.css`
56. `app/e7-ingredient-size-v123.css`
57. `app/e7-m2-meal-reserves-v129.css`
58. `app/e7-box-individual-stats-v105.js`
59. `app/e7-box-detail-v60.js`
60. `app/e7-box-detail-v60.css`
61. `app/e7-unified-bridge-v51.js`
62. `app/icons/apple-touch-icon.png`
63. `app/icons/favicon-16.png`
64. `app/icons/favicon-32.png`
65. `app/icons/favicon.ico`
66. `app/icons/icon-192.png`
67. `app/icons/icon-512.png`
68. `app/icons/icon-header-96.png`
69. `app/icons/icon-maskable-192.png`
70. `app/icons/icon-maskable-512.png`
71. `app/e7-settings-v56.js`
72. `app/e7-settings-v56.css`
73. `app/e7-icon-v50.svg`
74. `app/assets/ingredients/ingredient-01.png`
75. `app/assets/ingredients/ingredient-02.png`
76. `app/assets/ingredients/ingredient-03.png`
77. `app/assets/ingredients/ingredient-04.png`
78. `app/assets/ingredients/ingredient-05.png`
79. `app/assets/ingredients/ingredient-06.png`
80. `app/assets/ingredients/ingredient-07.png`
81. `app/assets/ingredients/ingredient-08.png`
82. `app/assets/ingredients/ingredient-09.png`
83. `app/assets/ingredients/ingredient-10.png`
84. `app/assets/ingredients/ingredient-11.png`
85. `app/assets/ingredients/ingredient-12.png`
86. `app/assets/ingredients/ingredient-13.png`
87. `app/assets/ingredients/ingredient-14.png`
88. `app/assets/ingredients/ingredient-15.png`
89. `app/assets/ingredients/ingredient-16.png`
90. `app/assets/ingredients/ingredient-17.png`
91. `app/assets/ingredients/ingredient-18.png`
92. `app/assets/ingredients/ingredient-19.png`
93. `app/assets/ingredients/ingredient-20.png`
