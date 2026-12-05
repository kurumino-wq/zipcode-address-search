/**
 * KEN_ALL（日本郵便の郵便番号データ、加工前、CP932 の CSV）を取り込み、
 * 開発用のモック API が読む `.local-data/zipcodes.json` を作る。
 *
 * 使い方：
 *   bun run import:ken-all path/to/ken_all.zip   # zip のまま（unzip コマンドを使う）
 *   bun run import:ken-all path/to/KEN_ALL.CSV   # 展開済みの CSV
 *
 * データの入手先：https://www.post.japanpost.jp/zipcode/download.html（「全国一括」）
 * 変換後のデータは .gitignore 済み（リポジトリには入れない）。
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { convertKenAll, parseCsvLine, toKenAllRow, type ZipAddress } from './lib/kenAll.ts'

export const LOCAL_DATA_PATH = resolve(import.meta.dirname, '../.local-data/zipcodes.json')

function readKenAll(path: string): Uint8Array {
  if (path.toLowerCase().endsWith('.zip')) {
    const unzip = spawnSync('unzip', ['-p', path], { maxBuffer: 64 * 1024 * 1024 })
    if (unzip.status !== 0) throw new Error(`unzip に失敗しました: ${unzip.stderr.toString()}`)
    return unzip.stdout
  }
  return readFileSync(path)
}

function main() {
  const input = process.argv[2]
  if (!input) {
    console.error('使い方: bun run import:ken-all <ken_all.zip または KEN_ALL.CSV>')
    process.exit(1)
  }
  const text = new TextDecoder('shift_jis').decode(readKenAll(input))
  const rows = text
    .split(/\r?\n/)
    .filter((line) => line !== '')
    .map((line) => toKenAllRow(parseCsvLine(line)))
  const addresses = convertKenAll(rows)

  const byZipcode: Record<string, ZipAddress[]> = {}
  for (const address of addresses) {
    const list = byZipcode[address.zipcode] ?? []
    list.push(address)
    byZipcode[address.zipcode] = list
  }

  mkdirSync(dirname(LOCAL_DATA_PATH), { recursive: true })
  writeFileSync(LOCAL_DATA_PATH, JSON.stringify(byZipcode))
  console.log(
    `${rows.length} 行 → ${addresses.length} 件（郵便番号 ${Object.keys(byZipcode).length} 個）を ${LOCAL_DATA_PATH} に書き出しました`,
  )
}

main()
