const mk = (n: number, f: (x: CanvasRenderingContext2D, n: number) => void) => {
  const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d')!, n); return 'url(' + c.toDataURL('image/png') + ')'
}
// Giấy và hạt phim sinh ngay trên trình duyệt, độ phân giải 1:1 nên không bị vỡ hạt
export function applyTextures() {
  const r = document.documentElement.style
  r.setProperty('--paper-tex', mk(512, (x, n) => {
    const im = x.createImageData(n, n), d = im.data
    for (let i = 0; i < d.length; i += 4) { const v = Math.random(); d[i] = 70; d[i + 1] = 52; d[i + 2] = 34; d[i + 3] = v * v * 24 }
    x.putImageData(im, 0, 0); x.lineCap = 'round'
    for (let i = 0; i < 1100; i++) {
      const px = Math.random() * n, py = Math.random() * n, a = Math.random() * 6.28, l = 6 + Math.random() * 26
      x.strokeStyle = Math.random() < .6 ? `rgba(96,72,46,${.04 + Math.random() * .07})` : `rgba(255,250,238,${.1 + Math.random() * .12})`
      x.lineWidth = .5 + Math.random() * .7; x.beginPath(); x.moveTo(px, py)
      x.quadraticCurveTo(px + Math.cos(a + .6) * l * .5, py + Math.sin(a + .6) * l * .5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke()
    }
  }))
  r.setProperty('--grain-tex', mk(256, (x, n) => {
    const im = x.createImageData(n, n), d = im.data
    for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 90; d[i + 3] = 255 }
    x.putImageData(im, 0, 0)
  }))
}
export function petals() { // cánh phượng rơi (easter egg)
  for (let i = 0; i < 46; i++) {
    const p = document.createElement('i'); p.className = 'petal'; p.style.left = Math.random() * 100 + 'vw'
    p.style.setProperty('--dx', Math.random() * 160 - 80 + 'px'); p.style.setProperty('--d', 5 + Math.random() * 4 + 's'); p.style.animationDelay = Math.random() * 1.4 + 's'
    document.body.append(p); setTimeout(() => p.remove(), 11000)
  }
}

export function applyAccent(hex?: string) { // màu chủ đạo do ban quản trị đặt
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return
  const n = parseInt(hex.slice(1), 16), sh = (k: number) => '#' + [16, 8, 0].map(s => Math.round(((n >> s) & 255) * k).toString(16).padStart(2, '0')).join(''), r = document.documentElement.style
  r.setProperty('--red', hex); r.setProperty('--terra', hex); r.setProperty('--brick', sh(.78)); r.setProperty('--olive', sh(.78))
}
