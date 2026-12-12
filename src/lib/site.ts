// Site-wide details used by the legal pages and footer

export const SITE_NAME = 'BookType'
export const SITE_URL = 'https://book-type-phi.vercel.app'
/** Where people send privacy requests, copyright notices and questions */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'mpimmjc@gmail.com'
export const LEGAL_UPDATED = '12 December 2026'
/** Google AdSense publisher id (ca-pub-...). Ads stay off until it's set. */
export const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? ''
/** AdSense ad unit ids, one per placement */
export const AD_SLOTS = {
  sidebar: process.env.NEXT_PUBLIC_AD_SLOT_SIDEBAR,
  inline: process.env.NEXT_PUBLIC_AD_SLOT_INLINE,
}
