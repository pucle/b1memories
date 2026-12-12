import Link from 'next/link'
import { get } from '@/lib/api'
import { demoChapters } from '@/lib/demo'
import type { Chapter } from '@/lib/types'
import Pic from '@/components/Pic'
import Words from '@/components/Words'
import { pad } from '@/components/Cell'
export const dynamic = 'force-dynamic'
export default async function Chapters() {
  const real = await get<Chapter[]>('/chapters', []), list = real.length ? real : demoChapters()
  return (
    <main>
      <header className="phead"><p className="mono">03 / CHAPTERS · OUR STORY</p><Words as="h1" text="Những chương thanh xuân" /></header>
      <section className="wrap mt-10">
        {list.map(c => (
          <Link key={c.slug} href={`/chapters/${c.slug}`} className="chrow group grid grid-cols-12 items-center gap-4 border-t border-black/30 py-8 md:py-12">
            <span className="mono col-span-12 md:col-span-2">Chapter {pad(c.number)}</span>
            <span className="col-span-12 md:col-span-6"><span className="block font-serif text-4xl leading-[1.02] md:text-7xl">{c.title}</span>{c.subtitle && <span className="mt-2 block font-serif text-xl italic text-terra md:text-2xl">{c.subtitle}</span>}</span>
            <span className="mono col-span-8 text-soft md:col-span-2">{c.period}<br />{c.count ?? 0} frames</span>
            <span className="chcover col-span-4 md:col-span-2 [&_.pic]:aspect-[4/5]"><Pic p={c.cover ? { file: c.cover, title: c.title } : { demo: !!c.demo, title: c.title, tone: ['#78816C', '#E9DFC9'] }} stamp={false} /></span>
          </Link>))}
        <div className="border-t border-black/30" />
      </section>
    </main>
  )
}
