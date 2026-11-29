'use client'
import type { Photo } from '@/lib/types'
import { useLightbox } from './Lightbox'
export default function RandomMemory({ photos }: { photos: Photo[] }) {
  const { open } = useLightbox()
  return <button className="enter alt" type="button" onClick={() => open(photos, Math.floor(Math.random() * photos.length))}>RANDOM MEMORY</button>
}
