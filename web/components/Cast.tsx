'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { Member } from '@/lib/types'
import Pic from './Pic'
import { memberSlug } from '@/lib/format'
export default function Cast({ members, filters = false }: { members: Member[]; filters?: boolean }) {
  const [role, setRole] = useState('all'), [q, setQ] = useState('')
  const list = members.map((m, i) => ({ m, i })).filter(({ m }) => (role === 'all' || m.role === role || m.demo) && ((m.name || '') + ' ' + (m.nick || '')).toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      {filters && <>
        <div className="chips">{[['all', 'Our People'], ['student', 'Bạn học'], ['teacher', 'Our Teachers']].map(([r, t]) => <button key={r} className="chip" type="button" aria-pressed={r === role} onClick={() => setRole(r)}>{t}</button>)}</div>
        <input className="find" type="search" placeholder="Tìm tên bạn bè" aria-label="Tìm thành viên" value={q} onChange={e => setQ(e.target.value)} />
      </>}
      <div className="pols">
        {list.map(({ m, i }) => (
          <Link key={m.id ?? m.name} href={`/the-cast/${memberSlug(m, i)}`} className="pol">
            <Pic p={m} stamp={false} /><b>{m.name}</b><span className="hand">{m.nick}</span><p className="q">{m.quote}</p>
          </Link>))}
      </div>
    </>
  )
}
