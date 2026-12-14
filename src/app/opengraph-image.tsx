import { ImageResponse } from 'next/og'
import { withDisplayFont, OG, OG_SIZE, OgFrame } from '@/lib/ogImage'

export const alt = 'BookType: type your way through great books'
export const size = OG_SIZE
export const contentType = 'image/png'

/** The site's share card: parchment, ink, oxblood and gilt */
export default async function OgImage() {
  const headline = 'Type your way through great books'
  return new ImageResponse(
    (
      <OgFrame footer="800+ classics · a page at a time · race your friends">
        <div style={{ display: 'flex', fontSize: 84, lineHeight: 1.05, maxWidth: 960 }}>{headline}</div>
        <div style={{ display: 'flex', marginTop: 40, fontSize: 36, fontFamily: 'sans-serif' }}>
          <span>It was the best of times, it was the worst of t</span>
          <span style={{ borderLeft: `4px solid ${OG.oxblood}`, color: '#7D6E57' }}>imes…</span>
        </div>
      </OgFrame>
    ),
    { ...size, ...(await withDisplayFont(`BookType${headline}`)) }
  )
}
