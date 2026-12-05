import {
  clampPostalCodeInput,
  ERROR_MESSAGES,
  POSTAL_CODE_MAX_LENGTH,
  validatePostalCode,
} from './postalCode'

describe('validatePostalCode', () => {
  it.each([
    ['123-4567', '1234567'],
    ['1234567', '1234567'],
    ['000-0000', '0000000'],
    ['0790177', '0790177'],
  ])('%s は正しい形式（API には %s を送る）', (input, zipcode) => {
    expect(validatePostalCode(input)).toEqual({ ok: true, zipcode })
  })

  it.each([
    'aaaaaaaa',
    '123-456a',
    '１２３４５６７', // 全角数字
    '123ー4567', // 全角の長音
    '123－4567', // 全角ハイフン
    '123 4567',
    ' 1234567',
    '',
  ])('%j は半角数字とハイフン以外を含むエラー（*1）', (input) => {
    expect(validatePostalCode(input)).toEqual({ ok: false, error: 'invalidCharacters' })
  })

  it.each([
    '123456', // 6桁
    '12345678', // 8桁（ハイフンなし）
    '12-34567', // ハイフンの位置違い
    '1234-567',
    '123-45678',
    '123--4567',
    '-1234567',
    '1234567-',
    '--------',
    '-',
  ])('%j は形式エラー', (input) => {
    expect(validatePostalCode(input)).toEqual({ ok: false, error: 'invalidFormat' })
  })

  it('*1 のチェックが形式のチェックより先に効く', () => {
    // 長さも形式も違うが、文字種のエラーを優先する
    expect(validatePostalCode('ab')).toEqual({ ok: false, error: 'invalidCharacters' })
  })
})

describe('clampPostalCodeInput', () => {
  it('8 文字までにする', () => {
    expect(POSTAL_CODE_MAX_LENGTH).toBe(8)
    expect(clampPostalCodeInput('123-45678')).toBe('123-4567')
    expect(clampPostalCodeInput('1234567')).toBe('1234567')
  })

  it('サロゲートペアの文字を途中で切らない', () => {
    expect(clampPostalCodeInput('𠮷𠮷𠮷𠮷𠮷𠮷𠮷𠮷𠮷')).toBe('𠮷𠮷𠮷𠮷𠮷𠮷𠮷𠮷')
  })
})

describe('ERROR_MESSAGES', () => {
  it('課題の原文どおりの文言', () => {
    expect(ERROR_MESSAGES).toEqual({
      invalidCharacters: '郵便番号は半角数字のみまたは半角数字とハイフンのみで入力してください。',
      invalidFormat:
        '郵便番号は半角数字でハイフンありの 8 桁かハイフンなしの 7 桁で入力してください。',
      notFound: '郵便番号が存在しません。',
      unknown: 'エラーが発生しました。',
    })
  })
})
