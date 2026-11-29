'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
export default function Crumbs({ items, light = false }: { items: [string, string?][]; light?: boolean }) {
  const r = useRouter()
  return (
    <div className={'mono flex flex-wrap items-center gap-3 ' + (light ? 'text-cream' : 'text-soft')}>
      <button type="button" onClick={() => r.back()} className="underline">BACK</button><span aria-hidden="true">/</span>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2">
        {items.map(([t, h], i) => <span key={i}>{h ? <Link href={h} className="underline">{t}</Link> : <span aria-current="page">{t}</span>}{i < items.length - 1 && ' /'}</span>)}
      </nav>
    </div>
  )
}
