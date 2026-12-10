import type { VercelRequest } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

export const RATE_WINDOW_MS = 60 * 60 * 1000 // per uur

/**
 * In-memory fallback teller per serverless-instantie (noodrem bij Supabase-outage).
 * Vercel deelt geen geheugen tussen instanties, dus dit vervangt Supabase niet.
 */
const memFallback = new Map<string, { count: number; resetAt: number }>()

function checkMemoryRateLimit(key: string, memLimit: number): boolean {
  const now = Date.now()
  const entry = memFallback.get(key)
  if (!entry || entry.resetAt < now) {
    memFallback.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return true
  }
  if (entry.count >= memLimit) return false
  entry.count++
  return true
}

export function getClientIp(req: VercelRequest): string {
  const vercelFwd = req.headers['x-vercel-forwarded-for']
  if (typeof vercelFwd === 'string' && vercelFwd.length > 0) return vercelFwd.split(',')[0].trim()
  const fwd = req.headers['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim()
  return req.socket?.remoteAddress ?? 'unknown'
}

/**
 * Rate limiting via de Supabase-tabel `rate_limits` (kolom `ip` wordt als
 * generieke sleutel gebruikt; namespace-prefix voorkomt dat endpoints elkaars
 * teller delen). Geeft true terug als het request is toegestaan.
 * Faalt bij Supabase-problemen (outage, ontbrekende env, mislukte insert)
 * naar een conservatievere in-memory limiet.
 */
export async function checkRateLimit(key: string, limit: number, memLimit: number): Promise<boolean> {
  const url = process.env.SUPABASE_URL
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY
  if (!url || !secret) {
    console.error('rateLimit: Supabase env vars ontbreken — in-memory fallback actief')
    return checkMemoryRateLimit(key, memLimit)
  }
  try {
    const supabase = createClient(url, secret, { auth: { persistSession: false } })
    const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString()

    const { count, error } = await supabase
      .from('rate_limits')
      .select('*', { count: 'exact', head: true })
      .eq('ip', key)
      .gte('requested_at', since)
    if (error) throw error

    if ((count ?? 0) >= limit) return false

    // supabase-js gooit niet bij een mislukte insert maar geeft `error` terug;
    // zonder deze check zou een falende insert de limiet stilletjes uitschakelen.
    const { error: insertError } = await supabase.from('rate_limits').insert({ ip: key })
    if (insertError) throw insertError
    // opruimen: oude rijen weghalen zodat de tabel klein blijft
    await supabase.from('rate_limits').delete().lt('requested_at', since)
    return true
  } catch (err) {
    console.error('rateLimit: Supabase mislukt — in-memory fallback actief:', err)
    return checkMemoryRateLimit(key, memLimit)
  }
}
