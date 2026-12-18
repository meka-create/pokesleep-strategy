# 保守25　週間編成の現在時間帯カード強調デザイン改善

2026-12-18 JST ｜ [正式ロードマップ](ROADMAP_CURRENT.md) ／ [正式公開先](https://meka-create.github.io/pokesleep-strategy/)

**総合判定 PASS。ユーザー最終承認によりv202を現行運用版・正式安定版に確定した。** 直前の正式安定版はv201。Android必須受入5/5 PASS、未解決の必須修正0件、追加必須検証0件。

## 保守25-A・B　比較と採用仕様

[保守24](MAINTENANCE_24_COMPLETION_20261218.md)で導入したゴールドの二重枠は、周囲のカードから浮いて見えた。現在の編成をすぐに識別でき、ダークテーマにも馴染む表現を目指し、25-Aでv201の実画面を使って現行と3案を比較した。25-BでユーザーがA案を採用し、実装方針を確定した。

- 現在のカードは外枠 `#78aace`、`box-shadow: none`、時間帯見出し `#def2ff`。背景に上から下へ `rgba(104, 178, 229, 0.18)` から `rgba(104, 178, 229, 0)` へのグラデーションを重ねる。終点は `min(72%, 112px)` で、料理詳細を開いても112pxを超えない。
- 日中・睡眠の地色、角丸13px、寸法、余白、文字・アイコン位置、個体・料理の操作領域を維持。準備タブ「集めておく食材」のゴールド強調も維持した。発光・アニメーション・ラベル・設定の追加なし。

### 維持した適用範囲

F4・F5で採用した運用中の作戦（`ADOPTED`・`STALE_ADOPTED`）で、表示日と現在時間帯が一致する朝・昼・夕・自動睡眠・手動睡眠のカードを最大1枚強調する。提案確認、未採用、履歴、凍結、別週・対象外曜日、手動睡眠選択、BOX、準備タブは対象外。

保守24のJST時刻境界、週境界、曜日切替、アプリ復帰時の更新を維持した。計算・探索・編成、食材・料理・スキル、予測エナジー、保存形式、本人性、履歴保護、UNDOの変更なし。

## 保守25-C　限定実装と検証

17ファイル、追加84行・削除36行。機能変更は[作戦画面の専用CSS](https://github.com/meka-create/pokesleep-strategy/blob/df887ccb4b685fa1e7a7ed44a37e507f349cc027/app/U3_Strategy_UI_20261109_v50_E7.html#L109-L116)の2規則・4宣言のみ。ほかは製品世代更新10ファイル、試験・監査更新6ファイル。

| Codex Localの自己検証 | 結果 |
|---|---|
| 公開入力・関連Node試験 | 91資産、61/61 PASS |
| ブラウザ回帰 | F4・F5採用と復元、現在枠の切替・解除、睡眠、履歴保護、料理操作等 PASS |
| PWA更新 | 連続移行と補完試験 PASS。v201→v202の追加確認で合成BOX・採用済み作戦を含む保存11項目が一致し、オフライン起動を確認 |
| 採用案の再現 | 追加CSSなしで日中・睡眠・個体hover・詳細展開とフォーカスのPNG原本7/7と完全一致。幅412・320 CSS pxで各107要素の座標・寸法を維持 |

初回のNode試験は改行変換で未変更の準備画面の監査ハッシュが不一致となり、Git保存時のLFで全件合格。追加移行確認では採用後の画像キャッシュを考慮して補助試験を修正した。製品修正・正式試験の緩和なし。

管理Workは差分、候補tree、採用画像との一致、正式試験変更、世代、自己検証結果を精査した。変更範囲と検証結果から別担当による追加の独立検証は不要と判断し、正式公開を承認した。

## 保守25-D　正式公開

[製品PR #395](https://github.com/meka-create/pokesleep-strategy/pull/395) を2026-12-18 21:52:35 JSTに通常統合した。管理資料の統合後も以下の製品commit・treeを正式基準とする。

| 項目 | 値 |
|---|---|
| 正式製品commit | [df887ccb4b685fa1e7a7ed44a37e507f349cc027](https://github.com/meka-create/pokesleep-strategy/commit/df887ccb4b685fa1e7a7ed44a37e507f349cc027) |
| 正式製品tree | `dae6ce43d7759ef124b58c4e334ef2b1ff7ca226`（承認候補・PR予定統合と一致） |
| 第1親（管理PR #394統合後のmain） | `827971e578a96bb064fcbba0ece26b76b4b4d837` |
| 第2親（承認候補） | `245a3f6b20d4c9f7c13948c7e416a6fc050d623a` |
| PR実検証対象 | `d049f28201132d442ed7ab236a8a63e76357b297` |
| application-version・実行世代・collectionVersion | v202・v202/2・2 |
| Service Workerキャッシュ | `pokesleep-strategy-root-v202` |

| 公開証跡 | 結果 |
|---|---|
| [PR正式CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/50297686242) | full、869/869 PASS、checkジョブ459秒 |
| [main正式CI](https://github.com/meka-create/pokesleep-strategy/actions/runs/50299198422) | full、869/869 PASS、checkジョブ464秒 |
| [公開ガード](https://github.com/meka-create/pokesleep-strategy/actions/runs/50299198502) | 5/5 PASS |
| [Pages](https://github.com/meka-create/pokesleep-strategy/actions/runs/50299196483) | build・deploy・report-build-statusの3ジョブ成功 |

すべて初回成功。両正式CIとも失敗・スキップ0件、600秒上限内。

2026-12-18 21:54:15～21:54:21 JST、Codex Localが必須91資産（2,154,548 bytes、v201比163 bytes増）と正式root、Service Worker、クエリ付きmanifest・アイコン2件を取得した。通常96/96、キャッシュ回避96/96、計192/192がHTTP 200、転送なし。正式製品のGitバイト列・容量・SHA-256と一致し、不一致・未確認ともに0件。

正式rootと `index.html` の共通SHA-256は `5b853f00c03aa61c3d3aaf90807c958e5f4dbbd9a8c74b8ae2da15c58add90e7`。

## 保守25-D2　管理Workの直接確認

管理WorkはGitHubのPR・統合commit・tree、正式CI実ログ、公開ガード、Pages、製品CSS・世代定義を直接確認した。正式製品commitの資産から容量とSHA-256を独自に再計算し、Codex Localの実配信明細192件と照合して全件一致。ブラウザで正式公開先の正常起動とバックアップ・復元画面のv202表示も確認した。判定 PASS。

## 保守25-D3　Android実機受入とユーザー最終承認

2026-12-18 JST、ユーザーからGoogle Pixel 7a／Android 17で以下の必須5項目すべてに合格したとの報告を受領した。

| 必須項目 | 結果 |
|---|---|
| PWA更新・保存データ保持 | PASS |
| 現在時間帯カードのデザイン | PASS |
| 曜日切替・画面復帰 | PASS |
| ポケモン個体の操作 | PASS |
| 料理詳細・代替料理の操作 | PASS |

ユーザーの明示承認を受け、管理Workがv202を現行運用版・正式安定版に確定した。

## 保守25-E　管理記録と通常保守への引継ぎ

正式ロードマップと本記録を管理PRで統合する。保守25全体の最終クローズ判定は、統合結果・管理資料・CIを管理Workが直接確認した後に行う。

- 任意の睡眠時間帯の強調表示、時間帯変更時の自動切替、オフライン再起動は個別の実機確認報告なし。追加必須検証には指定せず、通常運用で問題が発生した場合に対応する。
- PagesのNode.js関連警告は公開・配信への影響なし。必要時に再評価する。
