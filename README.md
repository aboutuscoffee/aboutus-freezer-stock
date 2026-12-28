# 冷凍庫在庫（aboutus-freezer-stock）

仕込んだお菓子の冷凍在庫を「仕込み日ごと」に管理するアプリ。古い仕込み分が上に並び「先に使う」が付くので、先入先出がひと目でわかる。冷凍庫にQRコードを貼り、スマホで読み込んで使う想定。

- 取り出したら品目を押して個数を選び、「登録する」（古い仕込み分から自動で減る。その日のうちは同じ端末から「登録を取り消す」可）
- 仕込み日ごとの在庫の画面で、追加・−＋での数え直し・編集・削除
- 期限は「仕込み日＋お菓子ごとの保存日数」で自動入力（手で変更も可。日数を空欄にした品目は毎回手で入力）。3日以内はオレンジ、過ぎたら赤
- 「設定」の「QRコード」から冷凍庫に貼るQR画像を保存できる

## セットアップ

1. Supabase SQL Editor で `scripts/schema.sql` を実行（`fs_items` / `fs_lots` テーブル、増減用関数 `fs_adjust_lot`、RLS）
2. `.env` に `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`（Beans Profile と同じプロジェクト）
3. `npm install && npm run dev`（port 5186）

## お試し版

`npm run demo`（port 5187）。見本データだけで動き、本番のデータベースにはつながらない。

## デプロイ

GitHub Pages + Actions（`main` に push で自動デプロイ）。リポジトリの Secrets に `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` を登録し、Settings → Pages の Source を「GitHub Actions」にする。
