import { get } from '@/lib/api'
import { demoNotes, demoPhotos } from '@/lib/demo'
import type { Member, Photo } from '@/lib/types'
import Yearbook from '@/components/Yearbook'
export const dynamic = 'force-dynamic'
type Story = { text: string }
export default async function YearbookPage() {
  const [mem, st, mb] = await Promise.all([get<Photo[]>('/memories', []), get<Story[]>('/stories', []), get<Member[]>('/members', [])])
  const photos = (mem.length ? [...mem].sort((a, b) => Number(b.category === 'Behind the Scenes') - Number(a.category === 'Behind the Scenes')) : demoPhotos())
  const notes = [...st.map(s => s.text), ...mb.map(m => m.quote || '').filter(Boolean)]
  return (
    <main><header className="phead"><p className="mono">06 / YEARBOOK</p><h1>Kỷ yếu của lớp</h1></header>
      <section className="wrap"><Yearbook photos={photos} notes={notes.length ? notes : demoNotes} /></section></main>
  )
}
