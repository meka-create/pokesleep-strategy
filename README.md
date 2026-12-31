# ポケスリ作戦室

Pokémon Sleepのイベント週に向けて、食材の備蓄と週間作戦を立てる個人利用向けPWAです。[正式公開URL](https://meka-create.github.io/pokesleep-strategy/)

正式URLから作戦室を直接開けます。タブ指定は引き続き利用できます。保存データのバックアップと復元は作戦室の設定から行えます。

起動HTML・manifest・Service Workerはルートにあり、各画面と画像は `app/`、共有計算と検証は `f1/`・`f3/`・`f4/`・`f5/` にあります。正式root構成の復旧手順はロードマップの保守04を参照してください。開発時はリポジトリのルートをHTTPで配信します。

Node.js 22、Python 3.12とPlaywright 1.56.0のChromium環境で `npm run check` を実行すると、公開入力の静的検証と回帰試験が走ります。ブラウザの同時起動による通信中断や時間切れを抑えるため、テストファイルの並列実行は3本までです。GitHub Pagesはmainのルートを配信します。旧版の更新試験にはGit履歴が必要です。[正式基準](development/ROADMAP_CURRENT.md) ／ [実装索引](development/CODE_MAP.md) ／ [選択試験](development/GAME_UPDATE_CHECKLIST.md#作戦の選択試験) ／ [ポケモン追加・性能変更](development/POKEMON_ADDITION_STANDARD.md)

Pokémon Sleepの非公式・非公認ツールです。画像などの権利は各権利者に帰属します。
