import { act, renderHook } from '@testing-library/react'
import { ERROR_MESSAGES } from '../lib/postalCode'
import { asahigaoka } from '../test/addresses'
import type { SearchFn, SearchOutcome } from '../types'
import { usePostalCodeSearch } from './usePostalCodeSearch'

function setup(search: SearchFn = vi.fn<SearchFn>(async () => ({ ok: true, addresses: [] }))) {
  const onSuccess = vi.fn()
  const hook = renderHook(() => usePostalCodeSearch({ search, onSuccess }))
  return { ...hook, search, onSuccess }
}

/** 外から解決できる Promise */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

describe('usePostalCodeSearch', () => {
  it('最初は空で送信できない', () => {
    const { result } = setup()
    expect(result.current.value).toBe('')
    expect(result.current.canSubmit).toBe(false)
    expect(result.current.error).toBeNull()
    expect(result.current.result).toBeNull()
  })

  it('入力すると送信できるようになり、8文字を超えた分は切り捨てる', () => {
    const { result } = setup()
    act(() => result.current.setValue('123-45678'))
    expect(result.current.value).toBe('123-4567')
    expect(result.current.canSubmit).toBe(true)
  })

  it('空のまま submit しても何もしない', async () => {
    const { result, search } = setup()
    await act(() => result.current.submit())
    expect(search).not.toHaveBeenCalled()
    expect(result.current.error).toBeNull()
  })

  it('半角数字とハイフン以外 → API を呼ばずにエラー', async () => {
    const { result, search } = setup()
    act(() => result.current.setValue('aaaaaaaa'))
    await act(() => result.current.submit())
    expect(search).not.toHaveBeenCalled()
    expect(result.current.error).toBe(ERROR_MESSAGES.invalidCharacters)
  })

  it('形式が違う → API を呼ばずにエラー', async () => {
    const { result, search } = setup()
    act(() => result.current.setValue('12-34567'))
    await act(() => result.current.submit())
    expect(search).not.toHaveBeenCalled()
    expect(result.current.error).toBe(ERROR_MESSAGES.invalidFormat)
  })

  it('入力を変えるとエラーが消える', async () => {
    const { result } = setup()
    act(() => result.current.setValue('abc'))
    await act(() => result.current.submit())
    expect(result.current.error).not.toBeNull()
    act(() => result.current.setValue('123'))
    expect(result.current.error).toBeNull()
  })

  it('ハイフンを外した 7 桁で検索し、結果と onSuccess を返す', async () => {
    const search = vi.fn<SearchFn>(async () => ({ ok: true, addresses: [asahigaoka] }))
    const { result, onSuccess } = setup(search)
    act(() => result.current.setValue('064-0941'))
    await act(() => result.current.submit())
    expect(search).toHaveBeenCalledWith('0640941', { signal: expect.any(AbortSignal) })
    const record = { zipcode: '0640941', addresses: [asahigaoka] }
    expect(result.current.result).toEqual(record)
    expect(result.current.error).toBeNull()
    expect(result.current.isSearching).toBe(false)
    expect(onSuccess).toHaveBeenCalledWith(record)
  })

  it.each([
    ['notFound', ERROR_MESSAGES.notFound],
    ['unknown', ERROR_MESSAGES.unknown],
  ] as const)('検索の %s エラーを文言にして返す', async (kind, message) => {
    const { result, onSuccess } = setup(vi.fn<SearchFn>(async () => ({ ok: false, error: kind })))
    act(() => result.current.setValue('9999999'))
    await act(() => result.current.submit())
    expect(result.current.error).toBe(message)
    expect(result.current.result).toBeNull()
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('検索関数が例外を投げても「エラーが発生しました。」にして検索中を解除する', async () => {
    const { result, onSuccess } = setup(
      vi.fn<SearchFn>(async () => {
        throw new Error('boom')
      }),
    )
    act(() => result.current.setValue('0640941'))
    await act(() => result.current.submit())
    expect(result.current.isSearching).toBe(false)
    expect(result.current.error).toBe(ERROR_MESSAGES.unknown)
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('検索中は isSearching が true', async () => {
    const d = deferred<SearchOutcome>()
    const { result } = setup(vi.fn<SearchFn>(() => d.promise))
    act(() => result.current.setValue('0640941'))
    let pending!: Promise<void>
    act(() => {
      pending = result.current.submit()
    })
    expect(result.current.isSearching).toBe(true)
    await act(async () => {
      d.resolve({ ok: true, addresses: [asahigaoka] })
      await pending
    })
    expect(result.current.isSearching).toBe(false)
  })

  it('続けて検索したら前のリクエストを中止し、古い結果は捨てる', async () => {
    const first = deferred<SearchOutcome>()
    const second = deferred<SearchOutcome>()
    const signals: AbortSignal[] = []
    const search = vi.fn<SearchFn>((_zip, options) => {
      if (options?.signal) signals.push(options.signal)
      return signals.length === 1 ? first.promise : second.promise
    })
    const { result, onSuccess } = setup(search)

    act(() => result.current.setValue('0640941'))
    let p1!: Promise<void>
    act(() => {
      p1 = result.current.submit()
    })
    act(() => result.current.setValue('0790177'))
    let p2!: Promise<void>
    act(() => {
      p2 = result.current.submit()
    })
    expect(signals[0]?.aborted).toBe(true)

    await act(async () => {
      second.resolve({ ok: true, addresses: [] })
      first.resolve({ ok: true, addresses: [asahigaoka] })
      await Promise.all([p1, p2])
    })
    expect(result.current.result?.zipcode).toBe('0790177')
    expect(onSuccess).toHaveBeenCalledTimes(1)
  })

  it('検索中にチェックエラーになったら、検索中の状態を解除する', async () => {
    const d = deferred<SearchOutcome>()
    const { result } = setup(vi.fn<SearchFn>(() => d.promise))
    act(() => result.current.setValue('0640941'))
    act(() => {
      void result.current.submit()
    })
    act(() => result.current.setValue('abc'))
    await act(() => result.current.submit())
    expect(result.current.isSearching).toBe(false)
    expect(result.current.error).toBe(ERROR_MESSAGES.invalidCharacters)
  })

  it('アンマウントで検索中のリクエストを中止する', () => {
    const signals: AbortSignal[] = []
    const { result, unmount } = setup(
      vi.fn<SearchFn>((_zip, options) => {
        if (options?.signal) signals.push(options.signal)
        return new Promise(() => {})
      }),
    )
    act(() => result.current.setValue('0640941'))
    act(() => {
      void result.current.submit()
    })
    unmount()
    expect(signals[0]?.aborted).toBe(true)
  })
})
