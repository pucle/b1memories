import { get } from '@/lib/api'
import Words from '@/components/Words'
export const dynamic = 'force-dynamic'
type Story = { id?: number; text: string; author?: string; kind: string }
const DEMO: Story[] = [{ kind: 'quote', text: 'DEMO · Câu quote kinh điển của lớp sẽ nằm ở đây.', author: 'DEMO' }, { kind: 'story', text: 'DEMO · Một câu chuyện hài hước, khó quên của lớp, kể bằng vài dòng như được đánh máy trên trang giấy cũ.', author: 'DEMO' }, { kind: 'quote', text: 'DEMO · Một câu nói nữa.', author: 'DEMO' }]
export default async function Stories() {
  const st = await get<Story[]>('/stories', []), L = st.length ? st : DEMO
  return (
    <main>
      <header className="phead"><p className="mono">05 / CLASS STORIES</p><Words as="h1" text="Chuyện của lớp mình" /></header>
      <section className="wrap"><div className="clips">{L.map((x, i) => <figure key={x.id ?? i} className={'clip ' + x.kind}><blockquote>{x.text}</blockquote>{x.author && <figcaption>— {x.author}</figcaption>}</figure>)}</div></section>
    </main>
  )
}
