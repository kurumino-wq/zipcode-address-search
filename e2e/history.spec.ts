import { expect, fillHistory, historySection, settle, swipe, test } from './support.ts'

const SEVEN = ['0790177', '0995612', '0996131', '0640941', '1006001', '6040941', '0285102']

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

const slides = (page: import('@playwright/test').Page) =>
  historySection(page).locator('.swiper-slide')
const activeCards = (page: import('@playwright/test').Page) =>
  historySection(page).locator('.swiper-slide-active article')
const bullets = (page: import('@playwright/test').Page) =>
  historySection(page).getByRole('button', { name: /ページ目へ/ })
const prev = (page: import('@playwright/test').Page) =>
  historySection(page).getByRole('button', { name: '前の履歴へ' })
const next = (page: import('@playwright/test').Page) =>
  historySection(page).getByRole('button', { name: '次の履歴へ' })

async function expectPage(page: import('@playwright/test').Page, index: number) {
  await expect(bullets(page).nth(index)).toHaveAttribute('aria-current', 'true')
  await expect(slides(page).nth(index)).toHaveClass(/swiper-slide-active/)
  // 移動が終わるまで待つ（移動の途中はボタンを受け付けない仕様なので、次の操作はそのあと）
  await settle(page)
}

test('検索結果を 1 件＝1 カードで履歴に追加し、3 件ごとのスライドにする（新しい順）', async ({
  page,
}) => {
  await fillHistory(page, SEVEN)
  await expect(slides(page)).toHaveCount(3)
  await expect(bullets(page)).toHaveCount(3)
  await expect(activeCards(page)).toHaveCount(3)
  await expect(activeCards(page).first()).toContainText('郵便番号: 0285102')
})

test('PC は横に 3 枚（1 行）、スマホは縦に 3 枚（1 列）', async ({ page, isMobile }) => {
  await fillHistory(page, SEVEN.slice(0, 3))
  const boxes = await Promise.all(
    [0, 1, 2].map(async (i) => (await activeCards(page).nth(i).boundingBox()) ?? { x: 0, y: 0 }),
  )
  const [a, b, c] = boxes as [
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number },
  ]
  if (isMobile) {
    expect(Math.abs(a.x - b.x)).toBeLessThan(1)
    expect(Math.abs(b.x - c.x)).toBeLessThan(1)
    expect(b.y).toBeGreaterThan(a.y)
    expect(c.y).toBeGreaterThan(b.y)
  } else {
    expect(Math.abs(a.y - b.y)).toBeLessThan(1)
    expect(Math.abs(b.y - c.y)).toBeLessThan(1)
    expect(b.x).toBeGreaterThan(a.x)
    expect(c.x).toBeGreaterThan(b.x)
  }
})

test('768px を境に並び方が変わる（ブレイクポイント）', async ({ page, isMobile }) => {
  test.skip(isMobile, 'デスクトップのブラウザで画面幅を変えて確かめる')
  await fillHistory(page, SEVEN.slice(0, 3))
  const sameRow = async () => {
    const [a, b] = await Promise.all([0, 1].map((i) => activeCards(page).nth(i).boundingBox()))
    return Math.abs((a?.y ?? 0) - (b?.y ?? 1)) < 1
  }
  await page.setViewportSize({ width: 767, height: 900 })
  await expect.poll(sameRow).toBe(false)
  await page.setViewportSize({ width: 768, height: 900 })
  await expect.poll(sameRow).toBe(true)
})

test('戻る・進むボタン：最初は戻るが無効、最後は進むが無効、ループしない', async ({
  page,
  browserName,
  isMobile,
}) => {
  // Playwright の iPhone のまね（WebKit + isMobile）は、同じ場所を 1 秒以内に続けてタップすると
  // 2 回目を「ダブルタップ」とみなしてクリックを出さない。本物の iPhone では 0.7 秒あければ
  // 毎回クリックになることを確かめたので、ここではテストの都合として、同じボタンを続けて押す前に間をあける
  const beforeSameButtonAgain = () =>
    browserName === 'webkit' && isMobile ? page.waitForTimeout(1000) : Promise.resolve()

  await fillHistory(page, SEVEN)
  await expect(prev(page)).toBeDisabled()
  await expect(next(page)).toBeEnabled()

  await next(page).click()
  await expectPage(page, 1)
  await expect(prev(page)).toBeEnabled()

  await beforeSameButtonAgain()
  await next(page).click()
  await expectPage(page, 2)
  await expect(next(page)).toBeDisabled()
  await expect(activeCards(page)).toHaveCount(1)

  await prev(page).click()
  await expectPage(page, 1)
  await beforeSameButtonAgain()
  await prev(page).click()
  await expectPage(page, 0)
  await expect(prev(page)).toBeDisabled()
})

test('移動の途中に戻る・進むを連打しても、1 枚ずつしか動かない', async ({ page }) => {
  await fillHistory(page, SEVEN)
  // iOS の連続タップの扱い（落とす・遅らせる）に左右されないよう、クリックは JS で直接送る
  const press = () => next(page).evaluate((b: HTMLButtonElement) => b.click())
  await press()
  await page.waitForTimeout(50)
  await press()
  await page.waitForTimeout(50)
  await press()
  await expectPage(page, 1)

  // 移動が終われば、また受け付ける
  await press()
  await expectPage(page, 2)
})

test('ページネーションをクリックすると、そのスライドに移動する', async ({ page }) => {
  await fillHistory(page, SEVEN)
  await bullets(page).nth(2).click()
  await expectPage(page, 2)
  await bullets(page).nth(0).click()
  await expectPage(page, 0)
})

test('ドラッグ・スワイプで左右に移動し、端ではそれ以上動かない（ループしない）', async ({
  page,
  isMobile,
}) => {
  await fillHistory(page, SEVEN)
  await swipe(page, 'right', isMobile)
  await expectPage(page, 0)

  await swipe(page, 'left', isMobile)
  await expectPage(page, 1)
  await swipe(page, 'left', isMobile)
  await expectPage(page, 2)
  await swipe(page, 'left', isMobile)
  await expectPage(page, 2)

  await swipe(page, 'right', isMobile)
  await expectPage(page, 1)
})

test('新しく検索すると最初のスライドに戻る', async ({ page }) => {
  await fillHistory(page, SEVEN)
  await bullets(page).nth(2).click()
  await expectPage(page, 2)
  await fillHistory(page, ['0640941'])
  await expectPage(page, 0)
  await expect(activeCards(page).first()).toContainText('郵便番号: 0640941')
})

test('同じ郵便番号を何度検索しても、その回数だけ残る', async ({ page }) => {
  await fillHistory(page, ['0790177', '0790177', '0790177'])
  await expect(activeCards(page)).toHaveCount(3)
})

test('リロードしても履歴が残る', async ({ page }) => {
  await fillHistory(page, SEVEN.slice(0, 4))
  await page.reload()
  await expect(slides(page)).toHaveCount(2)
  await expect(activeCards(page).first()).toContainText('郵便番号: 0640941')
})

test('住所が 66 件ある履歴のカードは中をスクロールでき、カルーセルが伸びすぎない', async ({
  page,
}) => {
  await fillHistory(page, ['4520961'])
  const list = historySection(page).getByRole('list', { name: '4520961 の住所 66 件' })
  await expect(list).toBeVisible()
  const { clientHeight, scrollHeight } = await list.evaluate((el) => ({
    clientHeight: el.clientHeight,
    scrollHeight: el.scrollHeight,
  }))
  expect(scrollHeight).toBeGreaterThan(clientHeight)
  expect(clientHeight).toBeLessThanOrEqual(240)
  // キーボードでもスクロールできる
  await list.focus()
  await page.keyboard.press('PageDown')
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
})
