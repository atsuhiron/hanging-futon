# hanging-futon

布団を竿に斜めにかけたときの日当たり面積を、角度を動かして確かめるブラウザのシミュレータ。計算の解説は `futon_angle.md`、モデルの実装は `js/futon.js`、使い方と構成は README.md を参照。

## 変更を入れるとき

- 利用者から見える変更は CHANGELOG.md の「未リリース」に 1 行追記する(PR 番号つき)
- モデル(`js/futon.js`)を触ったら `npm test` で futon_angle.md の表の値と合っているか確認する。futon_angle.md の式や表を変えたら、テストの期待値と `scripts/make_figures.py` の図もそろえる
- futon_angle.md の行内の数式は、`_` を含むときと `*…*` の中では `` $`…`$ `` と書く(`$…$` だと GitHub が Markdown の強調と取り違えて数式にならない)
- 依存パッケージやビルドは入れない(`index.html` を直接開いても動くこと、`css/`・`js/` をそのまま Pages に置けること)

## 「vX.Y.Z を公開して」と言われたら

RELEASING.md の手順に上から順に従う。タグを push するだけでは済まない(CHANGELOG・package.json の更新と、リリース用 PR のマージが先)。公開ページのバージョン表記は、公開時にワークフローがタグ名から書き込む。
