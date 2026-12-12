import type { Metadata } from 'next'
import Link from 'next/link'
import { Contact, LegalPage } from '@/components/legal/LegalPage'

export const metadata: Metadata = {
  title: 'Terms of service',
  description: 'The rules for using BookType.',
}

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      intro="These terms are the agreement between you and BookType. By using the site you agree to them, so please read them. We've kept them short."
    >
      <h2>Who can use BookType</h2>
      <p>
        You must be at least 13 to make an account. If you are under the age of adulthood where you live, a parent or
        guardian must agree to these terms for you.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give accurate information and keep your password safe. You are responsible for what happens on your account.</li>
        <li>One account per person. Don&apos;t sign in as someone else.</li>
        <li>You can delete your account at any time in <Link href="/settings">Settings</Link>.</li>
      </ul>

      <h2>Fair play</h2>
      <p>Don&apos;t:</p>
      <ul>
        <li>use scripts, macros or other automation to type, or otherwise fake your speed, races, stats or leaderboard place,</li>
        <li>choose a username, picture or bio that is offensive, hateful, sexual, or pretends to be someone else,</li>
        <li>harass other people,</li>
        <li>try to get into accounts or data that aren&apos;t yours, or to break, overload or scrape the site,</li>
        <li>use BookType for anything illegal.</li>
      </ul>
      <p>
        We may remove results, reset stats, change usernames, or suspend or close accounts that break these rules, and we
        may remove content that breaks them.
      </p>

      <h2>Books you upload</h2>
      <p>
        You can upload books (for example a PDF or text file) to type them yourself. Only upload books you have the right to
        use this way: ones in the public domain, or copies you own for your own personal practice. Uploaded books are
        private to you. You keep any rights you have in them, and give us permission to store and process them only so we
        can show them to you.
      </p>

      <h2>The books on BookType</h2>
      <p>
        The library is made up of texts that are in the public domain in the United States, mostly from Project Gutenberg,
        reformatted for typing. Copyright law differs between countries, so if you are outside the United States, check
        that a book is in the public domain where you are. Covers and descriptions come from Open Library. BookType is not
        affiliated with or endorsed by Project Gutenberg or Open Library.
      </p>

      <h2>Copyright complaints</h2>
      <p>
        If you believe something on BookType infringes your copyright, <Contact /> with: the work you own, where it appears
        on BookType, your contact details, a statement that you believe in good faith the use isn&apos;t authorised, and a
        statement, under penalty of perjury, that your notice is accurate and that you own the copyright or may act for
        the owner. We will remove material when the notice is valid, and close the accounts of repeat infringers.
      </p>

      <h2>Premium</h2>
      <ul>
        <li>
          Premium is an optional paid membership. Payments are taken by Lemon Squeezy, which sells it to you as the
          merchant of record; their terms apply to the payment itself.
        </li>
        <li>
          Monthly and yearly plans renew automatically at the price shown when you bought them until you cancel. You can
          cancel at any time from the Premium page, and you keep Premium until the end of the period you paid for.
        </li>
        <li>A lifetime plan is a one-time payment for Premium for as long as BookType runs.</li>
        <li>
          If Premium isn&apos;t for you, <Contact /> within 14 days of a payment and we&apos;ll refund it. This doesn&apos;t
          affect any rights you have under consumer law where you live.
        </li>
        <li>
          If we change the price, we&apos;ll tell you before your next renewal, and you can cancel before it applies.
          Features can change over time; we won&apos;t take away what Premium mainly offers without telling you first.
        </li>
      </ul>

      <h2>Our service</h2>
      <p>
        BookType is free to use, with an optional paid Premium membership. We may change, add or remove features, and we may stop offering the service, at any time. We
        try to keep it running and your progress safe, but we can&apos;t promise it will always be available or free of
        mistakes.
      </p>

      <h2>No warranty</h2>
      <p>
        BookType is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any kind, as far
        as the law allows. That includes the accuracy of book texts, stats and speeds.
      </p>

      <h2>Limit of liability</h2>
      <p>
        As far as the law allows, BookType is not liable for indirect or consequential losses, or for lost data, arising
        from your use of the site, and our total liability to you for any claim is limited to USD $50. Nothing in these
        terms limits liability that can&apos;t be limited by law, or your rights as a consumer where you live.
      </p>

      <h2>Privacy</h2>
      <p>
        How we handle your information is explained in the <Link href="/privacy">privacy policy</Link> and the{' '}
        <Link href="/cookies">cookie policy</Link>.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        We may update these terms. We&apos;ll change the date at the top, and for important changes tell signed-in users
        on the site. If you keep using BookType after a change, the new terms apply.
      </p>

      <h2>Contact</h2>
      <p>For any question about these terms, <Contact />.</p>
    </LegalPage>
  )
}
