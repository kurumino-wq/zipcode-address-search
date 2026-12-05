import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'

const FIXTURE_DIR = resolve(import.meta.dirname, '../src/test/fixtures/zipcloud')
const fixture = (name: string) => readFileSync(resolve(FIXTURE_DIR, `${name}.json`), 'utf8')

/** フィクスチャがある郵便番号 */
const KNOWN = new Set([
  '0640941',
  '0996131',
  '0995612',
  '0790177',
  '4520961',
  '1006001',
  '6040941',
  '0285102',
])

/** この郵便番号は HTTP 500、こちらは通信エラーにする */
export const SERVER_ERROR_ZIPCODE = '0000500'
export const NETWORK_ERROR_ZIPCODE = '0000600'

type Fixtures = {
  /** zipcloud へのリクエスト（フィクスチャで返す。本物の API は呼ばない） */
  apiCalls: URL[]
}

export const test = base.extend<Fixtures>({
  // auto: true … テストが apiCalls を使わなくても必ずモックを付ける（本物の API を叩かないため）
  apiCalls: [
    async ({ page }, use) => {
      const calls: URL[] = []
      // zipcloud への通信はすべてここで受け止める（想定外の URL は失敗させる）
      await page.route(
        (url) => url.hostname === 'zipcloud.ibsnet.co.jp',
        async (route) => {
          const url = new URL(route.request().url())
          if (url.pathname !== '/api/search') return route.abort('blockedbyclient')
          calls.push(url)
          const zipcode = (url.searchParams.get('zipcode') ?? '').replace('-', '')
          if (zipcode === NETWORK_ERROR_ZIPCODE) return route.abort('failed')
          if (zipcode === SERVER_ERROR_ZIPCODE) {
            return route.fulfill({
              status: 500,
              headers: { 'access-control-allow-origin': '*' },
              body: 'error',
            })
          }
          const body = KNOWN.has(zipcode) ? fixture(zipcode) : fixture('not-found')
          return route.fulfill({
            status: 200,
            contentType: 'text/plain;charset=utf-8',
            headers: { 'access-control-allow-origin': '*' },
            body,
          })
        },
      )
      await use(calls)
    },
    { auto: true },
  ],
})

export { expect }

export const input = (page: Page) => page.getByRole('textbox', { name: '郵便番号' })
export const searchButton = (page: Page) => page.getByRole('button', { name: '検索' })
export const resultSection = (page: Page) => page.getByRole('region', { name: '検索結果' })
export const historySection = (page: Page) => page.getByRole('region', { name: '検索履歴' })

/** 郵便番号を入れて検索し、結果かエラーが出るまで待つ */
export async function search(page: Page, zipcode: string) {
  await input(page).fill(zipcode)
  await searchButton(page).click()
  await expect(
    resultSection(page)
      .getByRole('article')
      .or(page.getByRole('alert').filter({ hasText: /./ })),
  ).toBeVisible()
}

/**
 * カルーセルを横にスワイプ（タッチ）またはドラッグ（マウス）する。
 * タッチの端末では pointerType: 'touch' の PointerEvent を送り、指でのスワイプを再現する。
 */
export async function swipe(page: Page, direction: 'left' | 'right', isMobile: boolean) {
  const swiper = page.locator('.swiper').first()
  const box = await swiper.boundingBox()
  if (!box) throw new Error('カルーセルが見つかりません')
  const y = box.y + Math.min(box.height / 2, 80)
  const from = box.x + box.width * (direction === 'left' ? 0.8 : 0.2)
  const to = box.x + box.width * (direction === 'left' ? 0.2 : 0.8)

  if (!isMobile) {
    await page.mouse.move(from, y)
    await page.mouse.down()
    for (let i = 1; i <= 10; i++) await page.mouse.move(from + ((to - from) * i) / 10, y)
    await page.mouse.up()
    await settle(page)
    return
  }

  await swiper.evaluate(
    (el, { from, to, y }) => {
      const target = el.querySelector('.swiper-slide-active') ?? el
      const fire = (type: string, x: number, on: EventTarget) =>
        on.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: 'touch',
            isPrimary: true,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
            composed: true,
          }),
        )
      fire('pointerdown', from, target)
      for (let i = 1; i <= 10; i++) fire('pointermove', from + ((to - from) * i) / 10, target)
      fire('pointerup', to, target)
    },
    { from, to, y },
  )
  await settle(page)
}

/** Swiper のスライドの移動（300ms）が終わるまで待つ。端で跳ね返るときも同じ */
export const settle = (page: Page) => page.waitForTimeout(400)

/** 指定した数だけ検索して履歴を作る */
export async function fillHistory(page: Page, zipcodes: string[]) {
  for (const zipcode of zipcodes) {
    await input(page).fill(zipcode)
    await searchButton(page).click()
    await expect(
      resultSection(page).getByRole('heading', { name: `郵便番号: ${zipcode}` }),
    ).toBeVisible()
  }
}
