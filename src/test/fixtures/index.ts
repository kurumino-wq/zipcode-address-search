import type { Address } from '../../types'
import f0285102 from './zipcloud/0285102.json'
import f0640941 from './zipcloud/0640941.json'
import f0790177 from './zipcloud/0790177.json'
import f0995612 from './zipcloud/0995612.json'
import f0996131 from './zipcloud/0996131.json'
import f1006001 from './zipcloud/1006001.json'
import f4520961 from './zipcloud/4520961.json'
import f4520961Default from './zipcloud/4520961-default-limit.json'
import f6040941 from './zipcloud/6040941.json'
import badRequestLength from './zipcloud/bad-request-length.json'
import badRequestMissing from './zipcloud/bad-request-missing.json'
import notFound from './zipcloud/not-found.json'

export type ZipcloudBody = { status: number; message: string | null; results: Address[] | null }

/** 本物の zipcloud API から一度だけ取得した返事（scripts/fetch-fixtures.ts） */
export const zipcloudFixtures = {
  '0640941': f0640941,
  '0996131': f0996131,
  '0995612': f0995612,
  '0790177': f0790177,
  '4520961': f4520961,
  '4520961-default-limit': f4520961Default,
  '1006001': f1006001,
  '6040941': f6040941,
  '0285102': f0285102,
  notFound,
  badRequestMissing,
  badRequestLength,
} satisfies Record<string, ZipcloudBody>

/** 郵便番号 → 返事（存在するものだけ） */
export function fixtureFor(zipcode: string): ZipcloudBody {
  const body = (zipcloudFixtures as Record<string, ZipcloudBody>)[zipcode]
  return body ?? notFound
}
