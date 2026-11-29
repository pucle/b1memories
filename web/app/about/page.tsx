import { FALLBACK, get } from '@/lib/api'
import type { Capsule, Chapter, Member, Photo, Settings } from '@/lib/types'
import Words from '@/components/Words'
import Reveal from '@/components/Reveal'
export const dynamic = 'force-dynamic'
export default async function About() {
  const [s, mem, mb, ch, cap] = await Promise.all([get<Settings>('/settings', FALLBACK), get<Photo[]>('/memories', []), get<Member[]>('/members', []), get<Chapter[]>('/chapters', []), get<Capsule[]>('/capsules', [])])
  const stats: [string, number][] = [['FRAMES', mem.length], ['CAST', mb.length], ['CHAPTERS', ch.length], ['LETTERS', cap.length]]
  return (
    <main>
      <header className="phead"><p className="mono">10 / ABOUT · CREDITS &amp; BEHIND THE SCENES</p><h1>{s.class_name}</h1><p>{s.tagline || 'Some moments deserve to be developed, not forgotten.'}</p></header>
      <section className="wrap grid grid-cols-12 gap-x-10 gap-y-16">
        <div className="col-span-12 md:col-span-7">
          <Words text="Về cuốn nhật ký này" className="sec" />
          <p className="dropcap mt-8 max-w-xl whitespace-pre-line text-lg leading-8">{s.about || 'DEMO · Đoạn giới thiệu mẫu. Hãy viết vài dòng về lớp, về mùa hè ấy, trong mục Thông tin lớp ở trang quản trị.'}</p>
        </div>
        <Reveal className="col-span-12 md:col-span-5">
          <div className="bg-black p-8 text-cream"><p className="mono text-yellow">ISO 400 · 36 EXP</p>
            <dl className="mt-6 grid grid-cols-2 gap-6">{stats.map(([k, v]) => <div key={k}><dt className="mono text-yellow">{k}</dt><dd className="font-serif text-6xl">{String(v).padStart(2, '0')}</dd></div>)}</dl></div>
        </Reveal>
        <div className="col-span-12 grid gap-10 border-t border-black/30 pt-10 md:grid-cols-3">
          <div><p className="mono text-soft">GRADUATION</p><p className="font-serif text-3xl">{s.grad_date ? new Date(s.grad_date).toLocaleDateString('vi-VN') : '— / — / ——'}</p></div>
          <div><p className="mono text-soft">TYPEFACES</p><p className="leading-7">Playfair Display, DM Sans, Space Mono, Playwrite VN (Google Fonts, giấy phép OFL).</p></div>
          <div><p className="mono text-soft">MADE WITH</p><p className="leading-7">Next.js, Tailwind CSS, GSAP, FastAPI, Neon Postgres. Ảnh và nhạc do chính lớp cung cấp.</p></div>
        </div>
      </section>
    </main>
  )
}
