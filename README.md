# ポケスリ作戦室

Pokémon Sleepのイベント週に向けて、食材の備蓄と週間作戦を立てる個人利用向けPWAです。[正式公開URL](https://meka-create.github.io/pokesleep-strategy/)

正式URLから作戦室を直接開けます。タブ指定は引き続き利用できます。保存データのバックアップと復元は作戦室の設定から行えます。

起動HTML・manifest・Service Workerはルートにあり、各画面と画像は `app/`、共有計算と検証は `f1/`・`f3/`・`f4/`・`f5/`・`src/` にあります。旧ホーム画面アイコンからの移行・復旧手順はロードマップの保守04を参照してください。開発時はリポジトリのルートをHTTPで配信します。

Node.js 22、Python 3.12とPlaywright 1.56.0のChromium環境で `npm run check` を実行すると、公開入力の静的検証と回帰試験が走ります。GitHub Pagesはmainのルートを配信します。[軽量版ロードマップ](development/ROADMAP_LIGHTWEIGHT_MIDLEVEL_20261120.md)

Pokémon Sleepの非公式・非公認ツールです。画像などの権利は各権利者に帰属します。
