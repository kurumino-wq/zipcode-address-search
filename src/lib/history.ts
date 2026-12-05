import type { Address, SearchRecord } from '../types'

/** localStorage のキー（形を変えたらバージョンを上げる） */
export const HISTORY_STORAGE_KEY = 'zipcode-search:history:v1'
/** 保存する件数の上限 */
export const HISTORY_LIMIT = 30
/** カルーセルの 1 スライドに入れる件数 */
export const ITEMS_PER_SLIDE = 3

export type HistoryEntry = SearchRecord & {
  /** React の key 用 */
  id: string
  /** 検索した日時（ミリ秒） */
  searchedAt: number
}

/** localStorage を取る（使えない環境・設定では null） */
function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

const isString = (v: unknown): v is string => typeof v === 'string'

function isAddress(value: unknown): value is Address {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return [
    'zipcode',
    'prefcode',
    'address1',
    'address2',
    'address3',
    'kana1',
    'kana2',
    'kana3',
  ].every((key) => isString(v[key]))
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    isString(v.id) &&
    typeof v.searchedAt === 'number' &&
    isString(v.zipcode) &&
    Array.isArray(v.addresses) &&
    v.addresses.every(isAddress)
  )
}

/** 保存された履歴を読む。壊れている・読めない（プライベートモードなど）ときは空の履歴として扱う */
export function loadHistory(storage: Storage | null = defaultStorage()): HistoryEntry[] {
  try {
    const raw = storage?.getItem(HISTORY_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isHistoryEntry).slice(0, HISTORY_LIMIT)
  } catch {
    return []
  }
}

/** 履歴を保存する。保存できなくても（容量オーバーなど）画面の履歴はそのまま使えるので、失敗は無視する */
export function saveHistory(
  entries: HistoryEntry[],
  storage: Storage | null = defaultStorage(),
): boolean {
  try {
    if (!storage) return false
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

let counter = 0
function createId(now: number): string {
  counter += 1
  return `${now.toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** 新しい検索を先頭に追加する（同じ郵便番号でも、検索した回数だけ残す。上限を超えた古いものは消す） */
export function addHistoryEntry(
  entries: HistoryEntry[],
  record: SearchRecord,
  now: number = Date.now(),
): HistoryEntry[] {
  const entry: HistoryEntry = { ...record, id: createId(now), searchedAt: now }
  return [entry, ...entries].slice(0, HISTORY_LIMIT)
}

/** 配列を size 件ずつに分ける（カルーセルのスライド用） */
export function chunk<T>(items: T[], size: number = ITEMS_PER_SLIDE): T[][] {
  const result: T[][] = []
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size))
  return result
}
