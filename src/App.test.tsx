import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { ERROR_MESSAGES } from './lib/postalCode'
import { createFixtureSearch } from './test/searchFromFixtures'

function setup() {
  const search = createFixtureSearch()
  const user = userEvent.setup()
  render(<App search={search} />)
  const input = screen.getByRole('textbox', { name: '郵便番号' })
  const button = screen.getByRole('button', { name: '検索' })
  const resultSection = screen.getByRole('region', { name: '検索結果' })
  return { search, user, input, button, resultSection }
}

describe('App（画面）', () => {
  it('タイトル・説明文・入力欄・検索ボタンがある', () => {
    const { input, button } = setup()
    expect(screen.getByRole('heading', { level: 1, name: '住所検索' })).toBeInTheDocument()
    expect(screen.getByText(/郵便番号を入力して住所を検索できます。/)).toBeInTheDocument()
    expect(screen.getByText(/000-0000, 0000000 の形式で入力してください。/)).toBeInTheDocument()
    expect(input).toHaveAttribute('placeholder', '郵便番号を入力してください。')
    expect(button).toBeInTheDocument()
  })

  it('最初は API を呼ばない', () => {
    const { search } = setup()
    expect(search).not.toHaveBeenCalled()
  })

  it('空欄のときはボタンを押せない', async () => {
    const { user, input, button } = setup()
    expect(button).toBeDisabled()
    await user.type(input, '1')
    expect(button).toBeEnabled()
    await user.clear(input)
    expect(button).toBeDisabled()
  })

  it('空欄で Enter を押しても送信しない', async () => {
    const { user, input, search } = setup()
    await user.click(input)
    await user.keyboard('{Enter}')
    expect(search).not.toHaveBeenCalled()
  })

  it('8 文字を超えて入力できない（入力・貼り付け）', async () => {
    const { user, input } = setup()
    expect(input).toHaveAttribute('maxLength', '8')
    await user.type(input, '123-45678')
    expect(input).toHaveValue('123-4567')
    await user.clear(input)
    await user.click(input)
    await user.paste('1234567890')
    expect(input).toHaveValue('12345678')
  })

  it('半角数字とハイフン以外 → API を呼ばずに入力欄の下にエラー', async () => {
    const { user, input, button, search } = setup()
    await user.type(input, 'aaaaaaaa')
    await user.click(button)
    expect(search).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.invalidCharacters)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(ERROR_MESSAGES.invalidCharacters)
  })

  it('形式が違う → API を呼ばずにエラー', async () => {
    const { user, input, button, search } = setup()
    await user.type(input, '123456')
    await user.click(button)
    expect(search).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.invalidFormat)
  })

  it('存在しない郵便番号 → 「郵便番号が存在しません。」', async () => {
    const { user, input, button } = setup()
    await user.type(input, '9999999')
    await user.click(button)
    expect(await screen.findByText(ERROR_MESSAGES.notFound)).toBeInTheDocument()
  })

  it('その他のエラー → 「エラーが発生しました。」', async () => {
    const { user, input, button } = setup()
    await user.type(input, '000-0500')
    await user.click(button)
    expect(await screen.findByText(ERROR_MESSAGES.unknown)).toBeInTheDocument()
  })

  it('入力し直すとエラーが消える', async () => {
    const { user, input, button } = setup()
    await user.type(input, 'abc')
    await user.click(button)
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.invalidCharacters)
    await user.type(input, '{Backspace}')
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    expect(input).not.toHaveAttribute('aria-invalid')
  })

  it('検索すると郵便番号・住所・カナを表示する（Enter でも送信できる）', async () => {
    const { user, input, search, resultSection } = setup()
    await user.type(input, '064-0941{Enter}')
    expect(search).toHaveBeenCalledWith('0640941', expect.anything())
    const card = await within(resultSection).findByRole('article')
    expect(within(card).getByRole('heading', { name: '郵便番号: 0640941' })).toBeInTheDocument()
    expect(within(card).getByText('住所: 北海道札幌市中央区旭ケ丘')).toBeInTheDocument()
    expect(within(card).getByText('カナ: ﾎｯｶｲﾄﾞｳｻｯﾎﾟﾛｼﾁｭｳｵｳｸｱｻﾋｶﾞｵｶ')).toBeInTheDocument()
  })

  it('結果が複数あるときは、すべて表示する（66 件）', async () => {
    const { user, input, button, resultSection } = setup()
    await user.type(input, '4520961')
    await user.click(button)
    const card = await within(resultSection).findByRole('article')
    expect(within(card).getAllByRole('listitem')).toHaveLength(66)
  })

  it('次の検索でエラーになったら、前の結果を消す', async () => {
    const { user, input, button, resultSection } = setup()
    await user.type(input, '0640941')
    await user.click(button)
    await within(resultSection).findByRole('article')
    await user.clear(input)
    await user.type(input, '9999999')
    await user.click(button)
    await screen.findByText(ERROR_MESSAGES.notFound)
    expect(within(resultSection).queryByRole('article')).not.toBeInTheDocument()
  })
})

describe('App（検索履歴）', () => {
  it('検索に成功するたびに履歴の先頭に追加し、localStorage に保存する', async () => {
    const { user, input, button } = setup()
    expect(screen.queryByRole('heading', { name: '検索履歴' })).not.toBeInTheDocument()

    await user.type(input, '0640941')
    await user.click(button)
    await screen.findByRole('heading', { name: '検索履歴' })

    await user.clear(input)
    await user.type(input, '0790177')
    await user.click(button)
    const history = screen.getByRole('region', { name: '検索履歴' })
    await within(history).findByText('郵便番号: 0790177')
    const headings = within(history).getAllByRole('heading', { level: 3 })
    expect(headings.map((h) => h.textContent)).toEqual(['郵便番号: 0790177', '郵便番号: 0640941'])

    const saved = JSON.parse(localStorage.getItem('zipcode-search:history:v1') ?? '[]')
    expect(saved.map((e: { zipcode: string }) => e.zipcode)).toEqual(['0790177', '0640941'])
  })

  it('エラーのときは履歴に追加しない', async () => {
    const { user, input, button } = setup()
    await user.type(input, '9999999')
    await user.click(button)
    await screen.findByText(ERROR_MESSAGES.notFound)
    expect(screen.queryByRole('heading', { name: '検索履歴' })).not.toBeInTheDocument()
  })

  it('リロードしても履歴が残る', async () => {
    const first = setup()
    await first.user.type(first.input, '0640941')
    await first.user.click(first.button)
    await screen.findByRole('heading', { name: '検索履歴' })
    cleanup()

    render(<App search={createFixtureSearch()} />)
    const history = await screen.findByRole('region', { name: '検索履歴' })
    expect(within(history).getByText('郵便番号: 0640941')).toBeInTheDocument()
  })
})
