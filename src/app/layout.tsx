import type { Metadata, Viewport } from 'next'
import { Atkinson_Hyperlegible, EB_Garamond, Fraunces, Inter, Literata } from 'next/font/google'
import './globals.css'
import { Providers } from '@/components/Providers'
import Header from '@/components/Header'
import { getServerUser } from '@/lib/supabase-server'
import { siteUrl } from '@/lib/env'
import { SiteFooter } from '@/components/legal/SiteFooter'
import { CookieNotice } from '@/components/legal/CookieNotice'
import { GoogleOneTap } from '@/components/GoogleOneTap'
import { ADSENSE_CLIENT } from '@/lib/site'
import Script from 'next/script'
import { themeScript } from '@/lib/theme'

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' })
const literata = Literata({ subsets: ['latin'], variable: '--font-book' })
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-display', axes: ['opsz'] })
// Premium reading fonts: not preloaded, so only people who pick them download them
const readable = Atkinson_Hyperlegible({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-readable', preload: false })
const classic = EB_Garamond({ subsets: ['latin'], variable: '--font-classic', preload: false })

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: 'BookType: type your way through great books', template: '%s · BookType' },
  description:
    'Practice typing by typing out entire books. Live WPM and accuracy, saved progress, and a leaderboard to race your friends.',
  icons: { icon: '/favicon.svg' },
  openGraph: {
    title: 'BookType',
    description: 'Type your way through great books. Race your friends on the leaderboard.',
    type: 'website',
    siteName: 'BookType',
  },
  twitter: { card: 'summary_large_image' },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4ecdd' },
    { media: '(prefers-color-scheme: dark)', color: '#1e1814' },
  ],
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user } = await getServerUser()
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets the dark class before paint so there's no flash of the wrong theme */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${inter.variable} ${literata.variable} ${fraunces.variable} ${readable.variable} ${classic.variable} font-sans min-h-screen bg-background antialiased`}>
        <Providers initialUser={user}>
          <Header />
          <main className="pt-16">{children}</main>
          <SiteFooter />
          <CookieNotice />
          <GoogleOneTap />
        </Providers>
        {/* Cookie-free visit counts: Vercel Web Analytics (turn it on in the Vercel project) */}
        {process.env.VERCEL && <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />}
        {ADSENSE_CLIENT && (
          <Script
            async
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
            crossOrigin="anonymous"
          />
        )}
      </body>
    </html>
  )
}
