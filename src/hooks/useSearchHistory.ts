import { useCallback, useState } from 'react'
import { addHistoryEntry, type HistoryEntry, loadHistory, saveHistory } from '../lib/history'
import type { SearchRecord } from '../types'

/** 検索履歴（localStorage に保存し、リロードしても残す） */
export function useSearchHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory())

  const add = useCallback((record: SearchRecord) => {
    setHistory((current) => {
      const next = addHistoryEntry(current, record)
      saveHistory(next)
      return next
    })
  }, [])

  return { history, add }
}
