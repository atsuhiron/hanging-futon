# 変更履歴

このプロジェクトの主な変更を記録します。
書式は [Keep a Changelog](https://keepachangelog.com/ja/1.1.0/)、バージョン番号は [セマンティック バージョニング](https://semver.org/lang/ja/) に従います。
変更を入れる PR では、下の「未リリース」に 1 行ずつ追記してください。公開の手順は [RELEASING.md](RELEASING.md) にあります。

## [未リリース]

### 修正

- 計算の解説(futon_angle.md)を GitHub で見たとき、図1 の説明と 2.3 節の 6 つの数式が `$…$` のまま表示されていたのを直した (#4)

## [0.1.0] - 2026-12-08

### 追加

- 折り目の角度を動かして日に当たる面積を確かめる、ブラウザの布団干しシミュレータ。計算は futon_angle.md のモデルで、布団をドラッグして回すと、太陽の側から見た形・日に当たる面積とその内訳・角度ごとのグラフと表が変わる (#2)
- 布団の大きさ(futon_angle.md §3.4 の 6 種類か、長辺・短辺を自由に)と、竿の長さ・高さの設定。竿に収まらない角度を画面とグラフに示し、収まる中でいちばん日に当たる角度へ動かせる (#2)
- 布団の厚みを考えるオプション(futon_angle.md §5 の影のずれ)と、それを説明する横から見た図 (#2)
- 日当たりモデルの単体テスト、PR ごとの CI、`v*` タグの push で GitHub Pages に公開するワークフロー、変更履歴(この CHANGELOG.md)とリリース手順 RELEASING.md (#2)
- 布団を斜めにかけたときの日当たり面積の解説 futon_angle.md と図 (#1)

[未リリース]: https://github.com/atsuhiron/hanging-futon/compare/v0.1.0...main
[0.1.0]: https://github.com/atsuhiron/hanging-futon/releases/tag/v0.1.0
