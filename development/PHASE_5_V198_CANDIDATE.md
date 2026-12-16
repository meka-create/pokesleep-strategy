# 第5工程④ v198 独立検証用候補

2026-12-16 JST。基準 main `4de368f6e041cc90a0d5d76a35c6cc640c1e19cd`、tree `68abd810b54212fd1ba5f0c1dbbf0e22a33b08a0`。安定版は引き続きv197。独立検証、統合、公開、実機受入は未実施。[最終採否](PHASE_5_PLAN_20261216.md)・[代替料理仕様](M5_ALT01_APPROVED_SPEC_20261216.md)を適用する。

## 変更と保護範囲

- S01/S10　備蓄設定をU3の読取、提案、順位、採用、差分、通常のUNDO対象から分離。U2設定の保存検証は維持。旧作戦の保存内容を書き換えず、読取時の条件比較だけで同じ週・イベントの旧F3要素を除く。v197で進行中だったUNDOの復旧に限って旧対象を認める。実在庫、準備スキル、本人性と入力競合は別に照合する。
- S07　0/1/2回参考表示の経路と読込を撤去。料理成立確率・鍋拡張の計算と準備実績は維持。
- M5-ALT01　U3の採用カードから専用dialogを開く。20欄、最終鍋、候補と後続保護はメモリ限定。既存の画像解析を入力先別に利用。提案Worker・保存・バックアップと切り離す。
- S09　A/B/Cの登録除外、D維持、FのU2読取ブリッジ省略、Gのpreview結果遅延計算を実施。Eの時計省略はv197で必要なため見送り。U2から時計を外すと、途中UNDOの再起動時に実作戦照合で PokeF4BGameWeek.build が使えず復旧が停止した。時計を戻しU2/U3/U4で復旧を確認。元ファイルを削除しない。

## 公開入力

実行世代 v198/2、保存 collectionVersion 2。新しい旧作戦リセットなし。公開元は正式rootの index.html、e7-manifest-v50.webmanifest、e7-sw-v50.js と同SWのFILES。開発資料・試験・非公開計測物を追加配信しない。

必須97→91件。GitのLF内容で非圧縮2,288,393→2,142,266 bytes。旧optimizer、src原典2件、旧SVG、鍋参考・予定照合・備蓄投影の3本を除外し、e7-alternative-meal.jsを追加。画像解析JS・Worker・特徴量JSON・PNGを保持。外部script数はU2 26→24、U3 39→38、U4 21のまま。

## 自己検証と再現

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
