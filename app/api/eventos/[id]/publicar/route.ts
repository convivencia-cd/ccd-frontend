import { actualizarEstadoEvento } from '@/lib/eventos/actualizar-estado'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserContext, canPerform } from '@/lib/auth/context'
import { faltantesAprobacionEqt, mensajeFaltantesAprobacionEqt } from '@/lib/eventos/retiro-corto'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const ctx = await getUserContext()

  if (!ctx) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  const supabase = await createClient()

  const { data: evento, error: eventoError } = await supabase
    .from('eventos')
    .select('id, estado, organizacion_id, tipo, coordinador_asignado_id, asesor_asignado_id')
    .eq('id', id)
    .single()

  if (eventoError || !evento) {
    return NextResponse.json({ error: 'Retiro no encontrado' }, { status: 404 })
  }

  if (evento.estado !== 'aprobado') {
    return NextResponse.json(
      { error: `Solo se pueden publicar retiros en estado "aprobado". Estado actual: "${evento.estado}".` },
      { status: 422 }
    )
  }

  if (!canPerform(ctx, 'event.publish', evento.organizacion_id ?? null)) {
    return NextResponse.json(
      { error: 'No tenés permiso para publicar este retiro' },
      { status: 403 }
    )
  }

  // Card #132: un retiro corto no se publica sin coordinador y asesor.
  const faltan = faltantesAprobacionEqt(evento)
  if (faltan.length > 0) {
    return NextResponse.json({ error: mensajeFaltantesAprobacionEqt(faltan, 'publicar') }, { status: 422 })
  }

  const today = new Date().toISOString().split('T')[0]

  const { error: updateError } = await actualizarEstadoEvento(
    supabase, request, id, evento.estado, {
      estado: 'publicado',
      publicado_por: ctx.persona_id ?? null,
      fecha_publicacion: today,
    },
  )

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 })
  }

  return NextResponse.json({ estado: 'publicado' })
}
