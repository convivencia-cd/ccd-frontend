// Ejecutar: node --test tests/retiro-corto.test.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./helpers/load-ts.cjs')

const r = load('lib/eventos/retiro-corto.ts')
const base = { nombre: ' Jornada ', audiencia: 'cerrado', requiere_inscripcion: false, cupo_maximo: '40' }

test('retiro interno: guarda nombre propio, cupo y sin inscripción', () => {
  assert.deepEqual(r.normalizarSolicitudRetiro('retiro', base).campos,
    { nombre: 'Jornada', audiencia: 'cerrado', requiere_inscripcion: false, cupo_maximo: 40 })
})

test('retiro abierto siempre requiere inscripción', () => {
  assert.equal(r.normalizarSolicitudRetiro('retiro', { ...base, audiencia: 'abierto' }).campos.requiere_inscripcion, true)
})

test('retiro sin valor explícito requiere inscripción', () => {
  assert.equal(r.normalizarSolicitudRetiro('retiro', { ...base, requiere_inscripcion: undefined }).campos.requiere_inscripcion, true)
})

test('rechaza audiencia, nombre y cupo inválidos', () => {
  for (const mal of [{ audiencia: 'mixto' }, { audiencia: undefined }, { nombre: '  ' }, { nombre: 'x'.repeat(151) },
    { cupo_maximo: '' }, { cupo_maximo: '0' }, { cupo_maximo: '1.5' }, { cupo_maximo: '-3' }, { cupo_maximo: 'x' }]) {
    assert.ok(r.normalizarSolicitudRetiro('retiro', { ...base, ...mal }).error, JSON.stringify(mal))
  }
})

test('taller: solo el nombre', () => {
  assert.deepEqual(r.normalizarSolicitudRetiro('taller', base).campos, { nombre: 'Jornada' })
})

test('convivencia y encuentro no cambian', () => {
  for (const t of ['convivencia', 'encuentro', 'otro', null]) {
    assert.deepEqual(r.normalizarSolicitudRetiro(t, base).campos, {})
  }
  assert.equal(r.requiereInscripcionEfectivo('convivencia', 'cerrado', false), true)
})

test('el alcance del tipo precarga la audiencia; mixto = abierto', () => {
  assert.deepEqual(['interno', 'abierto', 'mixto', null].map(r.audienciaSugerida),
    ['cerrado', 'abierto', 'abierto', 'cerrado'])
})

test('solo cecistas: retiro corto cerrado; el resto es público', () => {
  assert.equal(r.esSoloCecistas({ tipo: 'retiro', audiencia: 'cerrado' }), true)
  for (const ev of [{ tipo: 'retiro', audiencia: 'abierto' }, { tipo: 'retiro', audiencia: null },
    { tipo: 'convivencia', audiencia: 'cerrado' }, { tipo: 'taller', audiencia: 'cerrado' }, {}]) {
    assert.equal(r.esSoloCecistas(ev), false, JSON.stringify(ev))
  }
})
