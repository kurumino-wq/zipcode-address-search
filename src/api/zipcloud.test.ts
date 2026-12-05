import { fixtureFor, type ZipcloudBody, zipcloudFixtures } from '../test/fixtures'
import {
  RESULT_LIMIT,
  searchAddress,
  searchZipcloud,
  TIMEOUT_MS,
  ZIPCLOUD_API_URL,
} from './zipcloud'

/** zipcloud と同じく text/plain で JSON を返す Response */
const respond = (body: ZipcloudBody | string, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
  })

const fetchReturning = (body: ZipcloudBody | string, status = 200) =>
  vi.fn<typeof fetch>(async () => respond(body, status))

describe('searchAddress', () => {
  it('本番の URL は zipcloud', () => {
    expect(ZIPCLOUD_API_URL).toBe('https://zipcloud.ibsnet.co.jp/api/search')
  })

  it('zipcode と limit を付けて呼ぶ', async () => {
    const fetchImpl = fetchReturning(zipcloudFixtures['0640941'])
    await searchAddress('0640941', { fetchImpl })
    const url = new URL(String(fetchImpl.mock.calls[0]?.[0]))
    expect(url.origin + url.pathname).toBe('https://zipcloud.ibsnet.co.jp/api/search')
    expect(url.searchParams.get('zipcode')).toBe('0640941')
    expect(url.searchParams.get('limit')).toBe(String(RESULT_LIMIT))
  })

  it('結果 1 件', async () => {
    const outcome = await searchAddress('0640941', {
      fetchImpl: fetchReturning(zipcloudFixtures['0640941']),
    })
    expect(outcome).toEqual({ ok: true, addresses: zipcloudFixtures['0640941'].results })
  })

  it('結果が複数（見本の 0790177 は 3 件、API の順番のまま）', async () => {
    const outcome = await searchAddress('0790177', {
      fetchImpl: fetchReturning(fixtureFor('0790177')),
    })
    expect(outcome.ok && outcome.addresses.map((a) => a.address3)).toEqual([
      '上美唄町協和',
      '上美唄町南',
      '上美唄町',
    ])
  })

  it('20 件を超える郵便番号もすべて受け取る（既定の limit では 20 件で切れる）', async () => {
    expect(zipcloudFixtures['4520961-default-limit'].results).toHaveLength(20)
    const outcome = await searchAddress('4520961', {
      fetchImpl: fetchReturning(fixtureFor('4520961')),
    })
    expect(outcome.ok && outcome.addresses).toHaveLength(66)
  })

  it('results が null → notFound', async () => {
    const outcome = await searchAddress('9999999', {
      fetchImpl: fetchReturning(zipcloudFixtures.notFound),
    })
    expect(outcome).toEqual({ ok: false, error: 'notFound' })
  })

  it('results が空配列 → notFound', async () => {
    const outcome = await searchAddress('9999999', {
      fetchImpl: fetchReturning({ status: 200, message: null, results: [] }),
    })
    expect(outcome).toEqual({ ok: false, error: 'notFound' })
  })

  it.each([
    ['status 400（パラメータのエラー）', zipcloudFixtures.badRequestLength],
    ['status 400（必須パラメータなし）', zipcloudFixtures.badRequestMissing],
    ['status 500（API 内部のエラー）', { status: 500, message: 'error', results: null }],
  ])('%s → unknown', async (_label, body) => {
    expect(await searchAddress('1234567', { fetchImpl: fetchReturning(body) })).toEqual({
      ok: false,
      error: 'unknown',
    })
  })

  it('HTTP のエラー（503 など） → unknown', async () => {
    const outcome = await searchAddress('1234567', {
      fetchImpl: fetchReturning('Service Unavailable', 503),
    })
    expect(outcome).toEqual({ ok: false, error: 'unknown' })
  })

  it('JSON として読めない → unknown', async () => {
    const outcome = await searchAddress('1234567', { fetchImpl: fetchReturning('<html>') })
    expect(outcome).toEqual({ ok: false, error: 'unknown' })
  })

  it.each([
    ['null', 'null'],
    ['status がない', JSON.stringify({ results: null })],
    [
      'results の形が違う',
      JSON.stringify({ status: 200, message: null, results: [{ zipcode: 1 }] }),
    ],
    ['results が文字列', JSON.stringify({ status: 200, message: null, results: 'x' })],
    ['results に null', JSON.stringify({ status: 200, message: null, results: [null] })],
  ])('返事の形が想定と違う（%s） → unknown', async (_label, body) => {
    expect(await searchAddress('1234567', { fetchImpl: fetchReturning(body) })).toEqual({
      ok: false,
      error: 'unknown',
    })
  })

  it('通信エラー（fetch が例外） → unknown', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await searchAddress('1234567', { fetchImpl })).toEqual({ ok: false, error: 'unknown' })
  })

  describe('中止とタイムアウト', () => {
    /** signal が中止されるまで待つ fetch */
    const hangingFetch = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          // 本物の fetch と同じく、中止済みの signal ならすぐに失敗する
          if (init?.signal?.aborted) reject(init.signal.reason)
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    )

    afterEach(() => {
      vi.useRealTimers()
    })

    it(`${TIMEOUT_MS / 1000} 秒で打ち切って unknown`, async () => {
      vi.useFakeTimers()
      const pending = searchAddress('1234567', { fetchImpl: hangingFetch })
      await vi.advanceTimersByTimeAsync(TIMEOUT_MS)
      expect(await pending).toEqual({ ok: false, error: 'unknown' })
    })

    it('呼び出し側の signal で中止できる', async () => {
      const controller = new AbortController()
      const pending = searchAddress('1234567', {
        fetchImpl: hangingFetch,
        signal: controller.signal,
      })
      controller.abort()
      expect(await pending).toEqual({ ok: false, error: 'unknown' })
    })

    it('最初から中止済みの signal なら、すぐに中止する', async () => {
      const controller = new AbortController()
      controller.abort()
      expect(
        await searchAddress('1234567', { fetchImpl: hangingFetch, signal: controller.signal }),
      ).toEqual({ ok: false, error: 'unknown' })
    })

    it('終わったらタイマーとイベントを片付ける', async () => {
      vi.useFakeTimers()
      const controller = new AbortController()
      const remove = vi.spyOn(controller.signal, 'removeEventListener')
      await searchAddress('0640941', {
        fetchImpl: fetchReturning(zipcloudFixtures['0640941']),
        signal: controller.signal,
      })
      expect(vi.getTimerCount()).toBe(0)
      expect(remove).toHaveBeenCalledWith('abort', expect.any(Function))
    })
  })
})

describe('searchZipcloud', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('グローバルの fetch で searchAddress を呼ぶ', async () => {
    const fetchMock = fetchReturning(zipcloudFixtures['0640941'])
    vi.stubGlobal('fetch', fetchMock)
    const outcome = await searchZipcloud('0640941')
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(outcome.ok).toBe(true)
  })
})
