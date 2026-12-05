import { useId } from 'react'
import { POSTAL_CODE_MAX_LENGTH } from '../lib/postalCode'
import styles from './SearchForm.module.scss'

type Props = {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  canSubmit: boolean
  isSearching: boolean
  error: string | null
}

/** 郵便番号の入力欄と検索ボタン。エラー文は入力欄の下に出す */
export function SearchForm({ value, onChange, onSubmit, canSubmit, isSearching, error }: Props) {
  const inputId = useId()
  const errorId = useId()

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <div className={styles.row}>
        <label htmlFor={inputId} className="visually-hidden">
          郵便番号
        </label>
        <input
          id={inputId}
          className={styles.input}
          type="text"
          name="zipcode"
          autoComplete="postal-code"
          placeholder="郵便番号を入力してください。"
          maxLength={POSTAL_CODE_MAX_LENGTH}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <button
          className={styles.button}
          type="submit"
          disabled={!canSubmit}
          aria-busy={isSearching || undefined}
        >
          検索
        </button>
      </div>
      <p id={errorId} className={styles.error} role="alert">
        {error}
      </p>
    </form>
  )
}
