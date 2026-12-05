import { useEffect, useId, useRef, useState } from 'react'
import type { Swiper as SwiperInstance } from 'swiper'
import { Swiper, SwiperSlide } from 'swiper/react'
import 'swiper/css'
import { chunk, type HistoryEntry, ITEMS_PER_SLIDE } from '../lib/history'
import { AddressCard } from './AddressCard'
import styles from './HistoryCarousel.module.scss'

type Props = {
  history: HistoryEntry[]
}

/** 中身を描くスライドの範囲（表示中から前後いくつまでか） */
const RENDER_DISTANCE = 1

/**
 * 検索履歴のカルーセル。3 件で 1 スライド（PC は横に 3 枚、スマホは縦に 3 枚）。
 *
 * スライドの移動（ドラッグ・スワイプ）は Swiper に任せ、戻る・進むボタンとページネーションは
 * 自前の <button> にした。端での無効化（disabled）や読み上げの文言を、確実に自分で管理するため。
 *
 * スライドが変わってから移動が終わるまで（Swiper の speed＝300ms）は、ボタンとページネーションを
 * 受け付けない。iOS の Safari は同じボタンの素早い連続タップを落としたり遅らせたりして一定しないため、
 * 途中の操作は数えない、と決めておく。
 * Swiper の preventInteractionOnTransition は使わない。移動の終わりを transitionend で知るため、
 * 画面が動かないまま終わった移動（指を置いてすぐ離した など）では止まったままになり、
 * カルーセルが操作できなくなることがある。こちらは時間で区切るので、止まったままにはならない。
 */
export function HistoryCarousel({ history }: Props) {
  const headingId = useId()
  const [swiper, setSwiper] = useState<SwiperInstance | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  /** この時刻（performance.now()）までは、ボタンとページネーションを受け付けない */
  const lockedUntil = useRef(0)
  const slides = chunk(history, ITEMS_PER_SLIDE)
  const lastIndex = Math.max(slides.length - 1, 0)
  const current = Math.min(activeIndex, lastIndex)
  const newestId = history[0]?.id

  // 新しい検索が追加されたら、最新（1 枚目）に戻す
  useEffect(() => {
    if (newestId === undefined) return
    swiper?.slideTo(0)
    setActiveIndex(0)
  }, [newestId, swiper])

  if (history.length === 0) return null

  const goTo = (index: number) => {
    if (!swiper || performance.now() < lockedUntil.current) return
    swiper.slideTo(index)
  }

  const handleSlideChange = (s: SwiperInstance) => {
    setActiveIndex(s.activeIndex)
    lockedUntil.current = performance.now() + (s.params.speed ?? 300)
  }

  return (
    <section
      className={styles.history}
      aria-labelledby={headingId}
      aria-roledescription="カルーセル"
    >
      <h2 id={headingId} className={styles.heading}>
        検索履歴
      </h2>

      <div className={styles.viewport}>
        <button
          type="button"
          className={`${styles.nav} ${styles.prev}`}
          aria-label="前の履歴へ"
          disabled={current === 0}
          onClick={() => goTo(current - 1)}
        >
          <Chevron direction="left" />
        </button>

        <Swiper
          className={styles.swiper}
          onSwiper={setSwiper}
          onSlideChange={handleSlideChange}
          spaceBetween={24}
          slidesPerView={1}
          autoHeight
          grabCursor
          loop={false}
          watchOverflow
        >
          {slides.map((entries, slideIndex) => (
            <SwiperSlide
              key={entries[0]?.id}
              role="group"
              aria-roledescription="スライド"
              aria-label={`${slideIndex + 1} / ${slides.length}`}
              aria-hidden={slideIndex !== current || undefined}
              inert={slideIndex !== current || undefined}
            >
              {/* 表示中のスライドと、その前後だけ中身を描く（履歴が多いときに最初の表示を軽くする） */}
              {Math.abs(slideIndex - current) <= RENDER_DISTANCE ? (
                <ul className={styles.cards}>
                  {entries.map((entry) => (
                    <li key={entry.id} className={styles.cardItem}>
                      <AddressCard record={entry} variant="history" />
                    </li>
                  ))}
                </ul>
              ) : null}
            </SwiperSlide>
          ))}
        </Swiper>

        <button
          type="button"
          className={`${styles.nav} ${styles.next}`}
          aria-label="次の履歴へ"
          disabled={current >= lastIndex}
          onClick={() => goTo(current + 1)}
        >
          <Chevron direction="right" />
        </button>
      </div>

      <div className={styles.pagination}>
        {slides.map((entries, index) => (
          <button
            key={entries[0]?.id}
            type="button"
            className={styles.bullet}
            aria-label={`${index + 1} ページ目へ`}
            aria-current={index === current ? 'true' : undefined}
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </section>
  )
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path
        d={direction === 'left' ? 'M15 4 7 12l8 8' : 'm9 4 8 8-8 8'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
