/** zipcloud の結果1件（住所1つ）。kana は半角カタカナ。 */
export type Address = {
  zipcode: string
  prefcode: string
  address1: string
  address2: string
  address3: string
  kana1: string
  kana2: string
  kana3: string
}

/** 1回の検索の結果（1件＝履歴のカード1枚） */
export type SearchRecord = {
  /** ハイフンなし 7 桁 */
  zipcode: string
  addresses: Address[]
}

/** 検索関数の結果。エラーは画面に出す文言の種類で返す。 */
export type SearchOutcome =
  | { ok: true; addresses: Address[] }
  | { ok: false; error: 'notFound' | 'unknown' }

export type SearchFn = (
  zipcode: string,
  options?: { signal?: AbortSignal },
) => Promise<SearchOutcome>
