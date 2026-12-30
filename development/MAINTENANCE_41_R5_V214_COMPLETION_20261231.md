# 保守41-R5　v214製品完了記録

2026年12月31日 JST、本人承認により管理Work Localが**正式運用版・正式安定版をv214、直前正式安定版をv213**と確定した。対象は保守41-R5の製品側。正式管理クローズは管理資料の統合後、管理Work Localが独立精査して判定する。

[正式ロードマップ](ROADMAP_CURRENT.md) ／ [実装・試験索引](CODE_MAP.md) ／ [製品PR #420](https://github.com/meka-create/pokesleep-strategy/pull/420) ／ [正式公開先](https://meka-create.github.io/pokesleep-strategy/)

## 正式製品の識別

|項目|確定値|
|---|---|
|製品commit|[0d6b82c054321612b7deb0b67436fca4a7b30965](https://github.com/meka-create/pokesleep-strategy/commit/0d6b82c054321612b7deb0b67436fca4a7b30965)|
|製品tree|739d88d8c3bfbc799cf63f71d15e8f5c707849f2|
|統合・公開|2026年12月30日 23:48:14 統合、23:48:50 公開（JST）|
|実行世代・SWキャッシュ|v214/2、`pokesleep-strategy-root-v214`|
|保存互換性|collectionVersion は数値2。sourceCommit は `663bf018f69633d2d7d108b5f833d97874b74c41` に固定し、統合SHAに置換しない|

製品は464本、6,161,453 bytes。統合前のmain比で変更61・削除41・追加2・同一401。管理資料統合後のmainを参照するときも、製品照合には上記commitとtreeを使う。

## 保守時に追う箇所

生成AIが変更箇所と検証範囲を正確に絞り込めるよう、実装と試験の対応を整理した。AIによる実作業比較は本人判断で省略し、効率改善の実測値はない。

- **作戦提案**　[提案Worker](../app/e7-proposal-worker.js)から、週開始前は[F4の propose](../f4/f4-c-auto-v112.js)、週途中は[F5の reference](../f5/f5-midweek-v119.js)を追う。候補生成・評価と再提案の経路を整理した。旧コード41本を削除し、旧公開グローバルの互換対応を終了した。従来の保存の読取りは維持した。
- **保存**　[保存処理](../f4/f4-c-real-storage-v112.js)では、通常整理の `resetOldPlans` と[バックアップ復元](../app/e7-settings-v56.js)の `parseBackup` から呼ぶ `checkedPlans` の厳格な検査を区別する。[回収処理](../f4/f4-collection-v197.js)の `validPlan` も親引数の省略と親なしの明示（null）で判定が異なる。共通化後も各条件を分けて検証する。
- **ゲーム仕様変更**　[確認手順](GAME_UPDATE_CHECKLIST.md)に従い、原典の変更一覧から表示・計算・保存・公開資産の反映先を特定する。[横断試験](../tests/game-spec-consistency.test.cjs)と分野別試験を併用する。全経路で同じ項目を落とすと横断比較では発見できない。個体追加時は[検証表](POKEMON_ADDITION_CHECKLIST.md)も照合する。

## 製品CIと公開

[初回PR CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/52762352128)は647/648。F6でPython子プロセスが80秒上限に達し、ETIMEDOUTとなった。単一原因は未確定。是正は[移行試験](../tests/preview_browser_f6_release.py)と[Node側の失敗診断](../tests/f6-release-browser.test.cjs)の2本に限定した。子80秒・親85秒を維持し、通常は旧パス移行・主要境界・直近3版を含む15版14遷移、全履歴は `--full-history` で35版34遷移を別枠で確認する。通常経路で飛び越す区間の隣接版検査は全履歴に残した。

|検証|結果|
|---|---|
|[再開PR CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/52769464089)|full 648/648、F6親29.12秒。第173世代でM1受入|
|[製品main CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/52773645277)|full 648/648、F6親34.39秒。子単独時間は未観測|
|[公開入力検証](https://github.com/meka-create/pokesleep-strategy/actions/runs/52773645498)・[Pages](https://github.com/meka-create/pokesleep-strategy/actions/runs/52773643279)|公開ガード5/5、Pages成功。公開はmain CI終了に先行|
|実配信|通常101件＋キャッシュ回避101件が全件一致。事前キャッシュ90件2,288,348 bytes、SW込み91件2,295,243 bytes|

## 旧版更新の留保と実機受入

正式URLの旧窓ではv213/2の制御中に新版のwaitingを確認できず、観測を中断した。待機判定が早すぎた可能性がある。旧環境を閉じたため、その環境でのインストールの最終成否は不明。今後は非同期評価の結果を明示的に反復取得し、期限内に待機状態と世代を確認する。失敗時も旧窓を保持して状態を記録する。

第176世代でM2を代替受入した。実配信の応答実体を用いた隔離環境で待機・旧窓終了後の有効化・キャッシュ交代・合成保存とIDの維持を確認した。隔離環境は実サイトの通信条件を再現しない。正式URLでは新規起動・オンラインとオフラインの3画面・合成保存の読取りを確認した。これらは正式URLの旧窓からの自動移行を連続観測した証拠には含めない。

第177世代で、これとは別にAndroid実機の必須3項目を本人報告により各PASSとして受け入れた。端末内データや計測値の追加取得は行っていない。

1. v214への更新と主要3画面の表示
2. 登録済みBOXと設定の維持
3. 作戦提案、オフライン再起動と主要画面の表示

## 継承事項

[保守39・統合総点検の記録](MAINTENANCE_39_V213_COMPLETION_20261229.md)にある混在時の処理時間、有限探索での候補落ち、EとQの逆転、空在庫時の評価差、表示差、原性格の根拠待ちなどは各再確認条件を引き継ぐ。従来の評価方式の見送りと部分固定再提案の検討条件も維持する。今回の確定範囲はv214製品側に限る。
