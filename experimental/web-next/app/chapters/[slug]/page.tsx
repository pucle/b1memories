import { notFound } from 'next/navigation'
import { get } from '@/lib/api'
import { demoChapters, demoPhotos } from '@/lib/demo'
import type { Chapter, Photo } from '@/lib/types'
import ChapterView from '@/components/ChapterView'
export const dynamic = 'force-dynamic'
export default async function ChapterPage({ params }: { params: { slug: string } }) {
  const real = await get<Chapter[]>('/chapters', []), list = real.length ? real : demoChapters(), i = list.findIndex(c => c.slug === params.slug)
  if (i < 0) notFound()
  const c = list[i]
  const photos = c.demo ? demoPhotos(9) : (await get<Chapter & { photos: Photo[] }>('/chapters/' + c.slug, { ...c, photos: [] })).photos
  return <main><ChapterView c={c} photos={photos} prev={list[i - 1]} next={list[i + 1]} /></main>
}
