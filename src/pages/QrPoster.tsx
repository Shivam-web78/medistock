import { useRef } from 'react'
import { Download, Printer } from 'lucide-react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { useSettings } from '../lib/settings'

const save = (href: string, name: string) => { const a = document.createElement('a'); a.href = href; a.download = name; a.click() }

export default function QrPoster() {
  const { settings } = useSettings()
  const url = (import.meta.env.VITE_PUBLIC_URL as string) || window.location.origin
  const svgRef = useRef<HTMLDivElement>(null); const canvasRef = useRef<HTMLDivElement>(null)
  const png = () => { const c = canvasRef.current?.querySelector('canvas'); if (c) save(c.toDataURL('image/png'), 'medistock-qr.png') }
  const svg = () => { const s = svgRef.current?.querySelector('svg'); if (!s) return; const u = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml' })); save(u, 'medistock-qr.svg'); URL.revokeObjectURL(u) }
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2"><h1 className="font-display text-2xl font-bold text-forest-800">QR code</h1>
        <div className="flex gap-2"><button className="btn-ghost" onClick={png}><Download size={16} /> PNG</button><button className="btn-ghost" onClick={svg}><Download size={16} /> SVG</button><button className="btn" onClick={() => window.print()}><Printer size={16} /> Print poster</button></div></div>
      <div id="poster" className="panel flex flex-col items-center gap-5 py-10 text-center">
        <h2 className="font-display text-3xl font-bold text-forest-800">{settings.shopName}</h2>
        <div ref={svgRef} className="rounded-xl bg-white p-4"><QRCodeSVG value={url} size={280} level="M" marginSize={1} /></div>
        <p className="text-xl font-semibold">Scan to Check Medicine Availability.</p>
        <p className="text-sm text-stone-500">{url.replace(/^https?:\/\//, '')}</p>
      </div>
      <div ref={canvasRef} className="hidden"><QRCodeCanvas value={url} size={1024} level="M" marginSize={4} /></div>
      <p className="no-print text-xs text-stone-500">The code contains only the public website address, so it stays valid after every stock update. Set VITE_PUBLIC_URL to your final address before printing.</p>
    </div>
  )
}
