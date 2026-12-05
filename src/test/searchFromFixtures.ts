import type { SearchFn, SearchOutcome } from '../types'
import { fixtureFor } from './fixtures'

/** フィクスチャから答える検索関数（zipcloud を叩かない）。'0000500' はその他のエラーを返す */
export function createFixtureSearch() {
  return vi.fn<SearchFn>(async (zipcode): Promise<SearchOutcome> => {
    if (zipcode === '0000500') return { ok: false, error: 'unknown' }
    const body = fixtureFor(zipcode)
    if (!body.results) return { ok: false, error: 'notFound' }
    return { ok: true, addresses: body.results }
  })
}
