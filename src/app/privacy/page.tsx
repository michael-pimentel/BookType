import type { Metadata } from 'next'
import Link from 'next/link'
import { Contact, LegalPage } from '@/components/legal/LegalPage'

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What BookType collects, why, who can see it, and how to delete it.',
}

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro="BookType collects as little as it can: enough to save your progress, show your stats and run leaderboards. We don't sell your data, show ads or track you around the web."
    >
      <h2>Who we are</h2>
      <p>
        BookType (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is a typing practice website. We are responsible for the personal
        information described here. To ask about it, <Contact />.
      </p>

      <h2>What we collect</h2>
      <h3>When you make an account</h3>
      <ul>
        <li>Your email address and a password. Passwords are stored by our login provider as a secure hash; we never see them.</li>
        <li>If you sign in with Google: your name, email address and profile picture from your Google account. We don&apos;t get access to anything else in it.</li>
        <li>Your username, and anything you add to your profile: display name, bio and picture.</li>
      </ul>
      <h3>When you type</h3>
      <ul>
        <li>
          Your place in each book, and numbers about each typing session: how far you got, keystrokes, mistakes,
          typing time and when it happened. We don&apos;t store the keys you press, only these totals.
        </li>
        <li>
          For each key, how often you typed it right and wrong each day (counts only, not what you typed). This powers
          your mistake analysis and practice drills.
        </li>
        <li>Books you finish, the friends you add, and any streak freezes used.</li>
        <li>Books you upload. They are stored so you can type them, and only you can see them.</li>
      </ul>
      <h3>Without an account</h3>
      <p>
        If you type without signing in, your place in each book and your race history stay in your browser. They are not
        sent to us, apart from your place in a book, which your browser sends with each page request so the page opens
        where you left off. See the <Link href="/cookies">cookie policy</Link>.
      </p>
      <h3>Technical information</h3>
      <p>
        Like every website, our hosting providers receive your IP address and browser details when you load a page, and
        may keep them in logs for a short time for security and to keep the service running.
      </p>

      <h2>How we use it</h2>
      <ul>
        <li>To run BookType: saving progress, working out your stats, levels and badges, and showing leaderboards and friends.</li>
        <li>To sign you in, and to send emails you ask for (confirming your address, resetting your password).</li>
        <li>To keep the service secure and stop abuse, such as automated typing on the leaderboards.</li>
        <li>If you buy Premium: to know which features you have, and until when.</li>
      </ul>
      <p>We don&apos;t use your information for advertising, sell it, or use it to build a profile of you.</p>

      <h2>What other people can see</h2>
      <p>
        Your profile is public. Anyone can see your username, display name, picture, bio, typing stats, level, badges,
        streak, the public books you&apos;re reading or have finished, and your place on leaderboards. Your email address
        and the books you upload are never shown to anyone else.
      </p>

      <h2>Services we use</h2>
      <p>These companies process data for us, only to provide BookType:</p>
      <ul>
        <li><strong>Supabase</strong>: our database, login system and file storage.</li>
        <li>
          <strong>Vercel</strong>: hosts the website, and counts visits with Vercel Web Analytics. That uses no cookies
          and stores no personal data: we only see totals, like how many people opened a page and which site sent them.
        </li>
        <li>
          <strong>Google</strong>: only if you choose &ldquo;Continue with Google&rdquo; or its quick sign-in box. The
          box is only shown if you&apos;re signed out and have allowed optional storage on our Cookies page.
        </li>
        <li>
          <strong>Lemon Squeezy</strong>: only if you buy Premium. They take the payment as the seller (merchant of
          record) and handle receipts and sales tax under their own privacy policy. We receive your email address, your
          plan and its status, never your card details.
        </li>
      </ul>
      <p>
        We also look up book covers and descriptions from Open Library and texts from Project Gutenberg. Those requests come
        from our servers and don&apos;t include anything about you. Your data may be stored and processed in the United
        States and other countries where these providers operate.
      </p>

      <h2>Legal basis (UK and EU)</h2>
      <p>
        We use your information to provide the service you signed up for (contract), to keep it secure (legitimate
        interests), and, for optional storage on your device, with your agreement (consent), which you can change on the{' '}
        <Link href="/cookies">cookie page</Link>.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep your account information until you delete your account. Deleting it (in{' '}
        <Link href="/settings">Settings</Link>) removes your profile, progress, stats, friends and uploaded books
        straight away. Copies in our providers&apos; backups are removed when those backups expire, usually within a few
        weeks.
      </p>

      <h2>Your rights</h2>
      <p>You can:</p>
      <ul>
        <li>see and change your profile in <Link href="/settings">Settings</Link>,</li>
        <li>delete your account and its data at any time in <Link href="/settings">Settings</Link>,</li>
        <li>ask for a copy of your data, or ask us to correct or delete it,</li>
        <li>object to how we use it, or withdraw consent for optional storage.</li>
      </ul>
      <p>
        To make a request, <Contact />. If you are in the UK or EU and unhappy with our answer, you can complain to your
        data protection authority. California residents: we do not sell or share personal information as those terms are
        defined in California law.
      </p>

      <h2>Children</h2>
      <p>
        BookType is not meant for children under 13, and they may not make an account. If you think a child under 13 has
        given us information, tell us and we will delete it.
      </p>

      <h2>Security</h2>
      <p>
        Connections to BookType are encrypted, and access to your data is limited to what each feature needs. No system is
        perfectly secure, so please use a strong password you don&apos;t use anywhere else.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy we&apos;ll update the date at the top, and for important changes we&apos;ll tell
        signed-in users on the site.
      </p>
    </LegalPage>
  )
}
