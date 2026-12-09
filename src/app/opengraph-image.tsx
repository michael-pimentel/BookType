import { ImageResponse } from 'next/og'

export const alt = 'BookType: type your way through great books'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center',
          padding: 80, background: 'linear-gradient(135deg, #f0fdf4 0%, #ffffff 60%, #ecfdf5 100%)',
          fontFamily: 'Georgia, serif',
        }}
      >
        <div style={{ fontSize: 36, color: '#16a34a', fontWeight: 700, marginBottom: 24, fontFamily: 'sans-serif' }}>BookType</div>
        <div style={{ fontSize: 76, color: '#111827', lineHeight: 1.1, maxWidth: 960 }}>Type your way through great books</div>
        <div style={{ display: 'flex', marginTop: 48, fontSize: 34, color: '#6b7280' }}>
          <span style={{ color: '#111827' }}>It was the best of times, it was the worst of t</span>
          <span style={{ borderLeft: '4px solid #16a34a', color: '#9ca3af' }}>imes…</span>
        </div>
        <div style={{ display: 'flex', marginTop: 48, fontSize: 28, color: '#374151', fontFamily: 'sans-serif' }}>
          Live WPM · saved progress · race your friends
        </div>
      </div>
    ),
    size
  )
}
