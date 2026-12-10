export const CONDITION_CONTEXT: Record<string, string> = {
  jicht: 'jicht (vermijd hoog purinegehalte >200mg/100g, alcohol altijd rood)',
  migraine: 'migraine (vermijd rode wijn, MSG, gerijpte kaas, gecureerd vlees met nitriet)',
  nierstenen: 'nierstenen (vermijd hoog oxalaat >50mg/100g, hoog natrium)',
  histamine: 'histamine-intolerantie (vermijd histamine, liberatoren en DAO-blokkers)',
}

export const MAX_CONDITIONS = Object.keys(CONDITION_CONTEXT).length

export function isKnownCondition(c: unknown): c is string {
  return typeof c === 'string' && Object.hasOwn(CONDITION_CONTEXT, c)
}

/**
 * Filtert client-aangeleverde conditions: alleen eigen sleutels van
 * CONDITION_CONTEXT (geen `toString`/`__proto__`), ontdubbeld. Zonder dedup kon
 * één request duizenden keer dezelfde aandoening in de AI-prompt zetten
 * (token-/kostenversterking). Maximaal 4 uitkomsten.
 */
export function sanitizeConditions(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  return [...new Set(input.filter(isKnownCondition))]
}

export interface SafeDish {
  dish: string
  scores: Record<string, number>
}

/** Normaliseert fase-2 gerechten zonder te gooien bij null/onverwachte vormen. */
export function sanitizeDishes(input: unknown): SafeDish[] {
  if (!Array.isArray(input)) return []
  return input.map((d): SafeDish => {
    const obj = d && typeof d === 'object' ? (d as Record<string, unknown>) : {}
    // max 100 tekens, geen newlines (prompt-injectie preventie)
    const dish = String(obj.dish ?? '').replace(/[\r\n]/g, ' ').slice(0, 100)
    const scores: Record<string, number> = {}
    const rawScores = obj.scores && typeof obj.scores === 'object' ? (obj.scores as Record<string, unknown>) : {}
    for (const [k, v] of Object.entries(rawScores)) {
      const s = v && typeof v === 'object' ? (v as { score?: unknown }).score : undefined
      if (isKnownCondition(k) && typeof s === 'number' && Number.isInteger(s) && s >= 0 && s <= 3) scores[k] = s
    }
    return { dish, scores }
  })
}
