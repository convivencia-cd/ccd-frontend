import { NextResponse } from 'next/server'

import { getUserContext } from '@/lib/auth/context'
import { sendTemplateEmail, templates } from '@/lib/email'
import { getPublicOrigin } from '@/lib/http'
import { puedeGestionarInteresado } from '@/lib/interesados/access'
import { hayCuentaCobroCentral } from '@/lib/mercadopago/org-account'
import { createClient } from '@/lib/supabase/server'
import { saldoInscripcion, textoBecadoPor } from '@/lib/eventos/saldo'

const ESTADOS_CONTACTO = ['no_contactado', 'confirmado', 'cancelado'] as const
const MEDIOS_CONTACTO = ['telefono', 'email', 'whatsapp', 'personal', 'otro'] as const

type EstadoContacto = (typeof ESTADOS_CONTACTO)[number]

type Body = {
  estado_contacto?: string
  medio_contacto?: string | null
  notas_seguimiento?: string | null
  /** Fuerza el reenvío del mail aunque el interesado ya estuviera confirmado. */
  reenviar?: boolean
  /** Card #118: beca de inscripción de la persona, en pesos. */
  beca_inscripcion?: number | string | null
  becado_por?: string | null
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  let body: Body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Formato inválido.' }, { status: 400 })
  }

  const estado = body.estado_contacto
  if (typeof estado !== 'string' || !ESTADOS_CONTACTO.includes(estado as EstadoContacto)) {
    return NextResponse.json({ error: 'Estado de contacto inválido.' }, { status: 400 })
  }
  const medio = body.medio_contacto?.trim() || null
  if (medio && !MEDIOS_CONTACTO.includes(medio as (typeof MEDIOS_CONTACTO)[number])) {
    return NextResponse.json({ error: 'Medio de contacto inválido.' }, { status: 400 })
  }
  const notas = body.notas_seguimiento?.trim() || null
  let becaInscripcion: number | undefined
  if (body.beca_inscripcion !== undefined) {
    const n = body.beca_inscripcion === null || body.beca_inscripcion === '' ? 0 : Number(body.beca_inscripcion)
    if (!Number.isFinite(n) || n < 0) {
      return NextResponse.json({ error: 'La beca de inscripción tiene que ser un monto mayor o igual a 0.' }, { status: 400 })
    }
    becaInscripcion = Math.round(n * 100) / 100
  }

  const [supabase, ctx] = await Promise.all([createClient(), getUserContext()])
  if (!ctx) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 })

  const { data: participante } = await supabase
    .from('evento_participantes')
    .select(`
      id, evento_id, estado_contacto, estado_participacion, valor_inscripcion, beca_inscripcion,
      persona:personas!persona_id(id, nombre, email),
      evento:eventos!evento_id(
        id, nombre, fecha_inicio, fecha_fin, precio, beca_inscripcion_total, ciudad, provincia_evento,
        casa_retiro:casas_retiro!casa_retiro_id(nombre)
      )
    `)
    .eq('id', id)
    .maybeSingle()

  if (!participante) {
    return NextResponse.json({ error: 'No se encontró el interesado.' }, { status: 404 })
  }

  const puede = await puedeGestionarInteresado(supabase, ctx, participante.evento_id as string)
  if (!puede) {
    return NextResponse.json({ error: 'No tenés permiso para gestionar este interesado.' }, { status: 403 })
  }

  const estadoPrevio = (participante.estado_contacto as string) ?? 'no_contactado'
  const contactado = estado !== 'no_contactado'

  const { error: updateError } = await supabase
    .from('evento_participantes')
    .update({
      estado_contacto: estado,
      medio_contacto: medio,
      notas_seguimiento: notas,
      // Mismo criterio que tenía la UI: volver a "no contactado" borra la marca.
      fecha_contacto: contactado ? new Date().toISOString() : null,
      contactado_por: contactado ? ctx.persona_id ?? null : null,
      ...(becaInscripcion !== undefined ? { beca_inscripcion: becaInscripcion } : {}),
      ...('becado_por' in body ? { becado_por: textoBecadoPor(body.becado_por) } : {}),
    })
    .eq('id', id)

  if (updateError) {
    return NextResponse.json({ error: 'No se pudo guardar el seguimiento.' }, { status: 400 })
  }

  // El mail sale solo al confirmar (transición) o cuando se pide el reenvío
  // explícito desde el listado. `estado_participacion` no se toca: el pase a
  // 'inscripto' lo hace el webhook de Mercado Pago cuando se acredita el pago.
  const debeEnviar = estado === 'confirmado' && (estadoPrevio !== 'confirmado' || body.reenviar === true)
  if (!debeEnviar) {
    return NextResponse.json({ ok: true, emailEnviado: false })
  }

  const persona = participante.persona as unknown as { id: string; nombre: string; email: string | null } | null
  const evento = participante.evento as unknown as {
    id: string
    nombre: string
    fecha_inicio: string | null
    fecha_fin: string | null
    precio: number | null
    beca_inscripcion_total: boolean | null
    ciudad: string | null
    provincia_evento: string | null
    casa_retiro: { nombre: string } | null
  } | null

  if (!persona?.email) {
    return NextResponse.json({
      ok: true,
      emailEnviado: false,
      motivo: 'la persona no tiene email cargado',
    })
  }

  // Card #118: lo que le toca pagar con su beca. 0 = gratuito o becado: el
  // link sirve para completar los datos y queda inscripto sin pagar.
  const saldo = evento
    ? saldoInscripcion(evento, {
        valor_inscripcion: participante.valor_inscripcion as number | null,
        beca_inscripcion: becaInscripcion ?? (participante.beca_inscripcion as number | null),
      })
    : null
  const monto = saldo ?? 0
  let pagoUrl: string | undefined
  let motivo: string | undefined

  if (saldo == null) {
    motivo = 'el retiro no tiene valor de inscripción cargado'
  } else if (saldo === 0) {
    pagoUrl = `${getPublicOrigin(request)}/pago/${id}`
  } else if (!(await hayCuentaCobroCentral())) {
    motivo = 'falta conectar Mercado Pago en la organización EQT'
  } else {
    pagoUrl = `${getPublicOrigin(request)}/pago/${id}`
  }

  const lugar = [evento?.casa_retiro?.nombre, evento?.ciudad, evento?.provincia_evento].filter(Boolean).join(', ')

  const resultado = await sendTemplateEmail(
    templates.interesConfirmado,
    {
      nombre: persona.nombre,
      evento: evento?.nombre ?? 'la convivencia',
      fechaInicio: evento?.fecha_inicio ?? null,
      fechaFin: evento?.fecha_fin ?? null,
      lugar: lugar || null,
      monto: monto > 0 ? monto : null,
      pagoUrl,
      sinCosto: saldo === 0,
    },
    {
      to: persona.email,
      // Incluye el timestamp para que un reenvío no quede deduplicado en Resend.
      idempotencyKey: `interes-confirmado-${id}-${Date.now()}`,
    }
  )

  if (!resultado.ok) {
    // El seguimiento ya quedó guardado: no se revierte por un fallo de envío.
    return NextResponse.json({ ok: true, emailEnviado: false, motivo: 'falló el envío del correo' })
  }
  if (resultado.skipped) {
    return NextResponse.json({ ok: true, emailEnviado: false, motivo: 'el envío de correos está deshabilitado' })
  }

  await supabase
    .from('evento_participantes')
    .update({ pago_link_enviado_en: new Date().toISOString() })
    .eq('id', id)

  return NextResponse.json({
    ok: true,
    emailEnviado: true,
    conLinkDePago: !!pagoUrl,
    email: persona.email,
    motivo,
  })
}
