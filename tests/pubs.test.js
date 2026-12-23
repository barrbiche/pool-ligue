import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blocPour, enregistrerConsentement, lireConsentement, pubsActives } from '../src/lib/pubs.js'

function stockageFactice() {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
}

test('les pubs restent éteintes sans vrai code ca-pub ou sans bloc', () => {
  const blocs = { bandeau: '111', panneau: '' }
  assert.equal(pubsActives('', blocs), false)
  assert.equal(pubsActives('ca-pub-', blocs), false)
  assert.equal(pubsActives('pub-1234567890123456', blocs), false)
  assert.equal(pubsActives('ca-pub-1234567890123456', blocs), true)
  assert.equal(pubsActives('ca-pub-1234567890123456', { bandeau: '', panneau: '' }), false)
})

test('un emplacement sans bloc prend le bloc bandeau', () => {
  assert.equal(blocPour('panneau', { bandeau: '111', panneau: '' }), '111')
  assert.equal(blocPour('panneau', { bandeau: '111', panneau: '222' }), '222')
  assert.equal(blocPour('bandeau', { bandeau: '', panneau: '' }), '')
})

test('consentement : rien par défaut, choix gardé, redemandé après 13 mois', () => {
  const s = stockageFactice()
  const t0 = Date.UTC(2026, 11, 23)
  assert.equal(lireConsentement(s, t0), null)
  enregistrerConsentement('accepte', s, t0)
  assert.equal(lireConsentement(s, t0 + 1000), 'accepte')
  enregistrerConsentement('refuse', s, t0)
  assert.equal(lireConsentement(s, t0 + 300 * 864e5), 'refuse')
  assert.equal(lireConsentement(s, t0 + 400 * 864e5), null)
  enregistrerConsentement(null, s, t0)
  assert.equal(lireConsentement(s, t0), null)
})

test('consentement illisible ou bidon : on redemande', () => {
  const s = stockageFactice()
  s.setItem('pl-consentement-pubs', '{pas du json')
  assert.equal(lireConsentement(s), null)
  s.setItem('pl-consentement-pubs', JSON.stringify({ choix: 'peut-etre', date: Date.now() }))
  assert.equal(lireConsentement(s), null)
  assert.equal(lireConsentement(undefined), null)
})
