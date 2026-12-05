import {
  expect,
  input,
  NETWORK_ERROR_ZIPCODE,
  resultSection,
  SERVER_ERROR_ZIPCODE,
  search,
  searchButton,
  test,
} from './support.ts'

const MESSAGES = {
  invalidCharacters: '郵便番号は半角数字のみまたは半角数字とハイフンのみで入力してください。',
  invalidFormat: '郵便番号は半角数字でハイフンありの 8 桁かハイフンなしの 7 桁で入力してください。',
  notFound: '郵便番号が存在しません。',
  unknown: 'エラーが発生しました。',
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('タイトル・説明文・入力欄・検索ボタンがあり、最初は API を呼ばない', async ({
  page,
  apiCalls,
}) => {
  await expect(page).toHaveTitle('住所検索')
  await expect(page.getByRole('heading', { level: 1, name: '住所検索' })).toBeVisible()
  await expect(page.getByText('郵便番号を入力して住所を検索できます。')).toBeVisible()
  await expect(input(page)).toBeVisible()
  await expect(input(page)).toHaveAttribute('placeholder', '郵便番号を入力してください。')
  await expect(searchButton(page)).toBeVisible()
  expect(apiCalls).toHaveLength(0)
})

test('空欄のときは検索ボタンを押せない', async ({ page }) => {
  await expect(searchButton(page)).toBeDisabled()
  await input(page).fill('1')
  await expect(searchButton(page)).toBeEnabled()
  await input(page).fill('')
  await expect(searchButton(page)).toBeDisabled()
})

test('8 文字を超えて入力できない（キー入力・貼り付け）', async ({ page }) => {
  await input(page).pressSequentially('123-45678')
  await expect(input(page)).toHaveValue('123-4567')
  await input(page).fill('')
  await input(page).focus()
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', '1234567890')
    document.activeElement?.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    )
  })
  await page.keyboard.insertText('1234567890')
  await expect(input(page)).toHaveValue('12345678')
})

test('半角数字とハイフン以外 → API を呼ばずに入力欄の下にエラー', async ({ page, apiCalls }) => {
  await search(page, 'aaaaaaaa')
  const alert = page.getByRole('alert')
  await expect(alert).toHaveText(MESSAGES.invalidCharacters)
  expect(apiCalls).toHaveLength(0)
  // 入力欄の下に出ている
  const inputBox = await input(page).boundingBox()
  const alertBox = await alert.boundingBox()
  expect(alertBox?.y).toBeGreaterThan((inputBox?.y ?? 0) + (inputBox?.height ?? 0))
})

test('全角数字も API を呼ばずにエラー', async ({ page, apiCalls }) => {
  await search(page, '０６４０９４１')
  await expect(page.getByRole('alert')).toHaveText(MESSAGES.invalidCharacters)
  expect(apiCalls).toHaveLength(0)
})

for (const value of ['123456', '12-34567', '1234-567', '--------']) {
  test(`形式が違う（${value}）→ API を呼ばずにエラー`, async ({ page, apiCalls }) => {
    await search(page, value)
    await expect(page.getByRole('alert')).toHaveText(MESSAGES.invalidFormat)
    expect(apiCalls).toHaveLength(0)
  })
}

test('存在しない郵便番号 → 「郵便番号が存在しません。」', async ({ page, apiCalls }) => {
  await search(page, '999-9999')
  await expect(page.getByRole('alert')).toHaveText(MESSAGES.notFound)
  expect(apiCalls).toHaveLength(1)
  expect(apiCalls[0]?.searchParams.get('zipcode')).toBe('9999999')
})

test('API のエラー（HTTP 500）→ 「エラーが発生しました。」', async ({ page }) => {
  await search(page, SERVER_ERROR_ZIPCODE)
  await expect(page.getByRole('alert')).toHaveText(MESSAGES.unknown)
})

test('通信エラー → 「エラーが発生しました。」', async ({ page }) => {
  await search(page, NETWORK_ERROR_ZIPCODE)
  await expect(page.getByRole('alert')).toHaveText(MESSAGES.unknown)
})

test('検索すると、画面の下に郵便番号・住所・カナを表示する', async ({ page, apiCalls }) => {
  await search(page, '064-0941')
  expect(apiCalls[0]?.searchParams.get('zipcode')).toBe('0640941')
  const card = resultSection(page).getByRole('article')
  await expect(card.getByRole('heading', { name: '郵便番号: 0640941' })).toBeVisible()
  await expect(card.getByText('住所: 北海道札幌市中央区旭ケ丘')).toBeVisible()
  await expect(card.getByText('カナ: ﾎｯｶｲﾄﾞｳｻｯﾎﾟﾛｼﾁｭｳｵｳｸｱｻﾋｶﾞｵｶ')).toBeVisible()
  // 入力欄より下にある
  const inputBox = await input(page).boundingBox()
  const cardBox = await card.boundingBox()
  expect(cardBox?.y).toBeGreaterThan(inputBox?.y ?? 0)
})

test('Enter キーでも検索できる', async ({ page }) => {
  await input(page).fill('0640941')
  await input(page).press('Enter')
  await expect(resultSection(page).getByRole('article')).toBeVisible()
})

test('結果が複数あるときはすべて表示する（見本の 0790177 は 3 件、4520961 は 66 件）', async ({
  page,
  apiCalls,
}) => {
  await search(page, '0790177')
  const items = resultSection(page).getByRole('listitem')
  await expect(items).toHaveCount(3)
  await expect(items.nth(0)).toContainText('北海道美唄市上美唄町協和')

  await search(page, '4520961')
  await expect(
    resultSection(page).getByRole('heading', { name: '郵便番号: 4520961' }),
  ).toBeVisible()
  await expect(items).toHaveCount(66)
  expect(apiCalls.at(-1)?.searchParams.get('limit')).toBe('100')
})

test('入力し直すとエラーが消える', async ({ page }) => {
  await search(page, 'abc')
  await expect(page.getByRole('alert')).toHaveText(MESSAGES.invalidCharacters)
  await input(page).click()
  await input(page).press('End')
  await input(page).press('Backspace')
  await expect(input(page)).toHaveValue('ab')
  await expect(page.getByRole('alert')).toBeEmpty()
})
