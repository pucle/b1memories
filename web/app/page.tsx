import Link from 'next/link'
import { FALLBACK, get } from '@/lib/api'
import { demoCast, demoChapters, demoPhotos } from '@/lib/demo'
import type { Chapter, Member, Photo, Settings } from '@/lib/types'
import Pic from '@/components/Pic'
import Preloader from '@/components/Preloader'
import FilmRows from '@/components/FilmRows'
import Reveal from '@/components/Reveal'
import Words from '@/components/Words'
import Cast from '@/components/Cast'
import RandomMemory from '@/components/RandomMemory'
import { pad } from '@/components/Cell'
export const dynamic = 'force-dynamic'
export default async function Home() {
  const [mem, s, mb, chs] = await Promise.all([get<Photo[]>('/memories', []), get<Settings>('/settings', FALLBACK), get<Member[]>('/members', []), get<Chapter[]>('/chapters', [])])
  const ph = mem.length ? mem : demoPhotos(), g = s.grad_date ? new Date(s.grad_date) : null, ch = (chs.length ? chs : demoChapters()).slice(0, 5), feat = ph.filter(p => p.featured), gl = feat.length ? feat : ph
  return (
    <>
      <Preloader name={s.class_name} />
      <main>
        <section className="cover" id="cover"><div className="spine" />
          <div className="ci">
            <p className="mono">Summer {g ? '’' + String(g.getFullYear()).slice(-2) : '’XX'}</p>
            <h1 className="cls">{s.class_name}</h1>
            <p className="sub">A film diary of our youth</p>
            <p className="hl">We were here. We were young.</p>
            <p className="tagline">{s.tagline || 'Some moments deserve to be developed, not forgotten.'}</p>
            <p className="mono">{g ? g.toLocaleDateString('vi-VN') : '— / — / ——'}</p>
            <div className="acts"><a className="enter" href="#reel">ENTER OUR MEMORIES</a><RandomMemory photos={ph} /></div>
          </div>
          <div className="bookwrap">
            <figure className="dev t1"><Pic p={ph[0]} /></figure><figure className="dev t2"><Pic p={ph[1 % ph.length]} /></figure>
            <div className="hbook" aria-label="Bìa kỷ yếu"><div className="in"><span className="foil kk">KỶ YẾU</span><div><p className="foil ttl">Analog<br />Summer</p><span className="foil sb">A film diary of our youth</span></div><span className="foil yr">{g ? '’' + String(g.getFullYear()).slice(-2) : '’XX'}</span></div></div>
          </div>
        </section>
        <div className="seam" aria-hidden="true" />
        <section className="room" id="reel">
          <div className="wrap"><p className="mono">THE ARCHIVE</p><h2>Cuộn phim của lớp</h2><Link className="go-l" href="/film-roll">VÀO PHÒNG LƯU TRỮ</Link></div>
          <FilmRows photos={ph} />
        </section>
        <div className="seam r" aria-hidden="true" />
        <section className="blk wrap">
          <p className="mono">A GLIMPSE OF OUR YOUTH</p><Words text="Những khoảnh khắc nổi bật" className="sec" />
          <div className="glim">{[0, 1, 2].map(i => { const p = gl[i % gl.length]; return <figure key={i} className={'g' + (i + 1)}><Reveal><Pic p={p} /></Reveal><figcaption><span className="hand">{p.caption || p.title}</span></figcaption></figure> })}</div>
        </section>
        <section className="blk wrap">
          <p className="mono">CHAPTERS OF OUR STORY</p><Words text="Những chương thanh xuân" className="sec" />
          <div className="mt-12">{ch.map(c => (
            <Link key={c.slug} href={`/chapters/${c.slug}`} className="chrow flex items-baseline gap-6 border-t border-black/30 py-5">
              <span className="mono w-28 shrink-0">CH. {pad(c.number)}</span><span className="font-serif text-3xl md:text-5xl">{c.title}</span>
            </Link>))}<p className="mt-10"><Link className="enter" href="/chapters">ĐỌC TỪNG CHƯƠNG</Link></p></div>
        </section>
        <section className="blk wrap"><p className="mono">MEET THE CAST</p><Words text="Những người làm nên mùa hè" className="sec" /><Cast members={(mb.length ? mb : demoCast()).slice(0, 4)} /><p><Link className="enter" href="/the-cast">XEM CẢ LỚP</Link></p></section>
        <section className="blk wrap"><p className="mono">A LETTER TO THE FUTURE</p><Words text="Viết cho người đọc ở ngày tốt nghiệp" className="sec" /><p><Link className="enter" href="/letters">MỞ HỘP THƯ</Link></p></section>
      </main>
    </>
  )
}
