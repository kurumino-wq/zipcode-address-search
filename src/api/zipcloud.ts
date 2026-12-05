import type { Address, SearchFn, SearchOutcome } from '../types'

/** zipcloud の郵便番号検索 API（https://zipcloud.ibsnet.co.jp/doc/api） */
export const ZIPCLOUD_API_URL: string =
  import.meta.env.VITE_ZIPCLOUD_API_URL || 'https://zipcloud.ibsnet.co.jp/api/search'

/**
 * 1 つの郵便番号で返す件数の上限。API の既定は 20 件だが、20 件を超える郵便番号がある
 * （例：4520961 は 60 件以上）ので、課題の「取得したすべてを表示」を満たすよう多めに指定する。
 */
export const RESULT_LIMIT = 100

/** タイムアウト（ミリ秒） */
export const TIMEOUT_MS = 10_000

type ZipcloudResponse = {
  status: number
  message: string | null
  results: Address[] | null
}

const isString = (v: unknown): v is string => typeof v === 'string'

function isAddress(value: unknown): value is Address {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    isString(v.zipcode) &&
    isString(v.address1) &&
    isString(v.address2) &&
    isString(v.address3) &&
    isString(v.kana1) &&
    isString(v.kana2) &&
    isString(v.kana3)
  )
}

function isZipcloudResponse(value: unknown): value is ZipcloudResponse {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    typeof v.status === 'number' &&
    (v.results === null || (Array.isArray(v.results) && v.results.every(isAddress)))
  )
}

/** 呼び出し側の signal とタイムアウトのどちらでも中止できる signal を作る（Safari 17.3 以前の AbortSignal.any 未対応に備えて自前で） */
function withTimeout(signal: AbortSignal | undefined, ms: number) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), ms)
  const onAbort = () => controller.abort(signal?.reason)
  if (signal?.aborted) onAbort()
  else signal?.addEventListener('abort', onAbort, { once: true })
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    },
  }
}

type Options = {
  signal?: AbortSignal
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

/**
 * 郵便番号（ハイフンなし 7 桁）で住所を検索する。例外は投げず、結果を SearchOutcome で返す。
 *
 * - status 200 かつ results が配列 → ok
 * - status 200 かつ results が null → notFound（郵便番号が存在しません。）
 * - それ以外（status 400/500、HTTP エラー、通信エラー、JSON が壊れている、タイムアウト） → unknown（エラーが発生しました。）
 */
export async function searchAddress(
  zipcode: string,
  options: Options = {},
): Promise<SearchOutcome> {
  const { signal, timeoutMs = TIMEOUT_MS, fetchImpl = fetch } = options
  const url = new URL(ZIPCLOUD_API_URL, globalThis.location?.href)
  url.searchParams.set('zipcode', zipcode)
  url.searchParams.set('limit', String(RESULT_LIMIT))

  const timeout = withTimeout(signal, timeoutMs)
  try {
    const res = await fetchImpl(url, { signal: timeout.signal })
    if (!res.ok) return { ok: false, error: 'unknown' }
    const body: unknown = await res.json()
    if (!isZipcloudResponse(body) || body.status !== 200) return { ok: false, error: 'unknown' }
    if (body.results === null || body.results.length === 0) return { ok: false, error: 'notFound' }
    return { ok: true, addresses: body.results }
  } catch {
    return { ok: false, error: 'unknown' }
  } finally {
    timeout.dispose()
  }
}

/** フックに渡す形（SearchFn）にしたもの */
export const searchZipcloud: SearchFn = (zipcode, options) => searchAddress(zipcode, options)
