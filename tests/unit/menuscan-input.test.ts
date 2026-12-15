import { describe, it, expect } from 'vitest'
import { sanitizeConditions, sanitizeDishes } from '../../api/_lib/menuscanInput'

describe('sanitizeConditions', () => {
  it('ontdubbelt zodat de prompt niet kan opblazen', () => {
    expect(sanitizeConditions(Array(5000).fill('jicht'))).toEqual(['jicht'])
  })
  it('geeft nooit meer dan 4 aandoeningen terug', () => {
    const all = ['jicht', 'migraine', 'nierstenen', 'histamine', 'jicht', 'migraine']
    expect(sanitizeConditions(all)).toHaveLength(4)
  })
  it('weigert prototype-sleutels en niet-strings', () => {
    expect(sanitizeConditions(['toString', '__proto__', 'constructor', 1, null, {}])).toEqual([])
  })
  it('geeft [] bij niet-array', () => {
    expect(sanitizeConditions('jicht')).toEqual([])
    expect(sanitizeConditions(undefined)).toEqual([])
  })
})

describe('sanitizeDishes', () => {
  it('gooit niet bij null/onverwachte vormen', () => {
    expect(() => sanitizeDishes([null, 5, { scores: { jicht: null } }, { dish: 'x', scores: null }])).not.toThrow()
  })
  it('laat alleen bekende keys met integer-score 0-3 door', () => {
    const [d] = sanitizeDishes([
      { dish: 'Soep', scores: { jicht: { score: 2 }, migraine: { score: 9 }, toString: { score: 1 }, histamine: { score: 1.5 } } },
    ])
    expect(d.scores).toEqual({ jicht: 2 })
  })
  it('strip newlines en kapt de naam af op 100 tekens', () => {
    const [d] = sanitizeDishes([{ dish: 'a\nb\r' + 'x'.repeat(200), scores: {} }])
    expect(d.dish).not.toMatch(/[\r\n]/)
    expect(d.dish.length).toBe(100)
  })
})
