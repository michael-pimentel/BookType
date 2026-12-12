import { CONTACT_EMAIL, LEGAL_UPDATED } from '@/lib/site'

export function LegalPage({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="container mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated {LEGAL_UPDATED}</p>
      {intro && <p className="mt-6 text-lg leading-relaxed text-foreground/90">{intro}</p>}
      <div className="legal mt-8">{children}</div>
    </div>
  )
}

/** How to reach us, as a sentence fragment: "email us at x" */
export function Contact() {
  return (
    <>
      email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </>
  )
}
