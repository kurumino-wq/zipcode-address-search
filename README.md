# zipcode-address-search

郵便番号を入力して住所を検索する SPA です（フロントエンドの採用課題）。
住所の検索には [zipcloud の郵便番号検索 API](https://zipcloud.ibsnet.co.jp/doc/api) を使っています。

> 段取りと判断の記録は [`docs/strategy/`](docs/strategy/)、テスト・Lighthouse・W3C の結果は [`docs/strategy/quality.md`](docs/strategy/quality.md) にあります。

## 動作環境

| ツール  | バージョン                                                                    |
| ------- | ----------------------------------------------------------------------------- |
| Node.js | 22.23.4（[`.nvmrc`](.nvmrc)）                                                 |
| bun     | 1.4.4（`package.json` の `packageManager`。パッケージ管理・スクリプトの実行） |

## セットアップ

```bash
# 1. Node.js のバージョンを合わせる（nvm を使う場合）
nvm install
nvm use

# 2. bun を入れていない場合（https://bun.sh）
curl -fsSL https://bun.sh/install | bash -s "bun-v1.4.4"

# 3. 依存パッケージを入れる
bun install

# 4. 開発サーバーを起動する → http://localhost:5173
bun run dev
```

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
| `bun run test:e2e`             | Playwright（Chromium・WebKit・Pixel・iPhone の再現）                        |
| `bun run import:ken-all <zip>` | KEN_ALL を取り込んでモック API 用のデータを作る                             |
| `bun run fetch:fixtures`       | テスト用のフィクスチャを本物の API から取り直す（ふだんは使わない）         |

> `bun test` は bun 独自のテストランナーなので使いません。必ず `bun run test` を使ってください。
> Playwright のブラウザは初回だけ `bunx playwright install chromium webkit` で入れてください。

## ローカルのデータで試す（任意）

zipcloud に負荷をかけずに、どの郵便番号でも手で試せるようにしています。

1. 日本郵便の [郵便番号データ（全国一括）](https://www.post.japanpost.jp/zipcode/download.html) から `ken_all.zip` をダウンロード
2. `bun run import:ken-all path/to/ken_all.zip`（`.local-data/zipcodes.json` ができる。git には入れない）
3. `bun run dev:mock`

テスト（Vitest・Playwright）は、本物の API から一度だけ取得したフィクスチャ（`src/test/fixtures/zipcloud/`）を使うので、API は呼びません。
詳しくは [`docs/strategy/local-data.md`](docs/strategy/local-data.md)。

## 技術構成

- Vite ＋ React ＋ TypeScript
- SCSS（`sass-embedded`）＋ 自前の最小リセット CSS
- Swiper（検索履歴のカルーセル）
- Biome（リンター・フォーマッター）
- Vitest ＋ Testing Library（jsdom）、Playwright（E2E）
