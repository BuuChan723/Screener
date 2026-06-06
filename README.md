# ぶー式 日本株 保有チェックノート

日本株の候補整理と保有銘柄の点検を目的にした、CSVインポート方式のMVPです。自動売買や発注機能はありません。表示されるラベルは投資判断の補助情報であり、最終的な判断と注文はユーザー本人が行う前提です。

## 実装構成

- Frontend: React + TypeScript + Tailwind CSS + Vite
- Backend: FastAPI
- Database: SQLite
- Data import: CSV

## データベース

標準ではプロジェクト直下の `screener.db` を使用します。

別のDBファイルを使いたい場合は、バックエンド起動前に `STOCKS_DB_PATH` を指定できます。

```bash
set STOCKS_DB_PATH=C:\path\to\your.db
uvicorn app.main:app --reload
```

## 起動方法

### 1. バックエンド

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

APIは `http://localhost:8000` で起動します。

### 2. フロントエンド

別ターミナルで実行します。

```bash
cd frontend
npm install
npm run dev
```

画面は `http://localhost:5173` で開きます。

## CSV形式

サンプルCSVは [samples/stocks_sample.csv](samples/stocks_sample.csv) にあります。

想定カラム:

```csv
code,name,market,sector,price,market_cap,per,pbr,roe,roa,equity_ratio,dividend_yield,dividend_per_share,payout_ratio,sales,operating_profit,net_income,eps,operating_cash_flow,free_cash_flow,shareholder_benefit,benefit_month
```

補足:

- `market_cap` は「億円」単位を想定しています。
- `dividend_yield`, `equity_ratio`, `payout_ratio`, `roe`, `roa` はパーセント値をそのまま入れます。
- `shareholder_benefit` は `true`, `false`, `1`, `0`, `あり`, `なし` などを扱えます。
- CSVに同じ銘柄コードがある場合は後の行で更新します。
- 既存銘柄をCSVで更新しても、お気に入りとメモは保持されます。

## 保有銘柄CSV

保有銘柄のサンプルCSVは [samples/holdings_sample.csv](samples/holdings_sample.csv) にあります。
銘柄コード・取得単価・保有株数から保有CSVを作るためのプロンプトは [prompts/holding_csv_prompt.md](prompts/holding_csv_prompt.md) にあります。

想定カラム:

```csv
code,name,shares,average_price,account_type,buy_date,holding_reason,review_memo,entry_price,entry_dividend_yield,entry_dividend_per_share,entry_per,entry_pbr,entry_payout_ratio,entry_equity_ratio,entry_operating_profit,entry_operating_cash_flow
```

補足:

- `shares` は保有株数です。
- `average_price` は取得単価です。
- `account_type` は `NISA`、`特定` などを入れます。
- `holding_reason` は保有理由、`review_memo` は次に確認することを入れます。
- `entry_*` は買った時点の指標です。空欄の場合は、取り込み時点で `stocks` にある最新銘柄データから可能な範囲で補完します。
- 同じ `code` と `account_type` の組み合わせは更新扱いです。

## 使い方

1. バックエンドとフロントエンドを起動します。
2. `CSV取込` で `最新銘柄データ` を選び、株価・配当・財務指標CSVを取り込みます。
3. `CSV取込` で `保有銘柄データ` を選び、保有株数・取得単価・保有理由CSVを取り込みます。
4. `/保有` プロンプトでCSVテキストが返ってきた場合は、`CSVテキストから取り込む` に貼り付けて取り込めます。
5. `保有チェック` で買った時の指標と現在の指標を比較します。
6. 保有理由や次に確認することをメモとして保存できます。

## 自動計算

- 100株購入額: `現在株価 * 100`
- 年間配当額: `1株配当 * 100`
- 特定口座の税引後配当額: `年間配当額 * 0.79685`
- NISA受取配当額: `年間配当額`

## 判定ラベル

銘柄一覧では以下の補助ラベルを表示します。

- 買い候補
- 監視候補
- 高配当罠注意
- 決算確認必須
- NISA候補
- 優待目的ならあり

履歴データが必要な「営業利益が減少」「純利益が減少」「EPSが減少」「営業CFが悪化」は、このMVPでは単年データからの代替判定に留めています。

保有チェックでは以下の補助ラベルを表示します。

- 定期点検
- 保有理由メモ未入力
- 決算確認
- 配当リスク確認
- 利回り変化確認
- 割高感確認
- 利益確定メモ確認
- 含み損要因確認

## テスト方法

バックエンドの計算・ラベル判定テスト:

```bash
cd backend
python -m unittest discover -s tests
```

APIの簡易確認:

```bash
curl http://localhost:8000/api/health
```

## 実装済み機能

- CSVインポート
- 保有銘柄CSVインポート
- SQLiteへの銘柄登録・更新
- SQLiteへの保有情報登録・更新
- 銘柄一覧表示
- 保有銘柄チェック画面
- PCテーブル表示
- スマホカード表示
- 市場区分、業種、100株購入額、配当利回り、時価総額、自己資本比率、配当性向、PER、PBR、優待有無フィルター
- 初期プリセット
- 100株購入額、年間配当額、税引後配当額、NISA受取配当額の自動計算
- 判定ラベル
- 取得額、評価額、評価損益、年間配当予定の自動計算
- 買った時の指標と現在指標の比較
- お気に入り登録
- 銘柄ごとのメモ保存
- 保有理由と確認メモ保存
- 銘柄詳細ページ

## 未実装機能

- リアルタイム株価取得
- J-Quants API連携
- チャート表示
- PWA対応
- 複数年データによる増減判定
- 認証・ユーザー別データ管理

## 次に作るべき機能

1. 複数年CSVを扱い、利益・EPS・営業CFの増減判定を強化する。
2. フィルター条件の保存と呼び出しを追加する。
3. 銘柄詳細に簡易チャートと過去メモ履歴を追加する。
4. J-Quants API連携を別フェーズで追加する。
