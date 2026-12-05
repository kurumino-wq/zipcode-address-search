import { lazy, Suspense } from 'react'
import styles from './App.module.scss'
import { searchZipcloud } from './api/zipcloud'
import { AddressCard } from './components/AddressCard'
import { SearchForm } from './components/SearchForm'
import { usePostalCodeSearch } from './hooks/usePostalCodeSearch'
import { useSearchHistory } from './hooks/useSearchHistory'
import type { SearchFn } from './types'

// 検索履歴のカルーセル（Swiper を含む）は、履歴があるときだけ読み込む（最初の JS を小さくする）
const loadHistoryCarousel = () => import('./components/HistoryCarousel')
const HistoryCarousel = lazy(() =>
  loadHistoryCarousel().then((m) => ({ default: m.HistoryCarousel })),
)

type Props = {
  /** 住所の検索（テストではモックを渡す） */
  search?: SearchFn
}

function App({ search = searchZipcloud }: Props) {
  const { history, add } = useSearchHistory()
  const { value, setValue, submit, error, result, isSearching, canSubmit } = usePostalCodeSearch({
    search,
    onSuccess: add,
  })

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>住所検索</h1>
        <p className={styles.description}>
          郵便番号を入力して住所を検索できます。
          <br />
          郵便番号はハイフン「-」有無どちらでも検索可能です。
          <br />
          （000-0000, 0000000 の形式で入力してください。）
        </p>
      </header>

      <SearchForm
        value={value}
        onChange={(next) => {
          // 最初の検索の前に、カルーセルを先に読み込んでおく
          void loadHistoryCarousel()
          setValue(next)
        }}
        onSubmit={() => void submit()}
        canSubmit={canSubmit}
        isSearching={isSearching}
        error={error}
      />

      <section className={styles.result} aria-labelledby="result-heading" aria-live="polite">
        <h2 id="result-heading" className="visually-hidden">
          検索結果
        </h2>
        {result && <AddressCard record={result} variant="result" />}
      </section>

      {history.length > 0 && (
        <Suspense fallback={null}>
          <HistoryCarousel history={history} />
        </Suspense>
      )}
    </main>
  )
}

export default App
