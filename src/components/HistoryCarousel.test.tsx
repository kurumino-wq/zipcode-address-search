import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addHistoryEntry, type HistoryEntry } from '../lib/history'
import { asahigaoka } from '../test/addresses'
import { zipcloudFixtures } from '../test/fixtures'
import { HistoryCarousel } from './HistoryCarousel'

function makeHistory(count: number): HistoryEntry[] {
  let list: HistoryEntry[] = []
  for (let i = count - 1; i >= 0; i--) {
    list = addHistoryEntry(list, { zipcode: String(i).padStart(7, '0'), addresses: [asahigaoka] })
  }
  return list
}

const slides = () => screen.getAllByRole('group', { hidden: true })
const prev = () => screen.getByRole('button', { name: '前の履歴へ' })
const next = () => screen.getByRole('button', { name: '次の履歴へ' })
const bullets = () => screen.getAllByRole('button', { name: /ページ目へ/ })

/** 移動の途中（300ms）はボタンを受け付けないので、時計を進めて移動を終わらせる */
let now = 0
const finishMove = () => {
  now += 1000
}

describe('HistoryCarousel', () => {
  beforeEach(() => {
    now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('履歴がなければ何も出さない', () => {
    const { container } = render(<HistoryCarousel history={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('見出し「検索履歴」と、3 件ずつのスライドを出す（1 件＝1 カード）', () => {
    render(<HistoryCarousel history={makeHistory(7)} />)
    expect(screen.getByRole('heading', { level: 2, name: '検索履歴' })).toBeInTheDocument()
    expect(slides()).toHaveLength(3)
    const [first, second] = slides()
    expect(within(first as HTMLElement).getAllByRole('article', { hidden: true })).toHaveLength(3)
    expect(within(second as HTMLElement).getAllByRole('article', { hidden: true })).toHaveLength(3)
    expect(slides().map((s) => s.getAttribute('aria-label'))).toEqual(['1 / 3', '2 / 3', '3 / 3'])
  })

  it('中身を描くのは表示中のスライドと前後 1 枚だけ（移動すると描き直す）', async () => {
    const user = userEvent.setup()
    render(<HistoryCarousel history={makeHistory(12)} />)
    const counts = () =>
      slides().map((s) => within(s).queryAllByRole('article', { hidden: true }).length)
    expect(counts()).toEqual([3, 3, 0, 0])
    await user.click(bullets()[3] as HTMLElement)
    expect(counts()).toEqual([0, 0, 3, 3])
  })

  it('新しい順に並べる', () => {
    render(<HistoryCarousel history={makeHistory(4)} />)
    const headings = within(slides()[0] as HTMLElement).getAllByRole('heading', { level: 3 })
    expect(headings.map((h) => h.textContent)).toEqual([
      '郵便番号: 0000000',
      '郵便番号: 0000001',
      '郵便番号: 0000002',
    ])
  })

  it('最初は戻るボタンが無効、ページネーションはスライドの数だけ', () => {
    render(<HistoryCarousel history={makeHistory(7)} />)
    expect(prev()).toBeDisabled()
    expect(next()).toBeEnabled()
    expect(bullets()).toHaveLength(3)
    expect(bullets()[0]).toHaveAttribute('aria-current', 'true')
  })

  it('スライドが 1 枚だけなら、戻る・進むの両方が無効', () => {
    render(<HistoryCarousel history={makeHistory(2)} />)
    expect(prev()).toBeDisabled()
    expect(next()).toBeDisabled()
  })

  it('進む・戻る・ページネーションで移動し、最後では進むが無効（ループしない）', async () => {
    const user = userEvent.setup()
    render(<HistoryCarousel history={makeHistory(7)} />)

    await user.click(next())
    expect(bullets()[1]).toHaveAttribute('aria-current', 'true')
    expect(prev()).toBeEnabled()

    finishMove()
    await user.click(bullets()[2] as HTMLElement)
    expect(bullets()[2]).toHaveAttribute('aria-current', 'true')
    expect(next()).toBeDisabled()

    finishMove()
    await user.click(prev())
    expect(bullets()[1]).toHaveAttribute('aria-current', 'true')
  })

  it('移動の途中（300ms）は、戻る・進む・ページネーションを受け付けない', async () => {
    const user = userEvent.setup()
    render(<HistoryCarousel history={makeHistory(10)} />)

    await user.click(next())
    expect(bullets()[1]).toHaveAttribute('aria-current', 'true')

    // 連打しても、移動の途中は数えない
    now += 299
    await user.click(next())
    await user.click(bullets()[3] as HTMLElement)
    await user.click(prev())
    expect(bullets()[1]).toHaveAttribute('aria-current', 'true')

    // 移動が終われば、また受け付ける
    now += 1
    await user.click(next())
    expect(bullets()[2]).toHaveAttribute('aria-current', 'true')
  })

  it('見えていないスライドは読み上げ・フォーカスの対象から外す', async () => {
    const user = userEvent.setup()
    render(<HistoryCarousel history={makeHistory(4)} />)
    const [first, second] = slides()
    expect(first).not.toHaveAttribute('aria-hidden')
    expect(second).toHaveAttribute('aria-hidden', 'true')
    expect(second).toHaveAttribute('inert')
    await user.click(next())
    expect(first).toHaveAttribute('aria-hidden', 'true')
    expect(second).not.toHaveAttribute('aria-hidden')
  })

  it('新しい検索が追加されたら最初のスライドに戻る', async () => {
    const user = userEvent.setup()
    const history = makeHistory(7)
    const { rerender } = render(<HistoryCarousel history={history} />)
    await user.click(bullets()[2] as HTMLElement)
    expect(bullets()[2]).toHaveAttribute('aria-current', 'true')
    act(() => {
      rerender(
        <HistoryCarousel
          history={addHistoryEntry(history, { zipcode: '9999999', addresses: [] })}
        />,
      )
    })
    expect(bullets()[0]).toHaveAttribute('aria-current', 'true')
    expect(prev()).toBeDisabled()
  })

  it('住所が多いカードは、中をスクロールできるようにしてキーボードでも届くようにする', () => {
    const many = addHistoryEntry([], {
      zipcode: '4520961',
      addresses: zipcloudFixtures['4520961'].results,
    })
    const few = addHistoryEntry(many, { zipcode: '0640941', addresses: [asahigaoka] })
    render(<HistoryCarousel history={few} />)
    const lists = within(slides()[0] as HTMLElement).getAllByRole('list', { hidden: true })
    const scrollable = lists.filter((l) => l.hasAttribute('tabindex'))
    expect(scrollable).toHaveLength(1)
    expect(scrollable[0]).toHaveAccessibleName('4520961 の住所 66 件')
  })
})
