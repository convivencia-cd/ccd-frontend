// Ejecutar: node --test tests/asistencia-sin-inscripcion.test.cjs
// Card #118, etapa 5: en un retiro interno sin inscripción previa se agrega a
// quien llegó desde Tomar asistencia y queda presente en un paso.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./helpers/load-ts.cjs')

function database(steps) {
  const pending = [...steps], calls = []
  return { calls, done: () => assert.equal(pending.length, 0, 'Quedaron consultas sin hacer'), from(table) {
    const step = pending.shift()
    assert.ok(step, `Consulta inesperada: ${table}`)
    assert.equal(table, step.table)
    const call = { table, values: null, action: null }
    calls.push(call)
    const result = () => ({ data: step.data ?? null, error: step.error ?? null })
    return {
      select() { return this }, eq() { return this }, is() { return this },
      insert(values) { call.values = values; call.action = 'insert'; return this },
      update(values) { call.values = values; call.action = 'update'; return this },
      single() { return Promise.resolve(result()) },
      maybeSingle() { return Promise.resolve(result()) },
      then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject) },
    }
  } }
}

const jsonResponse = { NextResponse: { json: (body, init) => Response.json(body, init) } }
const params = { params: Promise.resolve({ id: 'retiro' }) }
const request = body => new Request('https://app.example.com/api/eventos/retiro/asistencia', {
  method: 'POST', body: JSON.stringify(body),
})
const evento = (extra = {}) => ({
  id: 'retiro', nombre: 'Jornada de Irradiación', estado: 'en_curso',
  tipo: 'retiro', audiencia: 'cerrado', requiere_inscripcion: false, ...extra,
})
const participante = estado => ({
  id: 'part', evento_id: 'retiro', estado_participacion: estado, rol_en_evento: 'convivente',
  persona: { id: 'persona', nombre: 'Ana', apellido: 'Pérez' },
})

// Un solo orden de consultas para los dos clientes (sesión y service role).
function route(db, puede = true) {
  return load('app/api/eventos/[id]/asistencia/route.ts', {
    'next/server': jsonResponse,
    '@supabase/supabase-js': { createClient: () => db },
    '@/lib/supabase/server': { createClient: async () => db },
    '@/lib/auth/context': { getUserContext: async () => ({ persona_id: 'quien-toma' }) },
    '@/lib/eventos/equipo': { canTomarAsistencia: () => puede },
    '@/lib/http': { getPublicOrigin: () => 'https://app.example.com' },
    '@/lib/personas/acceso-participante': { crearAccesoParticipante: async () => ({ estado: 'no_aplica' }) },
    '@/lib/eventos/retiro-corto': load('lib/eventos/retiro-corto.ts'),
  }).POST
}

test('agrega a una persona que no estaba y la deja presente', async () => {
  const db = database([
    { table: 'eventos', data: evento() },
    { table: 'personas', data: { id: 'persona', tipo_persona: 'cecista' } },
    { table: 'evento_participantes', data: null },
    { table: 'evento_participantes', data: { id: 'part' } },
    { table: 'evento_participantes', data: participante('inscripto') },
    { table: 'evento_participantes' },
  ])
  const res = await route(db)(request({ persona_id: 'persona', metodo: 'manual' }), params)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.participante_id, 'part')
  assert.equal(body.already, false)
  const alta = db.calls.find(c => c.action === 'insert')
  assert.equal(alta.values.rol_en_evento, 'convivente')
  assert.equal(alta.values.tipo_participante, 'cecista')
  assert.equal(db.calls.at(-1).values.estado_participacion, 'en_curso')
  db.done()
})

test('si ya figuraba (p. ej. interesada), no la duplica y la deja presente', async () => {
  const db = database([
    { table: 'eventos', data: evento() },
    { table: 'personas', data: { id: 'persona', tipo_persona: 'cecista' } },
    { table: 'evento_participantes', data: { id: 'part', estado_participacion: 'interesado' } },
    { table: 'evento_participantes' },
    { table: 'evento_participantes', data: participante('inscripto') },
    { table: 'evento_participantes' },
  ])
  const res = await route(db)(request({ persona_id: 'persona', metodo: 'manual' }), params)
  assert.equal(res.status, 200)
  assert.ok(db.calls.every(c => c.action !== 'insert'))
  assert.equal(db.calls[3].values.estado_participacion, 'inscripto')
  assert.equal(db.calls.at(-1).values.estado_participacion, 'en_curso')
  db.done()
})

test('en un retiro que pide inscripción no se puede agregar a nadie en el momento', async () => {
  for (const extra of [{ requiere_inscripcion: true }, { audiencia: 'abierto' }, { tipo: 'convivencia' }]) {
    const db = database([{ table: 'eventos', data: evento(extra) }])
    const res = await route(db)(request({ persona_id: 'persona', metodo: 'manual' }), params)
    assert.equal(res.status, 422)
    assert.ok(db.calls.every(c => !c.action))
    db.done()
  }
})

test('sin permiso de asistencia no agrega a nadie', async () => {
  const db = database([{ table: 'eventos', data: evento() }])
  const res = await route(db, false)(request({ persona_id: 'persona', metodo: 'manual' }), params)
  assert.equal(res.status, 403)
  assert.ok(db.calls.every(c => !c.action))
})

test('el circuito con inscriptos sigue igual', async () => {
  const db = database([
    { table: 'eventos', data: evento({ tipo: 'convivencia', audiencia: null, requiere_inscripcion: true }) },
    { table: 'evento_participantes', data: participante('inscripto') },
    { table: 'evento_participantes' },
  ])
  const res = await route(db)(request({ participante_id: 'part', metodo: 'qr' }), params)
  assert.equal(res.status, 200)
  assert.equal(db.calls.at(-1).values.asistencia_metodo, 'qr')
  db.done()
})
