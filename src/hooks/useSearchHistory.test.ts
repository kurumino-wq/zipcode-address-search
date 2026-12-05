import { act, renderHook } from '@testing-library/react'
import { HISTORY_STORAGE_KEY } from '../lib/history'
import { asahigaoka } from '../test/addresses'
import { useSearchHistory } from './useSearchHistory'

describe('useSearchHistory', () => {
  it('保存済みの履歴を読み込み、追加すると保存する', () => {
    const { result } = renderHook(() => useSearchHistory())
    expect(result.current.history).toEqual([])
    act(() => result.current.add({ zipcode: '0640941', addresses: [asahigaoka] }))
    expect(result.current.history).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) ?? '[]')).toHaveLength(1)

    const again = renderHook(() => useSearchHistory())
    expect(again.result.current.history.map((e) => e.zipcode)).toEqual(['0640941'])
  })
})
