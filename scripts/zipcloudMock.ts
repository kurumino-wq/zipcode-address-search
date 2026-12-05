/**
 * 開発用：zipcloud の郵便番号検索 API と同じ形の返事を、ローカルのデータ（KEN_ALL を変換したもの）から返す
 * Vite のプラグイン。`bun run dev:mock` のときだけアプリがこちらを呼ぶ。
 * 本物の API に負荷をかけずに、どの郵便番号でも手で試せるようにするためのもの。
 */
import { existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import type { Connect, Plugin } from 'vite'
import type { ZipAddress } from './lib/kenAll.ts'

export const MOCK_PATH = '/mock-zipcloud/api/search'
const DATA_PATH = resolve(import.meta.dirname, '../.local-data/zipcodes.json')

/** 手で試すための特別な郵便番号（本物には存在しない番号） */
export const MOCK_SERVER_ERROR_ZIPCODE = '0000500'

type ApiBody = { status: number; message: string | null; results: ZipAddress[] | null }

export function buildMockResponse(
  data: Record<string, ZipAddress[]>,
  params: URLSearchParams,
): { httpStatus: number; body: ApiBody } {
  const zipcode = (params.get('zipcode') ?? '').replace('-', '')
  if (zipcode === '') {
    return {
      httpStatus: 200,
      body: { status: 400, message: '必須パラメータが指定されていません。', results: null },
    }
  }
  if (!/^\d{7}$/.test(zipcode)) {
    return {
      httpStatus: 200,
      body: { status: 400, message: 'パラメータ「郵便番号」の桁数が不正です。', results: null },
    }
  }
  if (zipcode === MOCK_SERVER_ERROR_ZIPCODE) {
    return { httpStatus: 500, body: { status: 500, message: 'モックの内部エラー', results: null } }
  }
  const limit = Number(params.get('limit') ?? 20)
  const results = data[zipcode]?.slice(0, Number.isFinite(limit) && limit > 0 ? limit : 20) ?? null
  return { httpStatus: 200, body: { status: 200, message: null, results } }
}

type Data = Record<string, ZipAddress[]>

/** Connect のミドルウェア（テストしやすいよう、データの読み込み方を引数で受け取る） */
export function createMockHandler(load: () => Data | null): Connect.NextHandleFunction {
  return (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname !== MOCK_PATH) return next()
    const data = load()
    res.setHeader('Content-Type', 'text/plain;charset=utf-8')
    if (!data) {
      res.statusCode = 500
      res.end(
        JSON.stringify({
          status: 500,
          message:
            '.local-data/zipcodes.json がありません。bun run import:ken-all を実行してください',
          results: null,
        }),
      )
      return
    }
    const { httpStatus, body } = buildMockResponse(data, url.searchParams)
    res.statusCode = httpStatus
    res.end(JSON.stringify(body))
  }
}

/** ローカルのデータを最初のリクエストのときに 1 度だけ読み込む */
export function loadLocalData(path = DATA_PATH): () => Data | null {
  let data: Data | null = null
  return () => {
    if (data) return data
    if (!existsSync(path)) return null
    data = JSON.parse(readFileSync(path, 'utf8')) as Data
    return data
  }
}

export function zipcloudMock(): Plugin {
  const handler = createMockHandler(loadLocalData())
  return {
    name: 'zipcloud-mock',
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}
