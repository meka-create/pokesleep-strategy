# 第5工程⑥-A v198 独立再検証用候補

**2026-12-17 JST　正式公開・現行運用はv198。第1〜5工程の管理完了。実機は条件付きPASS。代替料理の追加受入後にv198の正式安定版を最終確定する。直前の正式安定版はv197。** [第5工程完了・追加受入](PHASE_5_COMPLETION_20261217.md) ／ [第4工程完了](MAINTENANCE_19_COMPLETION_20261216.md) ／ [第5工程正式計画](PHASE_5_PLAN_20261216.md)

## ⑥-A時点の基準と検証履歴

2026-12-16 JST。基準 main `4de368f6e041cc90a0d5d76a35c6cc640c1e19cd`、tree `68abd810b54212fd1ba5f0c1dbbf0e22a33b08a0`。安定版は引き続きv197。⑤独立横断検証はFAIL。⑥-A修正後の⑥-B限定独立再検証で4件解消、PASS。[最終採否](PHASE_5_PLAN_20261216.md)・[代替料理仕様](M5_ALT01_APPROVED_SPEC_20261216.md)を適用する。

## ⑤の判定と⑥-Aの修正

④候補 `fff3a2d9b2b74ecf335e34e7cab0153a4e16899b` に対する⑤はFAIL。全体回帰863/864、該当ファイル単独3/3。次の4件を修正し、⑤の判定はそのまま残す。

- P5-I01 必須。U2単独の復旧前に既存F5を読み込み、ゲーム週時計とshapeによる厳格な照合を両立。保存形式・復旧処理は不変。
- P5-I02 必須。読取失敗時は入力値を保持し全欄を未確認に戻す。完全な画像入力、または失敗後に各欄で実際の手入力により値を変更し有効な整数を入れ直すことで再確認する。同数なら消して再入力できる。全欄・合計・鍋の検証を維持。取消し、閉鎖、鍋変更で未確認を解除しない。
- P5-I03 修正採用。手入力は各0〜10,000の整数かつ合計は設定容量以内。画像は各999までを維持。入力エラーを候補なしと区別。
- P5-I04 修正採用。週開始前も月曜04:00 JSTを既存の単発タイマーに登録。日曜24:00終了と回収時計を維持。
- P5-I05 旧F3内部構造は現行維持、将来の保存監査へ。P5-I06 ヘッダー画像デコードは正式PR全体CIで監視。両件の製品・試験は変更しない。

### ⑥-A限定自己検証

Git LFで公開入力検査成功。下記Node試験45/45、Chromiumで下記3本を確認。旧新F5の中断各2段階はU2で書込み前の意図破棄と書込み後の完了、再読込まで一致。U3/U4/rootでも対象保存を確認。旧F4の3段階はU2/U3/U4で確認。不正所有者、競合、整合性値、対象キー、変更前ハッシュの異常は旧新とも安全停止。合成画像の実Worker矛盾時に折りたたみ・再表示・鍋変更で候補復活なし。制御応答で失敗・遅延・取消しも確認。手入力と画像の境界、月曜03:59:40からの遷移、週・イベント変更、タイマー重複を確認。⑥-Aの自己検証には全体回帰と正式独立再検証を含めない。

```sh
node scripts/verify-publication.mjs
node --test tests/phase5-alt.test.cjs tests/ui02-stock.test.cjs tests/e7-v51-persistent-tabs.test.cjs tests/e7-m5-offline-fetch.test.cjs tests/e7-pre-f1-publish-guard.test.cjs tests/f4-c-v112-integrated-auto-storage.test.cjs
python3 tests/phase5_f5_undo.py
python3 tests/phase5_alt.py
python3 tests/preview_browser_f3_prep.py
```

## ④からの変更と保護範囲

- S01/S10　備蓄設定をU3の読取、提案、順位、採用、差分、通常のUNDO対象から分離。U2設定の保存検証は維持。旧作戦の保存内容を書き換えず、読取時の条件比較だけで同じ週・イベントの旧F3要素を除く。v197で進行中だったUNDOの復旧に限って旧対象を認める。実在庫、準備スキル、本人性と入力競合は別に照合する。
- S07　0/1/2回参考表示の経路と読込を撤去。料理成立確率・鍋拡張の計算と準備実績は維持。
- M5-ALT01　U3の採用カードから専用dialogを開く。20欄、最終鍋、候補と後続保護はメモリ限定。既存の画像解析を入力先別に利用。提案Worker・保存・バックアップと切り離す。
- S09　A/B/Cの登録除外、D維持、FのU2読取ブリッジ省略、Gのpreview結果遅延計算を実施。Eの時計省略はv197で必要なため見送り。U2から時計を外すと、途中UNDOの再起動時に実作戦照合で PokeF4BGameWeek.build が使えず復旧が停止した。時計を戻しU2/U3/U4で復旧を確認。元ファイルを削除しない。

## 公開入力

実行世代 v198/2、保存 collectionVersion 2。新しい旧作戦リセットなし。公開元は正式rootの index.html、e7-manifest-v50.webmanifest、e7-sw-v50.js と同SWのFILES。開発資料・試験・非公開計測物を追加配信しない。

必須97→91件。GitのLF内容で非圧縮2,288,393（v197）→2,142,266（④）→2,143,667（⑥-A）bytes。⑥-Aは既存必須資産F5のU2読込を追加し、必須一覧の増減なし、④比+1,401 bytes。旧optimizer、src原典2件、旧SVG、鍋参考・予定照合・備蓄投影の3本を除外し、e7-alternative-meal.jsを追加。画像解析JS・Worker・特徴量JSON・PNGを保持。外部script数はU2 26→24→25、U3 39→38、U4 21のまま。

## ④時点の自己検証と再現

Node.js 22、Python 3・Playwright Chromiumを使用。履歴試験は旧公開commitを含むGit履歴が必要。GitのLFを維持した作業先を使用する。WindowsでCRLF変換した未変更資産は元のバイト固定試験に失敗する。既存の固定値を変更せず、LFのGit内容で照合する。

```sh
git rev-parse HEAD "HEAD^{tree}"
git diff --stat 4de368f6 HEAD
node scripts/verify-publication.mjs
node --test tests/phase5-alt.test.cjs tests/ui02-stock.test.cjs tests/f5-midweek-v119.test.cjs tests/f4-c-v112-integrated-auto-storage.test.cjs
python3 tests/phase5_alt.py
python3 tests/maintenance19.py
python3 tests/ui01_update.py
python3 tests/preview_browser_f6_release.py
```

一度の全体回帰で860件中842件成功・18件失敗。変更した仕様を前提とする旧期待、資産数・HTML固定値、改行差、U2復旧を切り分け、失敗対象を修正・再照合。全体再実行は行っていない。旧鍋・備蓄モデルの過去単体試験を残し、現行の参照禁止、同じ実条件でのF4/F5一致、末尾予約の直接合算、エナジー独立列挙、時刻境界と通常保存不変の検査を追加。

独立検証では旧F3付き作戦と再採用、旧UNDO中断、同数再保存、別タブ、手動睡眠・ACTIVE、解析中の切替、長い料理名・キーボード、U2画像入力、実画像の成功と不一致、SW世代移行と同版修復を重点確認する。画像入力のブラウザ試験は結果を制御した応答を含む。画面縮小試験はAndroid実機試験と区別する。
