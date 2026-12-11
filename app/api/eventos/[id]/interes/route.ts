import { NextResponse } from 'next/server'
import { getUserContext } from '@/lib/auth/context'
import { createClient } from '@/lib/supabase/server'
import { getPublicOrigin } from '@/lib/http'
import { notificarAltaInteresado } from '@/lib/interesados/notificar-alta'
import { esSoloCecistas } from '@/lib/eventos/retiro-corto'
import { motivoInscripcionCerrada } from '@/lib/eventos/vigencia-inscripcion'

/**
 * Alta propia de un usuario registrado; la identidad siempre viene de la sesión.
 *
 * Card #118, inscripción directa: en un retiro interno (solo cecistas) nadie
 * tiene que contactar a la persona. Se crea su participación y se la manda a
 * la ficha de inscripción (/pago/[id]): completa los datos y, si hay saldo,
 * paga. Con saldo 0 queda inscripta al guardar los datos; con pago, cuando se
 * acredita. Por eso no se avisa a los centralizadores de un "nuevo interesado".
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getUserContext()
  if (!ctx) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!ctx.persona_id) return NextResponse.json({ error: 'Tu cuenta no está vinculada a una persona.' }, { status: 403 })

  const { id } = await params
  const body = await request.json()
  if (!body || (body.notas != null && typeof body.notas !== 'string')) {
    return NextResponse.json({ error: 'Las notas deben ser texto.' }, { status: 400 })
  }
  const supabase = await createClient()
  const { data: evento } = await supabase.from('eventos').select('id, estado, fecha_inicio, tipo, audiencia, requiere_inscripcion')
    .eq('id', id).eq('estado', 'publicado').single()
  if (!evento || (esSoloCecistas(evento) && !ctx.es_interno)) {
    return NextResponse.json({ error: 'El retiro no está disponible.' }, { status: 404 })
  }
  // Card #118: un retiro interno puede no requerir inscripción.
  if (evento.requiere_inscripcion === false) {
    return NextResponse.json({ error: 'Este retiro no requiere inscripción.' }, { status: 422 })
  }
  const cerrada = motivoInscripcionCerrada(evento)
  if (cerrada) return NextResponse.json({ error: cerrada }, { status: 409 })

  const directa = esSoloCecistas(evento)

  const { data: creado, error } = await supabase.from('evento_participantes').insert({
    evento_id: id,
    persona_id: ctx.persona_id,
    rol_en_evento: 'convivente',
    estado_participacion: 'interesado',
    notas: body.notas?.trim() || null,
  }).select('id').single()

  // Ya había empezado y no terminó: retoma la misma ficha.
  if (directa && error?.code === '23505') {
    const { data: existente } = await supabase.from('evento_participantes')
      .select('id, estado_participacion')
      .eq('evento_id', id)
      .eq('persona_id', ctx.persona_id)
      .maybeSingle()
    if (existente?.estado_participacion === 'interesado') {
      return NextResponse.json({ ok: true, id: existente.id, url: `/pago/${existente.id}` })
    }
  }

  if (error || !creado) {
    return NextResponse.json({
      error: error?.code === '23505' ? 'Ya estás inscrito en este retiro.' : 'No se pudo registrar el interés.',
    }, { status: error?.code === '23505' ? 409 : 400 })
  }

  if (directa) {
    return NextResponse.json({ ok: true, id: creado.id, url: `/pago/${creado.id}` })
  }

  await notificarAltaInteresado(creado.id, getPublicOrigin(request))
  return NextResponse.json({ ok: true, id: creado.id })
}
