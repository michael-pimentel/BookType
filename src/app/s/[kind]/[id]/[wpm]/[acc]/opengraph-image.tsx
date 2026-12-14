import { ImageResponse } from 'next/og'
import { parseShare, partsOf } from '@/lib/share'
import { withDisplayFont, OG, OG_SIZE, OgFrame } from '@/lib/ogImage'
import { describeShare } from './describe'

export const alt = 'A typing result on BookType'
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ kind: string; id: string; wpm: string; acc: string }> }) {
  const share = parseShare(partsOf(await params))
  const info = share ? await describeShare(share) : null
  if (!share || !info) {
    return new ImageResponse(<OgFrame footer="Type your way through great books">{null}</OgFrame>, size)
  }
  const title = info.what.length > 48 ? `${info.what.slice(0, 46)}…` : info.what
  const text = `BookType${share.wpm}WPM${share.accuracy}%accuracy${title}${info.label}`
  return new ImageResponse(
    (
      <OgFrame footer="Can you beat it? Free typing races with classic books">
        <div style={{ display: 'flex', fontSize: 26, letterSpacing: 4, textTransform: 'uppercase', color: OG.walnut, fontFamily: 'sans-serif' }}>
          {info.label}
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 48, marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'baseline' }}>
            <span style={{ fontSize: 200, lineHeight: 1, color: OG.oxblood }}>{share.wpm}</span>
            <span style={{ fontSize: 56, marginLeft: 16 }}>WPM</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline' }}>
            <span style={{ fontSize: 96, lineHeight: 1 }}>{share.accuracy}%</span>
            <span style={{ fontSize: 36, marginLeft: 12, color: OG.walnut }}>accuracy</span>
          </div>
        </div>
        <div style={{ display: 'flex', marginTop: 20, fontSize: 44 }}>{title}</div>
        {info.by && <div style={{ display: 'flex', marginTop: 4, fontSize: 28, color: OG.walnut, fontFamily: 'sans-serif' }}>{info.by}</div>}
      </OgFrame>
    ),
    { ...size, ...(await withDisplayFont(text)) }
  )
}
