# ポケスリ作戦室

Pokémon Sleepのイベント週に向けて、食材の備蓄と週間作戦を立てる個人利用向けPWAです。[正式公開URL](https://meka-create.github.io/pokesleep-strategy/)

正式URLはタブ指定などを引き継ぎ、既存PWAと同じアプリを開きます。ホーム画面に追加済みの端末は、いつもの「作戦室」から起動できます。保存データのバックアップと復元は作戦室の設定から行えます。

アプリ本体は `e7-preview/`、共有計算と検証は `f1/`・`f3/`・`f4/`・`f5/`・`src/` にあります。ルートの `index.html` は正式URLの入口です。開発時はリポジトリのルートをHTTPで配信します。

Node.js 22、Python 3.12とPlaywright 1.56.0のChromium環境で `npm run check` を実行すると、公開入力の静的検証と回帰試験が走ります。GitHub Pagesはmainのルートを配信します。[軽量版ロードマップ](development/ROADMAP_LIGHTWEIGHT_MIDLEVEL_20261120.md)

Pokémon Sleepの非公式・非公認ツールです。画像などの権利は各権利者に帰属します。
