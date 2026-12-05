/**
 * テスト用のフィクスチャを、本物の zipcloud API から一度だけ取得して保存する。
 * zipcloud に負荷をかけないよう、リクエストの間を 1.5 秒あける。ふだんのテストではこのファイルを使い、API は叩かない。
 *
 *   bun run fetch:fixtures
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const API = 'https://zipcloud.ibsnet.co.jp/api/search'
const OUT_DIR = resolve(import.meta.dirname, '../src/test/fixtures/zipcloud')

/** 名前 → クエリ。名前がそのままファイル名になる */
const TARGETS: Record<string, Record<string, string>> = {
  // 見本（sample03・08）に出てくる郵便番号
  '0640941': { zipcode: '0640941' },
  '0996131': { zipcode: '0996131' },
  '0995612': { zipcode: '0995612' },
  '0790177': { zipcode: '0790177' },
  // 20 件を超える郵便番号（既定の limit=20 と、limit=100 の比較用）
  '4520961-default-limit': { zipcode: '4520961' },
  '4520961': { zipcode: '4520961', limit: '100' },
  // 加工ルールの確認用：ビルの階、京都の通り名、地割
  '1006001': { zipcode: '1006001' },
  '6040941': { zipcode: '6040941' },
  '0285102': { zipcode: '0285102' },
  // 存在しない郵便番号（status 200・results null）
  'not-found': { zipcode: '9999999' },
  // パラメータのエラー（status 400）
  'bad-request-missing': {},
  'bad-request-length': { zipcode: '123' },
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  for (const [name, query] of Object.entries(TARGETS)) {
    const url = `${API}?${new URLSearchParams(query)}`
    const res = await fetch(url)
    const body = JSON.parse(await res.text())
    writeFileSync(resolve(OUT_DIR, `${name}.json`), `${JSON.stringify(body, null, 2)}\n`)
    console.log(
      `${name}: HTTP ${res.status} status=${body.status} results=${body.results?.length ?? null}`,
    )
    await sleep(1500)
  }
}

await main()
