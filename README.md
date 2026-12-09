# hanging-futon

布団を竿に斜めにかけると、日に当たる面積はどれだけ増えるか。折り目の角度を動かしながら確かめる、ブラウザの **布団干しシミュレータ** です。
計算は [futon_angle.md](futon_angle.md) のモデル(布団を厚みのない長方形とし、竿にかける折り目は布団の中心を通る)をそのまま使っています。

**使う: [atsuhiron.github.io/hanging-futon](https://atsuhiron.github.io/hanging-futon/)**(GitHub Pages で公開している最新のリリース版。最初のリリースまでは開きません)

## 起動

ブラウザで使うだけなら、上の GitHub Pages を開けば十分です。手元で動かす場合も、ビルドや依存パッケージは要りません。

- `index.html` をブラウザで直接開く、または
- `npm start`(= `node tools/serve.js 8081`)を実行して http://localhost:8081/ を開く

## 使い方

| 操作 | 内容 |
|---|---|
| 布団をドラッグ | 竿の上で布団を回す(折り目の角度 θ が変わる)。押した点を布団の中心から見た向きが変わったぶんだけ回る |
| 「角度」の欄 | スライダーと、0°・α・45°・いちばん日に当たる角度へ動かすボタン |
| グラフを押す | その角度にする。ポインタを載せると、その角度での値が出る |
| ← → / Shift + ← → / Home・End | 0.5° ずつ / 5° ずつ / 0°・90°(画面を選んでから) |

- 画面は **太陽の側から見た図** です。手前の布と、その陰からはみ出して見える奥の布が日に当たります。斜線は、手前の布に隠れて日陰になる奥の布です。
- 左上に日に当たる面積と、いつもの干し方(θ = 0°、長辺を二つ折り)との比、布団の面積の内訳(手前の布・奥の布の日なた・奥の布の日陰)。右上に角度と、干すのに必要な幅・深さ。
- 「条件」で布団の大きさ(長辺・短辺)を変えられます。竿と支柱は、どの大きさの布団をどの角度でかけても収まる長さ 400 cm・高さ 200 cm に固定しています。
- 「この布団では」に、布団の面積、いちばん日に当たる角度とそのときの面積、α と 90° − α(深さ・幅がいちばん大きくなる角度)などを表で出します。
- 「詳しい条件: 布団の厚み」で厚みを考えると、手前の布の影が奥の布の上で「すき間 × tan(太陽の高さ)」だけ下にずれます(futon_angle.md §5)。竿にかかった折り目も、奥の布の上の方に影を落とします。
- 今の条件は URL の `#` 以降に入るので、そのまま共有できます。

## モデル(js/futon.js)

| futon_angle.md | 実装 |
|---|---|
| まとめの式 S(θ) = ab − H(θ) | `overlapArea`・`sunArea`・`ratio`。0°〜45° に折り返して H(θ) の式を使う(正方形の 45° で 0/0 にならない形にしている) |
| §2.1 奥の布は手前の布の左右反転 | `hanging`: 手前の布・奥の布・重なりの多角形(画面に描く形) |
| §3.3 最大になる角度 | `best`: 0.01° ごとに調べて黄金分割で詰める。竿の長さ・高さに収まる角度だけから選ぶこともできる |
| §4 干すのに必要なスペース | `spread`: 幅 a sinθ + b cosθ、深さ (a cosθ + b sinθ)/2 |
| §5 厚み | `shadeShapes`・`litArea`: 手前の布を「ずれ」だけ下に動かした影と、竿にかかった折り目の影(竿から「ずれ」の幅の帯)を、奥の布から切り取る |

付記の確認(多角形を直接切って求めた重なりと式が一致すること)、§3.2・§3.4・§4 の表の値、45° を軸とする対称性、最大になる角度が移る境目 r ≈ 0.815 などは `test/futon.test.js` で確かめています。

## 開発

```
npm test    # 日当たりモデルの単体テスト
```

futon_angle.md の図は `python scripts/make_figures.py` で `images/` に生成します(Python 標準ライブラリのみ)。

### 共有用の画像

Slack や X にリンクを貼ったときは、`index.html` の OGP タグ(`og:title`・`og:image` など)から、タイトル・説明と画像 `images/og-image.png`(1200×630)が出ます。画像の元は `tools/og-image.html` で、布団の絵はアプリと同じ `js/render.js` で描きます。文言や絵を変えたら、Chrome で撮り直します(Windows の例。Edge でも同じオプションで撮れます)。

```
"C:Program FilesGoogleChromeApplicationchrome.exe" --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 --allow-file-access-from-files --screenshot=%CD%imagesog-image.png file:///%CD:=/%/tools/og-image.html
```

OGP の URL は公開先(`https://atsuhiron.github.io/hanging-futon/`)の絶対パスで書いてあります。公開先が変わったら合わせて直します。

### CI とリリース

- **PR ごと**(`.github/workflows/ci.yml`): 全 JS ファイルの構文チェックと `npm test`。
- **`v` で始まるタグの push**(`.github/workflows/release.yml`): `npm test` が通れば、`index.html`・`css/`・`js/` と共有用の画像 `images/og-image.png` を GitHub Pages に公開します。タイトルの横のバージョン表記(手元では「開発版」)は、このときタグ名に置き換わります。

タグを付ける前に CHANGELOG.md や package.json のバージョンをそろえる必要があるので、公開は [RELEASING.md](RELEASING.md) の手順で行います(初回に必要な GitHub の設定も載せています)。変更履歴は [CHANGELOG.md](CHANGELOG.md) にあります。

### ファイル構成

| ファイル | 役割 |
|---|---|
| `js/futon.js` | 日当たりのモデル(DOM 非依存。ブラウザでも Node でも動く) |
| `js/render.js` | Canvas で竿・支柱・布団(キルティングの模様つき)・日陰・寸法を描く |
| `js/charts.js` | 角度を横軸にしたグラフ(日に当たる面積、必要なスペース) |
| `js/main.js` | 入力・設定パネル・表示・URL の `#` |
| `futon_angle.md`・`images/`・`scripts/make_figures.py` | 計算の解説と、その図 |
| `tools/serve.js` | 依存パッケージなしの静的サーバー |
| `tools/og-image.html`・`images/og-image.png` | リンクを貼ったときに出る画像の元と、その画像 |
