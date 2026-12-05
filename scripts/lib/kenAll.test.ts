import {
  convertKenAll,
  expandTown,
  mergeContinuedRows,
  parseCsvLine,
  toKenAllRow,
} from './kenAll.ts'

const row = (zipcode: string, town: string, townKana: string, city = '美唄市') =>
  toKenAllRow(['01215', '07901', zipcode, 'ﾎｯｶｲﾄﾞｳ', 'ﾋﾞﾊﾞｲｼ', townKana, '北海道', city, town, '0'])

describe('parseCsvLine', () => {
  it('引用符つきの列を分ける', () => {
    expect(parseCsvLine('01101,"060  ","0600000","a,b"')).toEqual([
      '01101',
      '060  ',
      '0600000',
      'a,b',
    ])
  })
})

describe('mergeContinuedRows', () => {
  it('括弧が閉じるまで次の行をつなぐ', () => {
    const merged = mergeContinuedRows([
      row('0660005', '協和（８８－２、', 'ｷｮｳﾜ(88-2､'),
      row('0660005', '１７５２番地）', '1752ﾊﾞﾝﾁ)'),
      row('0660006', '南', 'ﾐﾅﾐ'),
    ])
    expect(merged.map((r) => [r.town, r.townKana])).toEqual([
      ['協和（８８－２、１７５２番地）', 'ｷｮｳﾜ(88-2､1752ﾊﾞﾝﾁ)'],
      ['南', 'ﾐﾅﾐ'],
    ])
  })

  it('カナの括弧が閉じているときはカナをつながない（京都のように同じカナが繰り返される行）', () => {
    const merged = mergeContinuedRows([
      row('6040941', '亀屋町（御幸町通御池上る、', 'ｶﾒﾔﾁｮｳ'),
      row('6040941', '御池通御幸町東入）', 'ｶﾒﾔﾁｮｳ'),
    ])
    expect(merged).toHaveLength(1)
    expect(merged[0]?.townKana).toBe('ｶﾒﾔﾁｮｳ')
  })
})

describe('expandTown', () => {
  it.each([
    ['以下に掲載がない場合', 'ｲｶﾆｹｲｻｲｶﾞﾅｲﾊﾞｱｲ'],
    ['境町の次に番地がくる場合', 'ｻｶｲﾏﾁﾉﾂｷﾞﾆﾊﾞﾝﾁｶﾞｸﾙﾊﾞｱｲ'],
    ['琴平町の次に１～４２６番地がくる場合（川東）', 'ｺﾄﾋﾗﾁｮｳﾉﾂｷﾞﾆ1-426ﾊﾞﾝﾁｶﾞｸﾙﾊﾞｱｲ(ｶﾜﾋｶﾞｼ)'],
    ['利島村一円', 'ﾄｼﾏﾑﾗｲﾁｴﾝ'],
  ])('%s → 町域を空にする', (town, kana) => {
    expect(expandTown(town, kana)).toEqual([{ town: '', kana: '' }])
  })

  it('町域が「一円」だけのときは地名なので残す', () => {
    expect(expandTown('一円', 'ｲﾁｴﾝ')).toEqual([{ town: '一円', kana: 'ｲﾁｴﾝ' }])
  })

  it('括弧がなければそのまま', () => {
    expect(expandTown('旭ケ丘', 'ｱｻﾋｶﾞｵｶ')).toEqual([{ town: '旭ケ丘', kana: 'ｱｻﾋｶﾞｵｶ' }])
  })

  it('括弧の中の地名を行に分け、括弧の前の町域を最後に置く', () => {
    expect(expandTown('上美唄町（協和、南）', 'ｶﾐﾋﾞﾊﾞｲﾁｮｳ(ｷｮｳﾜ､ﾐﾅﾐ)')).toEqual([
      { town: '上美唄町協和', kana: 'ｶﾐﾋﾞﾊﾞｲﾁｮｳｷｮｳﾜ' },
      { town: '上美唄町南', kana: 'ｶﾐﾋﾞﾊﾞｲﾁｮｳﾐﾅﾐ' },
      { town: '上美唄町', kana: 'ｶﾐﾋﾞﾊﾞｲﾁｮｳ' },
    ])
  })

  it('番地・丁目・その他などは取る', () => {
    expect(
      expandTown('大江（１丁目、２丁目「６５１番地」以外）', 'ｵｵｴ(1ﾁｮｳﾒ､2ﾁｮｳﾒ<651ﾊﾞﾝﾁ>ｲｶﾞｲ)'),
    ).toEqual([{ town: '大江', kana: 'ｵｵｴ' }])
    expect(expandTown('内田町（その他）', 'ｳﾁﾀﾞﾁｮｳ(ｿﾉﾀ)')).toEqual([
      { town: '内田町', kana: 'ｳﾁﾀﾞﾁｮｳ' },
    ])
  })

  it('「１区」のような地区は行にする', () => {
    expect(expandTown('平和（１区）', 'ﾍｲﾜ(1ｸ)')).toEqual([
      { town: '平和１区', kana: 'ﾍｲﾜ1ｸ' },
      { town: '平和', kana: 'ﾍｲﾜ' },
    ])
  })

  it('括弧の中の地名が町域と同じ名前で始まるときは取る', () => {
    expect(expandTown('大沢（大沢、笠松）', 'ｵｵｻﾜ(ｵｵｻﾜ､ｶｻﾏﾂ)')).toEqual([
      { town: '大沢笠松', kana: 'ｵｵｻﾜｶｻﾏﾂ' },
      { town: '大沢', kana: 'ｵｵｻﾜ' },
    ])
  })

  it('カナの項目数が合わないときは、地名の行のカナは町域のカナだけにする', () => {
    expect(expandTown('亀屋町（御幸町通御池上る）', 'ｶﾒﾔﾁｮｳ')).toEqual([
      { town: '亀屋町御幸町通御池上る', kana: 'ｶﾒﾔﾁｮｳ' },
      { town: '亀屋町', kana: 'ｶﾒﾔﾁｮｳ' },
    ])
  })

  it('ビルの階', () => {
    expect(expandTown('霞が関霞が関ビル（１階）', 'ｶｽﾐｶﾞｾｷｶｽﾐｶﾞｾｷﾋﾞﾙ(1ｶｲ)')).toEqual([
      { town: '霞が関霞が関ビル　１階', kana: 'ｶｽﾐｶﾞｾｷｶｽﾐｶﾞｾｷﾋﾞﾙ1ｶｲ' },
    ])
    expect(
      expandTown('名駅ミッドランドスクエア（高層棟）（１階）', 'ﾒｲｴｷﾐｯﾄﾞﾗﾝﾄﾞｽｸｴｱ(ｺｳｿｳﾄｳ)(1ｶｲ)'),
    ).toEqual([{ town: '名駅ミッドランドスクエア高層棟　１階', kana: 'ﾒｲｴｷﾐｯﾄﾞﾗﾝﾄﾞｽｸｴｱｺｳｿｳﾄｳ1ｶｲ' }])
    expect(
      expandTown('霞が関霞が関ビル（地階・階層不明）', 'ｶｽﾐｶﾞｾｷｶｽﾐｶﾞｾｷﾋﾞﾙ(ﾁｶｲ･ｶｲｿｳﾌﾒｲ)'),
    ).toEqual([{ town: '霞が関霞が関ビル', kana: 'ｶｽﾐｶﾞｾｷｶｽﾐｶﾞｾｷﾋﾞﾙ' }])
  })

  it('地割の範囲は地名だけにする', () => {
    expect(
      expandTown(
        '種市第１５地割～第２１地割（鹿糠、小路合）',
        'ﾀﾈｲﾁﾀﾞｲ15ﾁﾜﾘ-ﾀﾞｲ21ﾁﾜﾘ(ｶﾇｶ､ｼｮｳｼﾞｱｲ)',
      ),
    ).toEqual([{ town: '種市', kana: 'ﾀﾈｲﾁ' }])
    expect(expandTown('穴明２２地割、穴明２３地割', 'ｱﾅｱｹ22ﾁﾜﾘ､ｱﾅｱｹ23ﾁﾜﾘ')).toEqual([
      { town: '穴明', kana: 'ｱﾅｱｹ' },
    ])
    expect(expandTown('清水ケ野１８地割', 'ｼﾐｽﾞｶﾞﾉ18ﾁﾜﾘ')).toEqual([
      { town: '清水ケ野１８地割', kana: 'ｼﾐｽﾞｶﾞﾉ18ﾁﾜﾘ' },
    ])
  })

  it('閉じ括弧がない（壊れた）行でも落ちない', () => {
    expect(expandTown('協和（南', 'ｷｮｳﾜ(ﾐﾅﾐ')).toEqual([
      { town: '協和南', kana: 'ｷｮｳﾜﾐﾅﾐ' },
      { town: '協和', kana: 'ｷｮｳﾜ' },
    ])
  })
})

describe('convertKenAll', () => {
  it('API と同じ形・同じキーの順番で返し、同じ郵便番号の同じ町域は 1 つにまとめる', () => {
    const out = convertKenAll([
      row('0790177', '上美唄町（協和、南）', 'ｶﾐﾋﾞﾊﾞｲﾁｮｳ(ｷｮｳﾜ､ﾐﾅﾐ)'),
      row('0790177', '上美唄町（その他）', 'ｶﾐﾋﾞﾊﾞｲﾁｮｳ(ｿﾉﾀ)'),
    ])
    expect(out).toHaveLength(3)
    expect(Object.keys(out[0] ?? {})).toEqual([
      'address1',
      'address2',
      'address3',
      'kana1',
      'kana2',
      'kana3',
      'prefcode',
      'zipcode',
    ])
    expect(out[2]).toEqual({
      address1: '北海道',
      address2: '美唄市',
      address3: '上美唄町',
      kana1: 'ﾎｯｶｲﾄﾞｳ',
      kana2: 'ﾋﾞﾊﾞｲｼ',
      kana3: 'ｶﾐﾋﾞﾊﾞｲﾁｮｳ',
      prefcode: '1',
      zipcode: '0790177',
    })
  })
})
