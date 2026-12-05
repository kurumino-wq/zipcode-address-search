import { mkdtempSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ZipAddress } from './lib/kenAll.ts'
import {
  buildMockResponse,
  createMockHandler,
  loadLocalData,
  MOCK_PATH,
  MOCK_SERVER_ERROR_ZIPCODE,
  zipcloudMock,
} from './zipcloudMock.ts'

const address = (n: number): ZipAddress => ({
  address1: '愛知県',
  address2: 'あま市',
  address3: `春日${n}`,
  kana1: '',
  kana2: '',
  kana3: '',
  prefcode: '23',
  zipcode: '4520961',
})
const data = { '4520961': Array.from({ length: 30 }, (_, i) => address(i)) }
const call = (query: Record<string, string>) => buildMockResponse(data, new URLSearchParams(query))

describe('buildMockResponse（zipcloud と同じ返事）', () => {
  it('見つかった → status 200、既定は 20 件まで', () => {
    const { httpStatus, body } = call({ zipcode: '452-0961' })
    expect(httpStatus).toBe(200)
    expect(body.status).toBe(200)
    expect(body.results).toHaveLength(20)
  })

  it('limit を指定できる', () => {
    expect(call({ zipcode: '4520961', limit: '100' }).body.results).toHaveLength(30)
    expect(call({ zipcode: '4520961', limit: 'abc' }).body.results).toHaveLength(20)
  })

  it('見つからない → results null', () => {
    expect(call({ zipcode: '9999999' }).body).toEqual({ status: 200, message: null, results: null })
  })

  it('zipcode がない・桁数が違う → status 400', () => {
    expect(call({}).body.status).toBe(400)
    expect(call({ zipcode: '123' }).body).toEqual({
      status: 400,
      message: 'パラメータ「郵便番号」の桁数が不正です。',
      results: null,
    })
  })

  it(`${MOCK_SERVER_ERROR_ZIPCODE} は HTTP 500（手でエラー表示を試す用）`, () => {
    expect(call({ zipcode: MOCK_SERVER_ERROR_ZIPCODE }).httpStatus).toBe(500)
  })
})

describe('createMockHandler', () => {
  const run = (url: string, load: () => typeof data | null) => {
    const res = { statusCode: 0, headers: {} as Record<string, string>, body: '' }
    const fakeRes = {
      setHeader: (k: string, v: string) => {
        res.headers[k] = v
      },
      end: (b: string) => {
        res.body = b
      },
      set statusCode(v: number) {
        res.statusCode = v
      },
    } as unknown as ServerResponse
    const next = vi.fn()
    createMockHandler(load)({ url } as IncomingMessage, fakeRes, next)
    return { res, next }
  }

  it('モックの URL 以外は次へ回す', () => {
    const { next } = run('/index.html', () => data)
    expect(next).toHaveBeenCalled()
  })

  it('zipcloud と同じく text/plain で JSON を返す', () => {
    const { res, next } = run(`${MOCK_PATH}?zipcode=4520961&limit=100`, () => data)
    expect(next).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(200)
    expect(res.headers['Content-Type']).toBe('text/plain;charset=utf-8')
    expect(JSON.parse(res.body).results).toHaveLength(30)
  })

  it('データがないときは 500 と案内を返す', () => {
    const { res } = run(`${MOCK_PATH}?zipcode=4520961`, () => null)
    expect(res.statusCode).toBe(500)
    expect(JSON.parse(res.body).message).toContain('import:ken-all')
  })
})

describe('loadLocalData', () => {
  it('ファイルがなければ null、あれば 1 度だけ読み込む', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zipcloud-mock-'))
    const path = join(dir, 'zipcodes.json')
    const load = loadLocalData(path)
    expect(load()).toBeNull()
    writeFileSync(path, JSON.stringify(data))
    const first = load()
    expect(first?.['4520961']).toHaveLength(30)
    expect(load()).toBe(first)
  })
})

describe('zipcloudMock', () => {
  it('開発サーバーとプレビューサーバーの両方にミドルウェアを付ける', () => {
    const plugin = zipcloudMock()
    const use = vi.fn()
    const server = { middlewares: { use } }
    ;(plugin.configureServer as (s: unknown) => void)(server)
    ;(plugin.configurePreviewServer as (s: unknown) => void)(server)
    expect(use).toHaveBeenCalledTimes(2)
  })
})
