import { useCallback, useEffect, useRef, useState } from 'react'
import { clampPostalCodeInput, ERROR_MESSAGES, validatePostalCode } from '../lib/postalCode'
import type { SearchFn, SearchOutcome, SearchRecord } from '../types'

type Options = {
  /** 住所を検索する関数（本番は zipcloud、テストではモックを渡す） */
  search: SearchFn
  /** 検索に成功したときに呼ばれる（履歴への追加に使う） */
  onSuccess?: (record: SearchRecord) => void
}

/**
 * 郵便番号の入力・チェック・検索の状態をまとめたカスタムフック。
 *
 * - 入力が空のときは送信できない（canSubmit = false）
 * - 入力は 8 文字までに切り詰める
 * - チェックに通らないときは API を呼ばずにエラー文を返す
 * - 入力を変えたらエラー文を消す（直している最中に古いエラーが残らないように）
 * - 検索中に次の検索をしたら、前のリクエストは中止して結果を捨てる
 */
export function usePostalCodeSearch({ search, onSuccess }: Options) {
  const [value, setRawValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SearchRecord | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const controllerRef = useRef<AbortController | null>(null)

  // 最新のコールバックを参照する（submit を作り直さないため）
  const searchRef = useRef(search)
  const onSuccessRef = useRef(onSuccess)
  useEffect(() => {
    searchRef.current = search
    onSuccessRef.current = onSuccess
  })

  // 画面を離れたら検索中のリクエストを中止する
  useEffect(() => () => controllerRef.current?.abort(), [])

  const setValue = useCallback((next: string) => {
    setRawValue(clampPostalCodeInput(next))
    setError(null)
  }, [])

  const submit = useCallback(async () => {
    if (value === '') return

    const validation = validatePostalCode(value)
    if (!validation.ok) {
      controllerRef.current?.abort()
      setIsSearching(false)
      setResult(null)
      setError(ERROR_MESSAGES[validation.error])
      return
    }

    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller

    setIsSearching(true)
    setError(null)
    setResult(null)

    let outcome: SearchOutcome
    try {
      outcome = await searchRef.current(validation.zipcode, { signal: controller.signal })
    } catch {
      // 検索関数は例外を投げない約束だが、念のため「その他のエラー」として扱い、検索中のまま固まらないようにする
      outcome = { ok: false, error: 'unknown' }
    }
    // 後から別の検索が始まっていたら、この結果は捨てる
    if (controller.signal.aborted) return

    setIsSearching(false)
    if (outcome.ok) {
      const record: SearchRecord = { zipcode: validation.zipcode, addresses: outcome.addresses }
      setResult(record)
      onSuccessRef.current?.(record)
    } else {
      setError(ERROR_MESSAGES[outcome.error])
    }
  }, [value])

  return {
    value,
    setValue,
    submit,
    error,
    result,
    isSearching,
    canSubmit: value !== '',
  }
}
