import { get } from '@/lib/api'
import { demoCast } from '@/lib/demo'
import type { Member } from '@/lib/types'
import Cast from '@/components/Cast'
export const dynamic = 'force-dynamic'
export default async function CastPage() {
  const mb = await get<Member[]>('/members', [])
  return <main><header className="phead"><p className="mono">04 / OUR PEOPLE</p><h1>Những người trong khung hình</h1></header><section className="wrap"><Cast members={mb.length ? mb : demoCast()} filters /></section></main>
}
