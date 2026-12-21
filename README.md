# もぐもぐりすの色を選ぶ

もぐもぐりすの縞の色を、体の色から「どれだけ暗くするか」と「色相をどっちにずらすか」の平面で選び直してみるページです。
同じ明るさまで RGB のまま暗くした色（色相はそのままで、くすむ）とも比べられます。OKLCH / RGB のスライダーは「数字で細かく動かす」に残しています。
Qiita の記事「色彩検定」アドカレ14日目のおまけ。

## 開発

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # 色の変換と置き換えのテスト
npm run deploy   # ビルドして Cloudflare Workers にデプロイ
```

## しくみ

- `src/color.ts`：sRGB ⇄ OKLCH の変換。画面に出せない色は、明るさと色相を保ったまま鮮やかさを下げる
- `src/color.ts` の `darkenRgbTo`：R・G・B に同じ割合を掛けて、指定の明るさまで暗くする（比べる用）
- `src/main.ts`：平面は縦が明るさ L（0.92〜0.25）、横が体の色相からのずれ（−60°〜+20°）。鮮やかさはスライダー1本
- `src/recolor.ts`：絵の各ピクセルを「体の色・縞の色・黒」の混ざりとして分解し、縞の割合の分だけ新しい色に差し替える。境目のなじんだピクセルも自然に塗り替わる
- 配信は Workers の静的アセット（`wrangler.jsonc`）
- OGP 画像は `public/ogp.png`（1200×630）。作り直すときは `scripts/ogp.html` をリポジトリのルートから配信して（例：`python3 -m http.server`）`/scripts/ogp.html` を 1200×630 でスクリーンショットする。独自ドメインにしたら `index.html` の `og:url` と `og:image` も書き換える
