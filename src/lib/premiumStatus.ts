// The premium rule, safe to use in the browser (same as the database's is_premium())

export function isActive(
  m: { status: string; plan: string | null; current_period_end: string | null } | null,
  now = new Date()
): boolean {
  if (!m) return false
  if (m.plan === 'lifetime') return m.status === 'lifetime'
  if (!['on_trial', 'active', 'past_due', 'cancelled'].includes(m.status)) return false
  return !m.current_period_end || new Date(m.current_period_end) > now
}
