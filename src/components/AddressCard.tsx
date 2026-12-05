import type { SearchRecord } from '../types'
import styles from './AddressCard.module.scss'

/** 履歴のカードで、中をスクロールさせる件数（これを超えると高さに上限を付ける） */
export const HISTORY_SCROLL_THRESHOLD = 3

type Props = {
  record: SearchRecord
  /** result：検索結果（大きめ・白地に枠線）、history：検索履歴（小さめ・グレー地） */
  variant: 'result' | 'history'
}

/** 1 回の検索の結果を 1 枚のカードで表示する（結果が複数あれば、区切り線で分けて全部並べる） */
export function AddressCard({ record, variant }: Props) {
  const scrollable = variant === 'history' && record.addresses.length > HISTORY_SCROLL_THRESHOLD
  return (
    <article className={`${styles.card} ${styles[variant]}`}>
      <h3 className={styles.zipcode}>郵便番号: {record.zipcode}</h3>
      <ul
        className={styles.addresses}
        // 履歴のカードは高さに上限があり、中をスクロールする。キーボードでもスクロールできるようにする
        tabIndex={scrollable ? 0 : undefined}
        aria-label={
          scrollable ? `${record.zipcode} の住所 ${record.addresses.length} 件` : undefined
        }
      >
        {record.addresses.map((address, index) => {
          const full = `${address.address1}${address.address2}${address.address3}`
          const kana = `${address.kana1}${address.kana2}${address.kana3}`
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: 1 枚のカードの住所の並びは変わらない。同じ住所・カナの行が並ぶこともあるので順番を含める
            <li key={`${index}|${full}|${kana}`} className={styles.address}>
              <p>住所: {full}</p>
              <p className={styles.kana}>カナ: {kana}</p>
            </li>
          )
        })}
      </ul>
    </article>
  )
}
