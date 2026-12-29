import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { getUserContext } from '@/lib/auth/context'
import { canTomarAsistencia } from '@/lib/eventos/equipo'
import { getPublicOrigin } from '@/lib/http'
import { requiereInscripcionEfectivo } from '@/lib/eventos/retiro-corto'
import {
  crearAccesoParticipante,
  type ResultadoAccesoParticipante,
} from '@/lib/personas/acceso-participante'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const ctx = await getUserContext()

  if (!ctx) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  let participanteId = body?.participante_id as string | undefined
  const metodo = body?.metodo as string | undefined
  // Card #118: en un retiro sin inscripción previa se agrega a quien llegó.
  const personaIdSinInscripcion = typeof body?.persona_id === 'string' ? body.persona_id : undefined

  if ((!participanteId && !personaIdSinInscripcion) || (metodo !== 'qr' && metodo !== 'manual')) {
    return NextResponse.json(
      { error: 'Parámetros inválidos: se requiere participante_id (o persona_id) y metodo (qr|manual).' },
      { status: 400 }
    )
  }

  const supabase = await createClient()

  // The event must be publishable/running to take attendance
  const { data: evento, error: eventoError } = await supabase
    .from('eventos')
    .select('id, nombre, estado, tipo, audiencia, requiere_inscripcion, organizacion_id, fraternidad_id, centralizador_1_persona_id, centralizador_2_persona_id, centralizador_3_persona_id')
    .eq('id', id)
    .single()

  if (eventoError || !evento) {
    return NextResponse.json({ error: 'Retiro no encontrado' }, { status: 404 })
  }

  // Esta ruta solo validaba que hubiera sesión: cualquier usuario logueado
  // podía marcar la asistencia de un participante de cualquier evento. El
  // control replica el de la página /eventos/[id]/asistencia.
  if (!canTomarAsistencia(ctx, evento)) {
    return NextResponse.json(
      { error: 'No tenés permiso para tomar asistencia en este retiro' },
      { status: 403 }
    )
  }

  if (evento.estado !== 'publicado' && evento.estado !== 'en_curso') {
    return NextResponse.json(
      { error: `Solo se puede tomar asistencia en retiros publicados o en curso. Estado actual: "${evento.estado}".` },
      { status: 422 }
    )
  }

  if (!participanteId && personaIdSinInscripcion) {
    if (requiereInscripcionEfectivo(evento.tipo, evento.audiencia, evento.requiere_inscripcion)) {
      return NextResponse.json(
        { error: 'Este retiro requiere inscripción: solo se toma asistencia a los inscriptos.' },
        { status: 422 }
      )
    }
    // Ya se validó el permiso de tomar asistencia en ESTE retiro; el alta se
    // hace con service role porque ese permiso no siempre incluye el de
    // gestionar participantes (que es lo que pide la RLS para insertar).
    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )
    const { data: persona } = await admin
      .from('personas')
      .select('id, tipo_persona')
      .eq('id', personaIdSinInscripcion)
      .is('fecha_baja', null)
      .maybeSingle()
    if (!persona) {
      return NextResponse.json({ error: 'Persona no encontrada.' }, { status: 404 })
    }
    const { data: existente } = await admin
      .from('evento_participantes')
      .select('id, estado_participacion')
      .eq('evento_id', id)
      .eq('persona_id', persona.id)
      .maybeSingle()
    if (existente) {
      participanteId = existente.id
      // Estaba anotada de otra forma (interesada, dada de baja…) pero vino:
      // queda lista para marcarle el presente abajo.
      if (existente.estado_participacion !== 'en_curso' && existente.estado_participacion !== 'inscripto') {
        const { error } = await admin.from('evento_participantes')
          .update({ estado_participacion: 'inscripto' }).eq('id', existente.id)
        if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      }
    } else {
      const { data: creado, error } = await admin.from('evento_participantes').insert({
        evento_id: id,
        persona_id: persona.id,
        rol_en_evento: 'convivente',
        estado_participacion: 'inscripto',
        tipo_participante: persona.tipo_persona === 'cecista' ? 'cecista' : 'no_cecista',
      }).select('id').single()
      if (error || !creado) {
        return NextResponse.json({ error: error?.message ?? 'No se pudo agregar a la persona.' }, { status: 400 })
      }
      participanteId = creado.id
    }
  }

  // The QR must belong to a participant of THIS event
  const { data: participante, error: partError } = await supabase
    .from('evento_participantes')
    .select('id, evento_id, estado_participacion, rol_en_evento, persona:personas!persona_id(id, nombre, apellido)')
    .eq('id', participanteId)
    .eq('evento_id', id)
    .single()

  if (partError || !participante) {
    return NextResponse.json(
      { error: 'El código no corresponde a un inscripto de este retiro.' },
      { status: 404 }
    )
  }

  const persona = participante.persona as unknown as { id: string; nombre: string; apellido: string } | null
  const nombre = persona ? `${persona.nombre} ${persona.apellido}` : 'Participante'

  // Already present → idempotent success
  if (participante.estado_participacion === 'en_curso') {
    return NextResponse.json({ estado: 'en_curso', nombre, already: true, participante_id: participanteId })
  }

  if (participante.estado_participacion !== 'inscripto') {
    return NextResponse.json(
      {
        error: `${nombre} no está en estado "inscripto" (estado actual: "${participante.estado_participacion}"). No se puede marcar asistencia.`,
      },
      { status: 422 }
    )
  }

  const { error: updateError } = await supabase
    .from('evento_participantes')
    .update({
      estado_participacion: 'en_curso',
      fecha_asistencia: new Date().toISOString(),
      asistencia_metodo: metodo,
      asistencia_por: ctx.persona_id ?? null,
    })
    .eq('id', participanteId)

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 })
  }

  // Primera asistencia de un convivente no cecista: pasa a estar registrado en
  // el sistema con una cuenta de Participante (el tilde es_convivente lo pone
  // el trigger de 082). Es best-effort: si falla, la asistencia ya quedó
  // tomada y no se revierte.
  let acceso: ResultadoAccesoParticipante | null = null
  if (participante.rol_en_evento === 'convivente' && persona?.id) {
    try {
      const supabaseAdmin = createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { auth: { autoRefreshToken: false, persistSession: false } }
      )
      acceso = await crearAccesoParticipante(supabaseAdmin, {
        personaId: persona.id,
        eventoNombre: evento.nombre ?? 'la convivencia',
        origin: getPublicOrigin(request),
      })
    } catch (err) {
      console.error('[asistencia] error creando el acceso de participante:', err)
      acceso = { estado: 'error', motivo: 'Error inesperado creando la cuenta' }
    }
  }

  return NextResponse.json({ estado: 'en_curso', nombre, already: false, acceso, participante_id: participanteId })
}
