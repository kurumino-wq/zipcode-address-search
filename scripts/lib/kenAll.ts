/**
 * 日本郵便の KEN_ALL.CSV（加工前）を、zipcloud が使っている「加工済み版」（x-ken-all）に近い形へ変換する。
 *
 * zipcloud が公開している加工済み版と行ごとに突き合わせて決めたルール（詳しくは docs/strategy/local-data.md）：
 * 1. 町域名が長くて複数行に分かれている行を 1 行にまとめる
 * 2. 「以下に掲載がない場合」「○○の次に番地がくる場合」「○○一円」は町域を空にする
 * 3. ビルの階「（３６階）」「（高層棟１階）」は「　３６階」「高層棟　１階」にする。「（地階・階層不明）」は取る
 * 4. それ以外の括弧は取り、括弧の中を「、」で分けて、番地・丁目などの数字を含まない地名（例：協和、南）は
 *    「町域＋地名」の行にする。最後に括弧の前の町域だけの行を置く（API の返事の順番）
 * 5. 「○○第１地割～第３地割」のような地割の範囲は、地名（○○）だけにする
 * 6. 同じ郵便番号・同じ町域の行は 1 つにまとめる
 */

/** KEN_ALL の 1 行（使う列だけ） */
export type KenAllRow = {
  jisCode: string
  zipcode: string
  prefKana: string
  cityKana: string
  townKana: string
  pref: string
  city: string
  town: string
}

/** 変換後の 1 行（zipcloud の API の results の 1 件と同じ形） */
export type ZipAddress = {
  zipcode: string
  prefcode: string
  address1: string
  address2: string
  address3: string
  kana1: string
  kana2: string
  kana3: string
}

/** CSV の 1 行を列に分ける（KEN_ALL は値に「,」「"」を含まないが、念のため引用符を考慮する） */
export function parseCsvLine(line: string): string[] {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (const ch of line) {
    if (ch === '"') {
      quoted = !quoted
    } else if (ch === ',' && !quoted) {
      cells.push(cell)
      cell = ''
    } else {
      cell += ch
    }
  }
  cells.push(cell)
  return cells
}

export function toKenAllRow(cells: string[]): KenAllRow {
  const [
    jisCode = '',
    ,
    zipcode = '',
    prefKana = '',
    cityKana = '',
    townKana = '',
    pref = '',
    city = '',
    town = '',
  ] = cells
  return { jisCode, zipcode, prefKana, cityKana, townKana, pref, city, town }
}

const count = (s: string, ch: string) => s.split(ch).length - 1
const isOpen = (s: string, open: string, close: string) => count(s, open) > count(s, close)

/** ルール1：複数行に分かれた町域をまとめる */
export function mergeContinuedRows(rows: KenAllRow[]): KenAllRow[] {
  const merged: KenAllRow[] = []
  let current: KenAllRow | null = null
  for (const row of rows) {
    if (current && current.zipcode === row.zipcode && isOpen(current.town, '（', '）')) {
      current.town += row.town
      // カナは、括弧が閉じていないときだけ続きとしてつなぐ（同じカナが繰り返されている行がある）
      if (isOpen(current.townKana, '(', ')')) current.townKana += row.townKana
      continue
    }
    current = { ...row }
    merged.push(current)
  }
  return merged
}

const EMPTY_TOWN_PATTERNS = [/^以下に掲載がない場合$/, /の次に.*がくる場合$/, /^.+一円$/]

/** 括弧の中の 1 項目が「地名」として独立した行になるか（番地・丁目などは除く） */
const NOT_A_PLACE =
  /[0-9０-９]|丁目|番地|地割|地区$|住宅$|・|その他|以外|除く|～|以上|以下|全域|含む|次のビル|地階|階層不明|空港内|\//

/** 「１区」「北１区」のような地区名は数字を含んでも行にする */
const NUMBERED_DISTRICT = /^[^０-９0-9]*[０-９]+区$/

function splitTopLevel(text: string, sep: string): string[] {
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of text) {
    if (ch === '「' || ch === '<') depth++
    if (ch === '」' || ch === '>') depth--
    if (ch === sep && depth === 0) {
      parts.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  parts.push(cur)
  return parts
}

/** ルール2〜4：町域名（とカナ）を 1 つ以上の行に展開する */
export function expandTown(rawTown: string, rawKana: string): { town: string; kana: string }[] {
  // 「（高層棟）（１階）」のように括弧が続くものは 1 つの括弧にまとめる
  const town = rawTown.replaceAll('）（', '')
  const townKana = rawKana.replaceAll(')(', '')
  const head = town.split('（')[0] ?? town
  if (EMPTY_TOWN_PATTERNS.some((re) => re.test(head))) return [{ town: '', kana: '' }]

  // ルール5：岩手県などの「○○第１地割～第３地割」「○○２２地割、○○２３地割」は地名だけにする（括弧の中も使わない）
  if (/[０-９]+地割/.test(head) && /[、～]/.test(head)) {
    return [
      {
        town: head.replace(/第?[０-９]+地割.*$/, ''),
        kana: (townKana.split('(')[0] ?? townKana).replace(/(ﾀﾞｲ)?[0-9]+ﾁﾜﾘ.*$/, ''),
      },
    ]
  }

  const open = town.indexOf('（')
  if (open < 0) return [{ town, kana: townKana }]

  const base = town.slice(0, open)
  const inner = town.slice(
    open + 1,
    town.lastIndexOf('）') > open ? town.lastIndexOf('）') : undefined,
  )
  const kOpen = townKana.indexOf('(')
  const baseKana = kOpen < 0 ? townKana : townKana.slice(0, kOpen)
  const kClose = townKana.lastIndexOf(')')
  const innerKana = kOpen < 0 ? '' : townKana.slice(kOpen + 1, kClose > kOpen ? kClose : undefined)

  // ルール3：ビルの階
  const floor = /^(.*?)([０-９]+階)$/.exec(inner)
  if (floor) {
    return [{ town: `${base}${floor[1]}　${floor[2]}`, kana: `${baseKana}${innerKana}` }]
  }

  // ルール4（API の返事に合わせて、括弧の前の町域の行は最後に置く）
  const result: { town: string; kana: string }[] = []
  const items = splitTopLevel(inner, '、')
  const kanaItems = splitTopLevel(innerKana, '､')
  const kanaAligned = kanaItems.length === items.length
  items.forEach((item, i) => {
    if (item === '' || item.startsWith(base)) return
    if (NOT_A_PLACE.test(item) && !NUMBERED_DISTRICT.test(item)) return
    const itemKana = kanaAligned ? (kanaItems[i] ?? '') : ''
    result.push({ town: `${base}${item}`, kana: `${baseKana}${itemKana}` })
  })
  result.push({ town: base, kana: baseKana })
  return result
}

/** KEN_ALL の全行を、郵便番号ごとの住所の一覧に変換する（行の順番は元のまま） */
export function convertKenAll(rows: KenAllRow[]): ZipAddress[] {
  const out: ZipAddress[] = []
  const seen = new Set<string>()
  for (const row of mergeContinuedRows(rows)) {
    for (const { town, kana } of expandTown(row.town, row.townKana)) {
      // 同じ郵便番号で同じ町域の行は 1 つにまとめる
      const key = `${row.zipcode}|${row.city}|${town}`
      if (seen.has(key)) continue
      seen.add(key)
      // キーの順番も API の返事（アルファベット順）に合わせる
      out.push({
        address1: row.pref,
        address2: row.city,
        address3: town,
        kana1: row.prefKana,
        kana2: row.cityKana,
        kana3: kana,
        prefcode: String(Number(row.jisCode.slice(0, 2))),
        zipcode: row.zipcode,
      })
    }
  }
  return out
}
