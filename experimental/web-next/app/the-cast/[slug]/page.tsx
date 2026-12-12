import Link from 'next/link'
import { notFound } from 'next/navigation'
import { get } from '@/lib/api'
import { demoCast } from '@/lib/demo'
import { memberSlug } from '@/lib/format'
import type { Member } from '@/lib/types'
import Pic from '@/components/Pic'
import Words from '@/components/Words'
import Crumbs from '@/components/Crumbs'
import Reveal from '@/components/Reveal'
import { pad } from '@/components/Cell'
export const dynamic = 'force-dynamic'
export default async function Profile({ params }: { params: { slug: string } }) {
  const real = await get<Member[]>('/members', []), list = real.length ? real : demoCast()
  const i = list.findIndex((m, k) => memberSlug(m, k) === params.slug || (m.id != null && params.slug.split('-')[0] === String(m.id)))
  if (i < 0) notFound()
  const m = list[i], prev = list[i - 1], next = list[i + 1]
  return (
    <main className="px-[clamp(20px,6vw,88px)] pb-10 pt-36">
      <Crumbs items={[['The Cast', '/the-cast'], [m.name]]} />
      <div className="mt-12 grid grid-cols-12 gap-x-10 gap-y-14">
        <Reveal className="col-span-12 md:col-span-5">
          <div className="snapc relative -rotate-2 [&_.pic]:aspect-[4/5]"><i className="ptape -top-4 left-[38%]" /><Pic p={m} stamp={false} /><p className="hand pt-2">{m.nick}</p></div>
        </Reveal>
        <div className="col-span-12 md:col-span-7 md:pt-10">
          <p className="mono text-soft">{m.demo ? 'DEMO · ' : ''}{m.role === 'teacher' ? 'THẦY CÔ' : 'THE CAST'} · {pad(i + 1)} / {pad(list.length)}</p>
          <Words as="h1" text={m.name} className="my-4 font-serif text-5xl font-bold leading-[1.02] md:text-8xl" />
          {m.intro && <p className="dropcap max-w-xl text-lg leading-8">{m.intro}</p>}
          {m.fun && <div className="mt-10 max-w-md -rotate-1 bg-yellow/70 p-5 shadow-lg"><p className="mono">FUN FACT</p><p className="font-hand text-xl leading-8 text-black">{m.fun}</p></div>}
          {m.quote && <p className="pull mt-14 text-terra">“{m.quote}”</p>}
          {!m.intro && !m.fun && !m.quote && <p className="text-soft">Hồ sơ này chưa có nội dung.</p>}
        </div>
      </div>
      <nav className="mx-auto mt-32 grid max-w-5xl grid-cols-2 gap-6 border-t border-black/30 pt-10" aria-label="Chuyển thành viên">
        <div>{prev && <Link href={`/the-cast/${memberSlug(prev, i - 1)}`}><span className="mono block text-soft">PREV</span><span className="font-serif text-2xl md:text-4xl">{prev.name}</span></Link>}</div>
        <div className="text-right">{next && <Link href={`/the-cast/${memberSlug(next, i + 1)}`}><span className="mono block text-soft">NEXT</span><span className="font-serif text-2xl md:text-4xl">{next.name}</span></Link>}</div>
      </nav>
    </main>
  )
}
