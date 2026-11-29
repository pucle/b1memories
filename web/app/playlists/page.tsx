import { get } from '@/lib/api'
import { demoTracks } from '@/lib/demo'
import type { Chapter, Track } from '@/lib/types'
import Cassette from '@/components/Cassette'
export const dynamic = 'force-dynamic'
export default async function Playlists() {
  const [tr, ch] = await Promise.all([get<Track[]>('/tracks', []), get<Chapter[]>('/chapters', [])])
  return (
    <main><header className="phead"><p className="mono">08 / SOUNDTRACK OF OUR YOUTH</p><h1>Băng cassette của lớp</h1></header>
      <section className="wrap"><Cassette tracks={tr.length ? tr : demoTracks()} chapters={ch} /></section></main>
  )
}
