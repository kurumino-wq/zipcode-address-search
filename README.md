# zipcode-address-search

郵便番号を入力して住所を検索する SPA です（フロントエンドの採用課題）。
住所の検索には [zipcloud の郵便番号検索 API](https://zipcloud.ibsnet.co.jp/doc/api) を使っています。

| PC                                                                                                                | スマホ                                                                                         |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| <img src="docs/images/pc.png" alt="PC の画面。入力欄・検索結果・横に 3 枚並んだ検索履歴のカルーセル" width="480"> | <img src="docs/images/sp.png" alt="スマホの画面。検索履歴のカードが縦に 3 枚並ぶ" width="200"> |

## 動作環境

| ツール  | バージョン                                                                    |
| ------- | ----------------------------------------------------------------------------- |
| Node.js | 22.23.4（[`.nvmrc`](.nvmrc)）                                                 |
| bun     | 1.4.4（`package.json` の `packageManager`。パッケージ管理・スクリプトの実行） |

動作を確かめたブラウザ：Chrome（PC）、WebKit（Safari のエンジン。Playwright）、Android の Chrome・iOS の Safari の再現（Playwright の端末エミュレーション）。

## セットアップ

```bash
# 1. リポジトリを取得する
git clone https://github.com/kurumino-wq/zipcode-address-search.git
cd zipcode-address-search

# 2. Node.js のバージョンを合わせる（nvm を使う場合）
nvm install
nvm use

# 3. bun を入れていない場合（https://bun.sh）
curl -fsSL https://bun.sh/install | bash -s "bun-v1.4.4"

# 4. 依存パッケージを入れる
bun install

# 5. 開発サーバーを起動する → http://localhost:5173
bun run dev
```

> bun がない環境では npm でも動きます（`npm install` → `npm run dev`。`npm run build`・`npm run test` も確認済み）。

## コマンド

| コマンド                       | 内容                                                                        |
| ------------------------------ | --------------------------------------------------------------------------- |
| `bun run dev`                  | 開発サーバー（本物の zipcloud API を使う）                                  |
| `bun run dev:mock`             | 開発サーバー（ローカルのモック API を使う。下の「ローカルのデータで試す」） |
| `bun run build`                | 型チェック＋本番ビルド（`dist/`）                                           |
| `bun run preview`              | 本番ビルドの確認用サーバー                                                  |
| `bun run lint`                 | Biome（リンター＋フォーマッターのチェック）                                 |
| `bun run lint:fix`             | Biome で自動修正                                                            |
| `bun run typecheck`            | TypeScript の型チェック                                                     |
| `bun run test`                 | Vitest（単体・コンポーネントのテスト）                                      |
| `bun run test:coverage`        | Vitest＋カバレッジ                                                          |
| `bun run test:e2e`             | Playwright（Chromium・WebKit・Pixel・iPhone の再現。axe のチェックを含む）  |
| `bun run import:ken-all <zip>` | KEN_ALL を取り込んでモック API 用のデータを作る                             |
| `bun run fetch:fixtures`       | テスト用のフィクスチャを本物の API から取り直す（ふだんは使わない）         |

> `bun test` は bun 独自のテストランナーなので使いません。必ず `bun run test` を使ってください。
> Playwright のブラウザは初回だけ `bunx playwright install chromium webkit` で入れてください。

## 仕様と実装

| 仕様                                         | 実装                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------- |
| タイトル・説明文・入力欄・検索ボタン         | `App.tsx`、`SearchForm.tsx`                                                       |
| 郵便番号・住所・カナの表示（複数件はすべて） | `AddressCard.tsx`。API に `limit=100` を付ける（20 件を超える郵便番号があるため） |
| 空欄では送信できない／8 文字まで             | ボタンの `disabled`／`maxLength` と、値を入れるときの切り詰め                     |
| 入力のチェック（API を呼ばない）             | `lib/postalCode.ts`（純粋な関数）、`hooks/usePostalCodeSearch.ts`                 |
| 存在しない／その他の通信エラー               | `api/zipcloud.ts`（タイムアウト 10 秒、返事の形のチェック）                       |
| 検索履歴（カード・3 件ごとのカルーセル）     | `HistoryCarousel.tsx`（Swiper）、`lib/history.ts`（localStorage）                 |
| モバイルファースト・768px                    | `styles/_tokens.scss` の `@include md`                                            |

課題に書かれていないところ（デザインの値、履歴の保存先・件数・重複、エラー文を消すタイミング、多い件数のカードの高さなど）は、
どう決めたかと理由を [`docs/strategy/decisions.md`](docs/strategy/decisions.md) に書いています。

## ローカルのデータで試す（任意）

zipcloud に負荷をかけずに、どの郵便番号でも手で試せるようにしています。

1. 日本郵便の [郵便番号データ（全国一括）](https://www.post.japanpost.jp/zipcode/download.html) から `ken_all.zip` をダウンロード
2. `bun run import:ken-all path/to/ken_all.zip`（`.local-data/zipcodes.json` ができる。git には入れない）
3. `bun run dev:mock`（`000-0500` を検索すると「エラーが発生しました。」の表示を試せる）

テスト（Vitest・Playwright）は、本物の API から一度だけ取得したフィクスチャ（`src/test/fixtures/zipcloud/`）を使うので、API は呼びません。
詳しくは [`docs/strategy/local-data.md`](docs/strategy/local-data.md)。

## 品質

| 項目                                 | 結果                                                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Lighthouse（モバイル・デスクトップ） | Performance・Accessibility・Best Practices・SEO すべて 100（3 回の中央値。履歴 30 件の状態でも中央値 100、CLS 0） |
| W3C Nu HTML Checker                  | エラー 0・警告 0（ビルド後の HTML と、検索後の DOM）                                                              |
| axe-core                             | 違反 0（WCAG 2.2 AA）                                                                                             |
| テスト                               | Vitest 131 件（カバレッジ 行 100%）、Playwright 114 件（4 ブラウザ）                                              |

計測の方法と生の数値は [`docs/strategy/quality.md`](docs/strategy/quality.md)。

## 技術構成

- Vite ＋ React ＋ TypeScript（strict）
- SCSS（`sass-embedded`、CSS Modules）＋ 自前の最小リセット CSS。文字サイズ・余白は Tailwind CSS の尺度を変数として借りている（Tailwind 本体は使っていない）
- Swiper（検索履歴のカルーセル。ドラッグ・スワイプだけを任せ、ボタンとページネーションは自前）
- Biome（リンター・フォーマッター）
- Vitest ＋ Testing Library（jsdom）、Playwright ＋ axe-core（E2E・アクセシビリティ）

```
src/
  api/zipcloud.ts          API の呼び出し（例外を投げず結果を返す）
  lib/postalCode.ts        入力のチェック・エラー文
  lib/history.ts           検索履歴の読み書き（localStorage）
  hooks/                   usePostalCodeSearch・useSearchHistory
  components/              SearchForm・AddressCard・HistoryCarousel
  styles/                  リセット・デザイントークン
  test/fixtures/zipcloud/  本物の API から一度だけ取得した返事
scripts/                   KEN_ALL の取り込み・モック API・フィクスチャの取得
e2e/                       Playwright のテスト
docs/strategy/             判断の記録・品質の結果
```

## 進め方について

段取り（雛形 → チェック関数 → API → 画面 → 履歴 → デザイン → テスト）ごとにコミットしています。
実装には AI（Claude Code）を使いました。技術の構成・方針・仕様の解釈は自分で決め、レビューと最終確認は自分で行っています。
