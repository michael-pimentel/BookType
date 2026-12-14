import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPage } from '@/components/legal/LegalPage'
import { CookiePreferences } from '@/components/legal/CookiePreferences'

export const metadata: Metadata = {
  title: 'Cookies and storage',
  description: 'Every cookie and piece of browser storage BookType uses, and your choices.',
}

const ROWS: [string, string, string, string][] = [
  ['sb-…-auth-token (cookie)', 'Keeps you signed in', 'Essential', 'Until you sign out'],
  ['sb-…-code-verifier (cookie)', 'Completes Google sign-in safely', 'Essential', 'A few minutes'],
  ['bt_invite (cookie)', 'Remembers who invited you so you become friends when you sign up', 'Essential', '14 days'],
  ['bt_theme (local storage)', 'Light or dark mode', 'Essential (your setting)', 'Until you clear it'],
  ['bt_typing_prefs (local storage)', 'Font, text size and capitals setting', 'Essential (your setting)', 'Until you clear it'],
  ['bt_appearance (local storage)', 'Premium theme, caret, sounds and focus mode', 'Essential (your setting)', 'Until you clear it'],
  ['bt_consent (local storage)', 'Remembers your choice on this page', 'Essential', 'Until you clear it'],
  ['bt_guest_pos (cookie)', 'Your place in each book when you aren’t signed in', 'Optional', '1 year'],
  ['bt_race (local storage)', 'Your race history, best speed and race badges', 'Optional', 'Until you clear it'],
  ['bt_race_name, bt_race_guest (session storage)', 'Your name and racer id in a friends’ race room, if you aren’t signed in', 'Essential', 'Until you close the tab'],
  ['g_state (cookie, set by Google)', 'Google’s quick sign-in box: remembers if you closed it, so it doesn’t keep asking. Only shown if you allow optional storage and aren’t signed in', 'Optional', 'Up to 6 months'],
]

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookies and storage"
      intro="BookType doesn't use advertising or tracking cookies. It only keeps what it needs to sign you in and remember your settings and progress. Visits are counted anonymously without cookies."
    >
      <h2>Your choices</h2>
      <CookiePreferences />
      <p>
        You can also delete cookies and site data in your browser&apos;s settings at any time. Signing out removes the
        sign-in cookies.
      </p>

      <h2>Everything we store</h2>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>What it&apos;s for</th>
              <th>Type</th>
              <th>Kept for</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([name, purpose, kind, life]) => (
              <tr key={name}>
                <td><code>{name}</code></td>
                <td>{purpose}</td>
                <td>{kind}</td>
                <td>{life}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Essential items are needed for the site to work or to keep a setting you chose, so they don&apos;t need your
        permission. Optional items are only kept while &ldquo;Remember progress on this device&rdquo; is on. None of these
        are shared with anyone else. More detail is in the <Link href="/privacy">privacy policy</Link>.
      </p>
    </LegalPage>
  )
}
