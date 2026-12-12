import { get } from '@/lib/api'
import type { Capsule } from '@/lib/types'
import Letters from '@/components/Letters'
export const dynamic = 'force-dynamic'
const DEMO: Capsule[] = [{ demo: true, name: 'DEMO · An', text: 'Thư mẫu để bạn thấy phong bì mở ra thế nào. Thư thật gửi ở biểu mẫu bên dưới.', open_at: '2020-01-01' }, { demo: true, name: 'DEMO · Bình', open_at: '2999-01-01', locked: true }]
export default async function LettersPage() {
  const c = await get<Capsule[]>('/capsules', [])
  return <main><header className="phead"><p className="mono">07 / TIME CAPSULE</p><h1>Hộp thư cũ</h1></header><section className="wrap lt"><Letters items={c.length ? c : DEMO} /></section></main>
}
