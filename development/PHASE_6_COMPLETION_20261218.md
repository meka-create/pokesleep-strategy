# 第6工程完了記録　最終独立監査からv200正式安定版確定まで

**2026-12-18 JST　6-H 最終総合判定 PASS。** ユーザーは6大工程の完了、正式安定版のv197からv200への更新、既知制約の通常保守への移管、管理資料専用PRでの一括統合、通常保守への移行を承認した。安定版の確定日はこの承認日である。未解決の必須修正0件、追加必須検証0件。

[ロードマップ](ROADMAP_CURRENT.md) ／ [全工程総括](SIX_PHASE_FINAL_SUMMARY_20261218.md) ／ [代替料理の現行仕様](M5_ALT01_APPROVED_SPEC_20261216.md) ／ [正式root](https://meka-create.github.io/pokesleep-strategy/)

## 6-A〜6-C　監査と採否

6-Aで既存の変更・検証証跡を整理し、工程間の相互作用、数値・横断整合性、実運用とAndroid受入を重点にした。監査対象はv198公開製品と同じ製品内容の[正式main](https://github.com/meka-create/pokesleep-strategy/commit/fe7cdb6bf796c4923f0885db849cd12ae6f93cbf)。

| 独立監査 | 指摘・重要度 | 原因と採用した修正 |
|---|---|---|
| 6-B1 数学・数値 FAIL | 6B1-I01 中／D01 | キャンプ適用後に丸めた平日鍋を日曜に倍算。F4/F5候補・拡張確率でイベント調整後の基礎鍋から日曜容量を算出し本評価に統一。 |
| 6-B2 横断 FAIL | 6B2-I01 高／D02 | 終了済み選択週が新週登録も阻止。編集中の対象と旧週を分け、保存前に所有者・時刻・既存保存を照合。 |
| 6-B2 横断 FAIL | 6B2-I02 高／D03 | 別タブ更新後に表示・提案・採用が食い違い、保存で巻戻り。編集基準を照合し、未編集なら追従、競合時は入力を保持して停止。 |
| 6-B2 横断 FAIL | 6B2-I03 中／D04 | 前週と同じフィールド・料理を新週で明示再選択しても未確定化。暗黙流用と明示選択を区別。 |

基礎鍋33・キャンプ・日曜・拡張なしで正しい99に対し旧候補上限100。直接反例5条件中3条件で候補列が変化した。最終エナジー低下や不成立料理の最終採用は未確認。横断は3原因・操作別7反例（手動／取得登録、F4／F5提案、条件／睡眠保存、同値再選択）。6-Cで数学1件・横断3件の修正を採用した。

## 6-D〜6-T01　実装・独立再検証・試験改善

- [6-D](https://github.com/meka-create/pokesleep-strategy/commit/209141f2be5023934cfc9b2249a538d3a0cec24a) でD01〜D04と代替料理UI01〜08を実装。カード同高化、在庫入力・鍋・合計・画像取込・結果表示・失敗後の復帰を改善した。
- **6-E1 限定独立数学・数値再検証 PASS**。直接反例5/5解消。容量192条件、数量境界1,135組、人工分布3,130行が一致。実スキル320行は許容差内。新規指摘0件。
- **6-E2 限定独立横断再検証 FAIL**。旧7反例は解消。新規の6E2-I01（中、ロック待機中の編集の無断確定・消失）と6E2-I02（中、全カテゴリの可視表示不一致・手動復帰への自動値混入）は両件とも修正承認。
- [6-D-R1](https://github.com/meka-create/pokesleep-strategy/commit/83c2d7f524d35ef20494cc9f0cc187d66a933619) で要求時の編集内容・保存原文・要求番号を再照合。変更時は保存・切替を中止して最新入力と対象を維持し、旧要求を失効させる。全カテゴリ自動設定時に表示を同期。同一週・編集文脈の手動値を一時保持し、明示した「すべて」と未確定を区別して復帰。登録済み条件を優先する。
- **6-E2-R1 限定独立横断再検証 PASS**。2件解消、新規指摘・公開前必須修正候補は各0件。
- [6-T01](https://github.com/meka-create/pokesleep-strategy/commit/9b04d88d1a26f8e7ed842839ff048220e805fc06) は正式試験2ファイルのみ。F4採用保存でチェックサム内の文字列を一時IDと誤認しないよう参照を検査。BOX起動案内は仮想時計等で安定化。実装者の対象試験は24/24を3回成功。製品差分がなく6-D-R1の独立結果を継承した。試験変更自体は独立判定の対象外。

## 6-F・6-G　v199公開とAndroid総合受入

[PR #389](https://github.com/meka-create/pokesleep-strategy/pull/389) を2026-12-17 20:36:06 JSTに統合。[製品commit](https://github.com/meka-create/pokesleep-strategy/commit/9996725f256422e0dabd728a7d0eba64bf9a5775) のtreeは `9ea630748dba60c3dd8e1dee6afbb715fa476fe5`。

[PR CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/50042381296) 869/869・368秒、[main CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/50043655448) 869/869・404秒、[公開ガード](https://github.com/meka-create/pokesleep-strategy/actions/runs/50043649194) 5/5、[Pages](https://github.com/meka-create/pokesleep-strategy/actions/runs/50043647081) SUCCESS。必須91資産、2,152,522 bytes。実配信192/192一致。

Pixel 7a／Android 17の既存PWAで確認範囲は概ね良好。困難な項目はスキップ。6G-I01（入替図柄と線の重なり）と6G-I02（現在食アイコンのある曜日で料理詳細が開かない）を報告し、安定版確定を保留した。PCではF5過去・活動中の詳細なし欄にも三角が出る経路と、再描画のDOM置換で詳細が閉じる経路を確認。実機の原因は一意に断定していない。

## 6-G-R1　週間編成の修正と再受入

### 6-G-R1-A・6-G-R1-A2　実装者の修正

[第一次候補](https://github.com/meka-create/pokesleep-strategy/commit/757b41448e3581071c6fd5393f0b46d27f784312) で図柄配置、詳細なしの三角非表示、再描画対策を実装。通常カード各7px増はユーザー不採用。[A2更新候補](https://github.com/meka-create/pokesleep-strategy/commit/35757349385fd295e0b2a2a44e3f80c65f7f809c) で次を確定した。

- 通常閉鎖時はv197の自然高・文字・三角・余白に復元。24px図柄と44px操作域を分けて線との重なりを解消。三角なしでも文字位置を維持。展開時の一覧との間隔3px増は許容。
- 同一作戦・曜日・表示区分の開閉状態だけを保持し、内容は再生成。週・イベント・曜日変更や再採用への誤継承を防止。
- F5は代替料理と同じ食事時計・所有者条件で現在食の予定料理に限り過去・活動中枠も後続必要数の表示対象に追加。F4、未来枠、履歴、凍結、レビューの条件は維持。

### 6-G-R1-B・6-G-R1-C　限定独立横断再検証と管理判定

**B01〜B09 全9項目PASS**。412px・360pxで通常高と文字位置がv197と一致。両幅とも夕食カードの画像差は図柄24×24px内の544画素のみ。A2のF4／F5週間画像差は朝昼の三角30画素のみ。

最低残数は独立照合66/66一致（うち代替モーダル17/17）。平日深夜、04・12・18時、日曜24時を確認。v199から直接更新し13キー原文と必須91資産が一致。公開前必須修正候補・修正推奨候補は各0件。低1件の経緯は下記Eに記載。Cで管理PASS、深夜再採用の正式CI追加は見送り、A2のまま公開承認。

### 6-G-R1-D　v200正式公開

[PR #390](https://github.com/meka-create/pokesleep-strategy/pull/390) を2026-12-18 00:21:56 JSTに統合。[製品commit acb36f4766cfa0ac16817ff6fa6caa16eb5a913e](https://github.com/meka-create/pokesleep-strategy/commit/acb36f4766cfa0ac16817ff6fa6caa16eb5a913e) と独立再検証済みA2のtreeはともに `cced9e91012e92750aff418462d0b1a08bb1d356`。

[PR CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/50085385853) 869/869・478秒、[main CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/50087308524) 869/869・313秒。両方ともfail・cancelled・skipped・todo各0。[公開ガード](https://github.com/meka-create/pokesleep-strategy/actions/runs/50087308564) 5/5、[Pages](https://github.com/meka-create/pokesleep-strategy/actions/runs/50087307965) 全ジョブSUCCESS、00:22:21 JST deploy完了。各初回成功。

application-version v200、実行世代v200/2、collectionVersion 2、SW `pokesleep-strategy-root-v200`。必須91資産、2,153,737 bytes。公開担当の配信照合は通常96/96・キャッシュ回避96/96、計192/192一致。管理側の別途直接照合も192/192一致。隔離PCで新規起動・オフライン再読込成功。実配信F5代表例で詳細とモーダルの12種類が一致した。

### 6-G-R1-E　Android限定実機再受入と6-H最終判定

2026-12-18 JST、Pixel 7a／Android 17のインストール済みPWAでユーザーがv200を確認。確認範囲はすべて良好、新規不具合報告0件。確認困難な条件をスキップし、通常運用で問題があれば報告する。管理判定は確認範囲でPASS。E01〜E08すべての個別合格を意味しない。

**6GR1B-I01（低）は管理クローズ。** PC独立検証で右端ニックネーム下端付近のタッチが代替料理ボタンに届く場合があった。その後ユーザーが同実機で個別確認しPASS。追加修正不要、経過確認対象から解除した。

6-Hで採用修正の完了を確認し、冒頭の最終決定に至った。v198・v199は中間公開版、直前の正式安定版はv197。
