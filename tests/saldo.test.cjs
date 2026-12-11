// Ejecutar: node --test tests/saldo.test.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./helpers/load-ts.cjs')

const s = load('lib/eventos/saldo.ts')
const ev = (extra = {}) => ({ precio: 5000, pension: 20000, ...extra })

test('sin becas: paga el valor del retiro', () => {
  assert.equal(s.saldoInscripcion(ev()), 5000)
  assert.equal(s.saldoPension(ev()), 20000)
})

test('el valor propio de la persona reemplaza al del retiro (también 0)', () => {
  assert.equal(s.saldoInscripcion(ev(), { valor_inscripcion: 3000 }), 3000)
  assert.equal(s.saldoInscripcion(ev(), { valor_inscripcion: 0 }), 0)
  assert.equal(s.saldoPension(ev(), { valor_pension: '15000' }), 15000)
})

test('retiro gratuito: valor 0 → saldo 0; valor vacío → sin definir, nunca gratis', () => {
  assert.equal(s.saldoInscripcion(ev({ precio: 0 })), 0)
  assert.equal(s.saldoInscripcion(ev({ precio: null })), null)
  assert.equal(s.saldoInscripcion(ev({ precio: '' })), null)
})

test('beca de la persona descuenta y nunca deja saldo negativo', () => {
  assert.equal(s.saldoInscripcion(ev(), { beca_inscripcion: 2000 }), 3000)
  assert.equal(s.saldoInscripcion(ev(), { beca_inscripcion: 9000 }), 0)
  assert.equal(s.saldoPension(ev(), { beca_pension: 20000 }), 0)
})

test('beca del retiro: exime a todos del concepto becado y no del otro', () => {
  const soloPension = ev({ beca_pension_total: true })
  assert.equal(s.saldoPension(soloPension), 0)
  assert.equal(s.saldoInscripcion(soloPension), 5000)
  const ambas = ev({ precio: null, beca_inscripcion_total: true, beca_pension_total: true })
  assert.equal(s.saldoInscripcion(ambas), 0)
  assert.equal(s.saldoPension(ambas), 0)
})

test('importes becados para el informe', () => {
  assert.equal(s.becaInscripcionOtorgada(ev({ beca_inscripcion_total: true })), 5000)
  assert.equal(s.becaInscripcionOtorgada(ev(), { beca_inscripcion: 9000 }), 5000)
  assert.equal(s.becaPensionOtorgada(ev(), { beca_pension: 1500 }), 1500)
  assert.equal(s.becaPensionOtorgada(ev({ beca_pension_total: true }), { valor_pension: 18000 }), 18000)
  assert.equal(s.becaInscripcionOtorgada(ev()), 0)
})

test('becado por: texto recortado o null', () => {
  assert.equal(s.textoBecadoPor('  Diócesis de Goya '), 'Diócesis de Goya')
  assert.equal(s.textoBecadoPor('   '), null)
  assert.equal(s.textoBecadoPor(3), null)
})
