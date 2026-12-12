# TiCity

[English](README.md) | 日本語

TiCity は TiDB v8.5 LTS を街に見立てた 3D 教材です。街を歩きながら、SQL の処理やデータの複製を 1 ステップずつ追えます。

**[デモを開く](https://penguin425.github.io/TiCity/?lang=ja)** · [最新版をダウンロード](https://github.com/penguin425/TiCity/releases/latest)

![TiCity の街並みとダッシュボード](docs/graphics/dashboard-day.png)

## TiKV の障害を追ってみる

リーダーが停止し、新しいリーダーを選ぶ場面を 3 つの画面で見比べられます。

- [3D 俯瞰](https://penguin425.github.io/TiCity/?lang=ja&scenario=tikv-failover&event=trace-1-event-16)で、どのノードが停止したかを見る。
- [2D 構成図](https://penguin425.github.io/TiCity/machine/?lang=ja&scenario=tikv-failover&event=trace-1-event-16)で、Raft の投票の流れを追う。
- [診断](https://penguin425.github.io/TiCity/diagnose/?lang=ja&scenario=tikv-failover&event=trace-1-event-16)で、得票数と各ノードの状態を確認する。

表示値はすべてシミュレーションです。実クラスタには接続しません。入力した SQL はブラウザ内で分類するだけで、実行・保存・送信しません。

## ローカルで起動

WebGL2 対応ブラウザが必要です。配布版は `site/` をローカルの HTTP サーバーで配信します。

ソースから起動する場合は、Node.js 26 以上を使ってリポジトリ直下で次を実行します。

```sh
npm ci
npm run dev
```

[モデルの範囲](docs/MODEL_BOUNDARY.md) · [ダッシュボード](docs/DASHBOARD.md) · [変更履歴](CHANGELOG.md)

[PGSimCity](https://github.com/NikolayS/PGSimCity) から派生した、PingCAP とは独立したプロジェクトです。[Apache 2.0](LICENSE) · [NOTICE](NOTICE)
