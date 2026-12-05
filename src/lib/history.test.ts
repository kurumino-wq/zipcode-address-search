import { asahigaoka } from '../test/addresses'
import {
  addHistoryEntry,
  chunk,
  HISTORY_LIMIT,
  HISTORY_STORAGE_KEY,
  type HistoryEntry,
  loadHistory,
  saveHistory,
} from './history'

const record = { zipcode: '0640941', addresses: [asahigaoka] }
const entry = (id: string): HistoryEntry => ({ ...record, id, searchedAt: 1 })

describe('addHistoryEntry', () => {
  it('新しいものを先頭に追加し、id と日時を付ける', () => {
    const first = addHistoryEntry([], record, 100)
    const second = addHistoryEntry(first, { zipcode: '0790177', addresses: [] }, 200)
    expect(second.map((e) => e.zipcode)).toEqual(['0790177', '0640941'])
    expect(second[0]?.searchedAt).toBe(200)
    expect(second[0]?.id).not.toBe(second[1]?.id)
  })

  it('同じ郵便番号でも重複して残す', () => {
    const list = addHistoryEntry(addHistoryEntry([], record), record)
    expect(list).toHaveLength(2)
  })

  it(`${HISTORY_LIMIT} 件を超えたら古いものから消す`, () => {
    let list: HistoryEntry[] = []
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      list = addHistoryEntry(list, { zipcode: String(i).padStart(7, '0'), addresses: [] })
    }
    expect(list).toHaveLength(HISTORY_LIMIT)
    expect(list[0]?.zipcode).toBe(String(HISTORY_LIMIT + 4).padStart(7, '0'))
  })
})

describe('loadHistory / saveHistory', () => {
  it('保存して読み込める', () => {
    const list = [entry('a'), entry('b')]
    expect(saveHistory(list)).toBe(true)
    expect(loadHistory()).toEqual(list)
  })

  it.each([
    ['何も保存されていない', null],
    ['JSON が壊れている', '{'],
    ['配列でない', '{"a":1}'],
  ])('%s → 空の履歴', (_label, raw) => {
    if (raw !== null) localStorage.setItem(HISTORY_STORAGE_KEY, raw)
    expect(loadHistory()).toEqual([])
  })

  it('形が違う項目は捨てる', () => {
    localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify([
        entry('ok'),
        { id: 'x' },
        null,
        { ...entry('y'), addresses: [{ zipcode: 1 }] },
        { ...entry('z'), addresses: [null] },
      ]),
    )
    expect(loadHistory().map((e) => e.id)).toEqual(['ok'])
  })

  it(`読み込みも ${HISTORY_LIMIT} 件まで`, () => {
    saveHistory(Array.from({ length: HISTORY_LIMIT + 3 }, (_, i) => entry(String(i))))
    expect(loadHistory()).toHaveLength(HISTORY_LIMIT)
  })

  it('localStorage が使えないとき（プライベートモード・容量オーバー）も例外を出さない', () => {
    const broken = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    } as unknown as Storage
    expect(loadHistory(broken)).toEqual([])
    expect(saveHistory([entry('a')], broken)).toBe(false)
  })

  it('localStorage にアクセスすると例外になる環境（Cookie を禁止した Safari など）でも動く', () => {
    const spy = vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(loadHistory()).toEqual([])
    expect(saveHistory([entry('a')])).toBe(false)
    spy.mockRestore()
  })

  it('storage がない環境では何もしない', () => {
    expect(loadHistory(null)).toEqual([])
    expect(saveHistory([entry('a')], null)).toBe(false)
  })
})

describe('chunk', () => {
  it('3 件ずつに分ける', () => {
    expect(chunk([1, 2, 3, 4, 5, 6, 7])).toEqual([[1, 2, 3], [4, 5, 6], [7]])
    expect(chunk([])).toEqual([])
  })
})
