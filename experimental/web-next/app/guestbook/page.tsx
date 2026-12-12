import { get } from '@/lib/api'
import GuestForm from '@/components/GuestForm'
export const dynamic = 'force-dynamic'
type Note = { id?: number; name: string; text: string }
export default async function Guestbook() {
  const g = await get<Note[]>('/guestbook', []), L = g.length ? g : [{ name: 'DEMO', text: 'Lời nhắn mẫu trên bảng lưu bút.' }]
  return (
    <main>
      <header className="phead"><p className="mono">09 / GUESTBOOK</p><h1>Lưu bút</h1></header>
      <section className="wrap lt"><div className="gnotes">{L.map((x, i) => <article key={x.id ?? i} className="gnote"><p>{x.text}</p><b>{x.name}</b></article>)}</div><GuestForm /></section>
    </main>
  )
}
