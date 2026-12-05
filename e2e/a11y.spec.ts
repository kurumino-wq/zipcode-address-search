import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, fillHistory, search, test } from './support.ts'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  )
  expect(summary).toEqual([])
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('アクセシビリティ（axe）：最初の画面', async ({ page }) => {
  await expectNoViolations(page)
})

test('アクセシビリティ（axe）：エラーの表示', async ({ page }) => {
  await search(page, 'aaaaaaaa')
  await expectNoViolations(page)
})

test('アクセシビリティ（axe）：検索結果と検索履歴（2 ページ目・住所 66 件のカードを含む）', async ({
  page,
}) => {
  await fillHistory(page, ['4520961', '0790177', '0995612', '0996131', '0640941'])
  await expectNoViolations(page)
  await page.getByRole('button', { name: '次の履歴へ' }).click()
  await expect(page.getByRole('button', { name: '2 ページ目へ' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expectNoViolations(page)
})
