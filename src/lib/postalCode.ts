/** 入力欄に入力できる最大文字数（課題の指定：8桁を超えて入力できない） */
export const POSTAL_CODE_MAX_LENGTH = 8

/** 画面に出すエラー文（課題の原文どおり） */
export const ERROR_MESSAGES = {
  invalidCharacters: '郵便番号は半角数字のみまたは半角数字とハイフンのみで入力してください。',
  invalidFormat: '郵便番号は半角数字でハイフンありの 8 桁かハイフンなしの 7 桁で入力してください。',
  notFound: '郵便番号が存在しません。',
  unknown: 'エラーが発生しました。',
} as const

export type ErrorKind = keyof typeof ERROR_MESSAGES

export type ValidationResult =
  | { ok: true; zipcode: string }
  | { ok: false; error: Extract<ErrorKind, 'invalidCharacters' | 'invalidFormat'> }

const ALLOWED_CHARACTERS = /^[0-9-]+$/
const WITH_HYPHEN = /^\d{3}-\d{4}$/
const WITHOUT_HYPHEN = /^\d{7}$/

/**
 * 郵便番号の入力をチェックする。
 *
 * 1. 半角数字と「-」以外を含む → invalidCharacters（*1）
 * 2. *1 を通過し、`000-0000` / `0000000` のどちらでもない → invalidFormat
 * 3. どちらも通過 → ハイフンを除いた 7 桁を返す（API にはこれを送る）
 *
 * 全角数字・空白は自動で変換せず、仕様どおり 1 のエラーにする。
 * 空文字はボタンが押せないので通常は来ないが、来た場合は 1 のエラーとして扱う。
 */
export function validatePostalCode(input: string): ValidationResult {
  if (!ALLOWED_CHARACTERS.test(input)) {
    return { ok: false, error: 'invalidCharacters' }
  }
  if (!WITH_HYPHEN.test(input) && !WITHOUT_HYPHEN.test(input)) {
    return { ok: false, error: 'invalidFormat' }
  }
  return { ok: true, zipcode: input.replace('-', '') }
}

/** 入力値を最大文字数に切り詰める（maxLength 属性の保険。プログラムからの値の設定にも効かせる） */
export function clampPostalCodeInput(value: string): string {
  return [...value].slice(0, POSTAL_CODE_MAX_LENGTH).join('')
}
