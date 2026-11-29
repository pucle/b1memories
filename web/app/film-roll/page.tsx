import { get } from '@/lib/api'
import { demoPhotos } from '@/lib/demo'
import type { Photo } from '@/lib/types'
import Rolls from '@/components/Rolls'
export const dynamic = 'force-dynamic'
export default async function FilmRoll() {
  const mem = await get<Photo[]>('/memories', [])
  return (
    <main className="dk"><header className="phead"><p className="mono">02 / FILM ROLL · THE ARCHIVE</p><h1>Phòng lưu trữ phim</h1>
      </header>
      <div className="wrap"><Rolls photos={mem.length ? mem : demoPhotos()} /></div></main>
  )
}
