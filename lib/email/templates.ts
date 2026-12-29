import { formatMonto } from '@/lib/eventos/cierre'
import { formatDateAR } from '@/lib/utils'

import { block, escapeHtml, type EmailBlock } from './render'
import { defineTemplate } from './template'

/**
 * Catálogo de plantillas de la plataforma.
 *
 * Para agregar una: exportá un `defineTemplate<Props>({ subject, blocks })` acá
 * y usala con `sendTemplateEmail(templates.miPlantilla, props, { to })`.
 * Nada más hay que tocar.
 */

// ─── Genérica ─────────────────────────────────────────────────────────────────

export type EmailGenericoProps = {
  titulo: string
  asunto?: string
  parrafos: string[]
  datos?: { label: string; value: string }[]
  cta?: { label: string; url: string }
  nota?: string
}

export const generico = defineTemplate<EmailGenericoProps>({
  subject: p => p.asunto ?? p.titulo,
  preheader: p => p.parrafos[0] ?? p.titulo,
  blocks: p => {
    const blocks: EmailBlock[] = [block.heading(p.titulo)]
    for (const texto of p.parrafos) blocks.push(block.paragraph(texto))
    if (p.datos?.length) blocks.push(block.facts(p.datos))
    if (p.cta) blocks.push(block.button(p.cta.label, p.cta.url))
    if (p.nota) blocks.push(block.note(p.nota))
    return blocks
  },
})

// ─── Acceso a la plataforma ───────────────────────────────────────────────────

export type AccesoCreadoProps = {
  nombre: string
  nombreUsuario: string
  passwordTemporal?: string
  loginUrl: string
}

export const accesoCreado = defineTemplate<AccesoCreadoProps>({
  subject: () => 'Tu acceso a la plataforma de la Comunidad CcD',
  preheader: p => `Usuario: ${p.nombreUsuario}`,
  tags: () => ({ categoria: 'acceso' }),
  blocks: p => {
    const blocks: EmailBlock[] = [
      block.heading(`¡Hola, ${p.nombre}!`),
      block.paragraph('Ya podés ingresar a la plataforma de la Comunidad CcD con estos datos:'),
      block.facts([
        { label: 'Usuario', value: p.nombreUsuario },
        ...(p.passwordTemporal ? [{ label: 'Contraseña temporal', value: p.passwordTemporal }] : []),
      ]),
      block.button('Ingresar a la plataforma', p.loginUrl),
    ]
    if (p.passwordTemporal) {
      blocks.push(block.note('Por seguridad, cambiá la contraseña temporal la primera vez que ingreses.'))
    }
    return blocks
  },
})

export type CredencialesCecistaProps = {
  nombre: string
  nombreUsuario: string
  loginUrl: string
  /** `/auth/forgot-password`, por si la contraseña inicial no funciona. */
  recuperarUrl: string
}

/**
 * Aviso masivo a los cecistas importados (054/097): su login ya existe con
 * contraseña inicial = usuario, y la plataforma les pide cambiarla al entrar
 * (`debe_cambiar_password`). Lo envía `scripts/enviar_credenciales_cecistas.mjs`.
 */
export const credencialesCecista = defineTemplate<CredencialesCecistaProps>({
  subject: () => 'Tu acceso a la plataforma de la Comunidad CcD',
  preheader: p => `Tu usuario es ${p.nombreUsuario}`,
  tags: () => ({ categoria: 'acceso' }),
  blocks: p => [
    block.heading(`¡Hola, ${p.nombre}!`),
    block.paragraph(
      'La Comunidad CcD tiene una plataforma nueva y ya tenés tu cuenta creada. Desde ahí vas a poder ver y completar tus datos y anotarte a convivencias y retiros.'
    ),
    block.facts([
      { label: 'Usuario', value: p.nombreUsuario },
      { label: 'Contraseña inicial', value: 'la misma que tu usuario' },
    ]),
    block.button('Ingresar a la plataforma', p.loginUrl),
    block.paragraph(
      'La primera vez que ingreses, la plataforma te va a pedir que elijas una contraseña nueva (de al menos 8 caracteres). A partir de ahí vas a entrar siempre con tu usuario y esa contraseña nueva.'
    ),
    block.note(
      `Si no podés ingresar, usá "¿Olvidaste tu contraseña?" en ${p.recuperarUrl}: te llega un link a este correo para crear una nueva.`
    ),
  ],
})

export type RecuperarPasswordProps = {
  nombre: string
  nombreUsuario: string
  /** Link de un solo uso a `/auth/reset-password`. */
  resetUrl: string
  /** Validez del link, en minutos, para avisar al destinatario. */
  expiraEnMinutos?: number
}

export const recuperarPassword = defineTemplate<RecuperarPasswordProps>({
  subject: () => 'Restablecé tu contraseña — Comunidad CcD',
  preheader: () => 'Link para crear una nueva contraseña de tu cuenta.',
  tags: () => ({ categoria: 'recuperacion' }),
  blocks: p => [
    block.heading(`Hola, ${p.nombre}`),
    block.paragraph(
      'Recibimos un pedido para restablecer la contraseña de tu cuenta en la plataforma de la Comunidad CcD.'
    ),
    block.facts([{ label: 'Usuario', value: p.nombreUsuario }]),
    block.button('Crear una nueva contraseña', p.resetUrl),
    block.note(
      `El link es de un solo uso y vence ${
        p.expiraEnMinutos ? `en ${p.expiraEnMinutos} minutos` : 'en poco tiempo'
      }. Si no pediste este cambio, ignorá este correo: tu contraseña actual sigue funcionando.`
    ),
  ],
})

export type AccesoParticipanteProps = {
  nombre: string
  evento: string
  nombreUsuario: string
  /** Link de un solo uso a `/auth/reset-password` para elegir la contraseña. */
  crearPasswordUrl: string
  /** `/auth/forgot-password`, por si el link directo ya venció. */
  pedirNuevoLinkUrl: string
  expiraEnMinutos?: number
}

/** Cuenta creada automáticamente al darle el presente en su primera convivencia. */
export const accesoParticipante = defineTemplate<AccesoParticipanteProps>({
  subject: () => 'Bienvenido a la plataforma de la Comunidad CcD',
  preheader: p => `Tu usuario es ${p.nombreUsuario}`,
  tags: () => ({ categoria: 'acceso' }),
  blocks: p => [
    block.heading(`¡Hola, ${p.nombre}!`),
    block.paragraph(
      `Gracias por ser parte de ${p.evento}. Te creamos una cuenta en la plataforma de la Comunidad CcD para que puedas ver los próximos retiros y anotarte más rápido la próxima vez.`
    ),
    block.facts([{ label: 'Usuario', value: p.nombreUsuario }]),
    block.button('Crear mi contraseña', p.crearPasswordUrl),
    block.note(
      `El botón vence ${
        p.expiraEnMinutos ? `en ${p.expiraEnMinutos} minutos` : 'en poco tiempo'
      }. Si ya venció, pedí uno nuevo en ${p.pedirNuevoLinkUrl} ingresando tu usuario.`
    ),
  ],
})

// ─── Inscripciones ────────────────────────────────────────────────────────────

export type InscripcionProps = {
  nombre: string
  evento: string
  fechaInicio?: string | null
  fechaFin?: string | null
  lugar?: string | null
  detalleUrl?: string
  /** Estado de la inscripción para ajustar el mensaje. */
  estado?: 'confirmado' | 'pendiente' | 'lista_espera'
}

function datosEvento(p: InscripcionProps) {
  const datos = [{ label: 'Retiro', value: p.evento }]
  if (p.fechaInicio) {
    const rango =
      p.fechaFin && p.fechaFin !== p.fechaInicio
        ? `${formatDateAR(p.fechaInicio)} al ${formatDateAR(p.fechaFin)}`
        : formatDateAR(p.fechaInicio)
    datos.push({ label: 'Fecha', value: rango })
  }
  if (p.lugar) datos.push({ label: 'Lugar', value: p.lugar })
  return datos
}

export const inscripcionRegistrada = defineTemplate<InscripcionProps>({
  subject: p =>
    p.estado === 'lista_espera'
      ? `Estás en lista de espera: ${p.evento}`
      : p.estado === 'pendiente'
        ? `Recibimos tu inscripción a ${p.evento}`
        : `Inscripción confirmada: ${p.evento}`,
  preheader: p => p.evento,
  tags: p => ({ categoria: 'inscripcion', estado: p.estado ?? 'confirmado' }),
  blocks: p => {
    const mensaje =
      p.estado === 'lista_espera'
        ? 'Quedaste en lista de espera. Te avisamos apenas se libere un lugar.'
        : p.estado === 'pendiente'
          ? 'Recibimos tu inscripción. Te confirmamos el lugar en los próximos días.'
          : 'Tu inscripción quedó confirmada. ¡Te esperamos!'

    const blocks: EmailBlock[] = [
      block.heading(`¡Hola, ${p.nombre}!`),
      block.paragraph(mensaje),
      block.facts(datosEvento(p)),
    ]
    if (p.detalleUrl) blocks.push(block.button('Ver detalle del retiro', p.detalleUrl))
    return blocks
  },
})

export type InteresConfirmadoProps = {
  nombre: string
  evento: string
  fechaInicio?: string | null
  fechaFin?: string | null
  lugar?: string | null
  /** Precio de la inscripción. Solo se muestra si además hay `pagoUrl`. */
  monto?: number | null
  /**
   * Link al stepper público `/pago/[evento_participante_id]`. Si no viene
   * (evento sin precio, o EQT sin Mercado Pago conectado) el mail sale igual
   * como confirmación, pero sin botón de pago.
   */
  pagoUrl?: string
  /** Card #118: no paga inscripción (gratuito o becado); el link solo completa datos. */
  sinCosto?: boolean
}

/** Aviso a los centralizadores después del alta de un interesado en su retiro. */
export const nuevoInteresado = defineTemplate<{
  nombre: string
  evento: string
  email?: string | null
  telefono?: string | null
  seguimientoUrl: string
}>({
  subject: p => `Nuevo interesado — ${p.evento}`,
  tags: () => ({ categoria: 'interes', notificacion: 'nuevo_interesado' }),
  blocks: p => [
    block.heading('Nuevo interesado en el retiro'),
    block.paragraph(`${p.nombre} se registró como interesado en ${p.evento}.`),
    block.facts([
      { label: 'Nombre', value: p.nombre },
      ...(p.email ? [{ label: 'Email', value: p.email }] : []),
      ...(p.telefono ? [{ label: 'Teléfono', value: p.telefono }] : []),
    ]),
    block.button('Ver interesados del retiro', p.seguimientoUrl),
    block.paragraph('Bendiciones!'),
  ],
})

/**
 * Lo manda un centralizador desde /interesados al pasar el interesado a
 * "Confirmado": es la invitación a completar la inscripción y pagarla.
 */
export const interesConfirmado = defineTemplate<InteresConfirmadoProps>({
  subject: p =>
    p.pagoUrl ? `Estás a un paso de inscribirte a ${p.evento} - Completá tu inscripción` : `Confirmamos tu lugar en ${p.evento}`,
  preheader: p => (p.pagoUrl ? (p.sinCosto ? 'Completá tus datos para confirmar tu inscripción.' : 'Completá tus datos y aboná la inscripción.') : p.evento),
  tags: p => ({ categoria: 'interes', estado: p.pagoUrl ? 'con_pago' : 'sin_pago' }),
  blocks: p => {
    const datos = datosEvento({ nombre: p.nombre, evento: p.evento, fechaInicio: p.fechaInicio, fechaFin: p.fechaFin, lugar: p.lugar })
    if (p.pagoUrl && p.monto != null && p.monto > 0) {
      datos.push({ label: 'Inscripción', value: `$ ${formatMonto(p.monto)}` })
    }

    const blocks: EmailBlock[] = [
      block.heading(p.pagoUrl ? 'Reservá tu lugar, inscribiéndote' : '¡Confirmamos tu lugar!'),
      block.paragraph(
        p.pagoUrl && p.sinCosto
          ? `¡Hola, ${p.nombre}! Nos alegra muchísimo que quieras participar de ${p.evento}. Tu inscripción no tiene costo: entrá al link de acá abajo y completá tus datos para confirmarla.`
          : p.pagoUrl
          ? `¡Hola, ${p.nombre}! Nos alegra muchísimo que quieras participar de ${p.evento}. Para completar tu inscripción, entrá al link de acá abajo: vas a poder terminar de cargar tus datos y abonar la inscripción.`
          : `¡Hola, ${p.nombre}! Nos alegra muchísimo que quieras participar de ${p.evento}. Confirmamos tu lugar y un centralizador se va a comunicar con vos con los últimos detalles.`
      ),
      block.facts(datos),
    ]

    if (p.pagoUrl) {
      blocks.push(block.button('Completar mi inscripción', p.pagoUrl))
      blocks.push(
        block.note(
          p.sinCosto
            ? 'Tu lugar queda reservado cuando completás tus datos. Si tenés cualquier dificultad con el link, respondé este correo y te ayudamos.'
            : 'Tu lugar queda reservado cuando se acredita el pago. Si tenés cualquier dificultad con el link, respondé este correo y te ayudamos.'
        )
      )
    }

    return blocks
  },
})

export const recordatorioEvento = defineTemplate<InscripcionProps & { diasRestantes?: number }>({
  subject: p => `Recordatorio: ${p.evento}`,
  preheader: p => (p.fechaInicio ? `Comienza el ${formatDateAR(p.fechaInicio)}` : p.evento),
  tags: () => ({ categoria: 'recordatorio' }),
  blocks: p => {
    const cuando =
      typeof p.diasRestantes === 'number'
        ? p.diasRestantes === 0
          ? 'Es hoy.'
          : p.diasRestantes === 1
            ? 'Es mañana.'
            : `Faltan ${p.diasRestantes} días.`
        : ''

    const blocks: EmailBlock[] = [
      block.heading(`¡Hola, ${p.nombre}!`),
      block.paragraph(`Te recordamos tu participación en ${p.evento}. ${cuando}`.trim()),
      block.facts(datosEvento(p)),
    ]
    if (p.detalleUrl) blocks.push(block.button('Ver detalle del retiro', p.detalleUrl))
    return blocks
  },
})

// ─── Equipo del evento ────────────────────────────────────────────────────────

export type RolEquipoAviso = 'coordinador' | 'asesor' | 'centralizador'

const ROL_EQUIPO_LABEL: Record<RolEquipoAviso, string> = {
  coordinador: 'Coordinador/a',
  asesor: 'Asesor/a',
  centralizador: 'Centralizador/a',
}

export type AsignacionEquipoProps = InscripcionProps & {
  rol: RolEquipoAviso
  eventoUrl: string
}

/**
 * Aviso a quien asignan al equipo de un retiro (card #21):
 *   - Coordinador y asesor: cuando el Equipo Timón los asigna y el retiro pasa
 *     a Datos para Noticias, o si después los cambian.
 *   - Centralizador: al enviarse los Datos para Noticias, o si después lo
 *     cambian desde la aprobación final, Editar evento o Gestión.
 */
export const asignacionEquipo = defineTemplate<AsignacionEquipoProps>({
  subject: p => `Fuiste designado/a ${ROL_EQUIPO_LABEL[p.rol]} de ${p.evento}`,
  preheader: p => `${ROL_EQUIPO_LABEL[p.rol]} — ${p.evento}`,
  tags: p => ({ categoria: 'asignacion_equipo', rol: p.rol }),
  blocks: p => [
    block.heading(`¡Hola, ${p.nombre}!`),
    block.paragraph(
      `Te contamos que fuiste designado/a ${ROL_EQUIPO_LABEL[p.rol]} de ${p.evento}. Desde la plataforma vas a poder ver el retiro y todo lo que necesitás para acompañarlo: también te aparece en tu pantalla de inicio.`
    ),
    block.facts([{ label: 'Rol', value: ROL_EQUIPO_LABEL[p.rol] }, ...datosEvento(p)]),
    block.button('Ver el retiro', p.eventoUrl),
    block.note('Si creés que hay un error en esta designación, avisale al Equipo Timón.'),
  ],
})

// ─── Pagos ────────────────────────────────────────────────────────────────────

export type PagoProps = {
  nombre: string
  evento: string
  monto: number
  moneda?: string
  medioPago?: string
  fechaPago?: string | null
  motivo?: string
  detalleUrl?: string
  /**
   * Content-ID del QR de inscripción adjunto al correo (ver `lib/inscripciones/qr.ts`).
   * Si viene, el pago confirmado muestra el QR de ingreso en el cuerpo.
   */
  qrCid?: string
}

/**
 * QR de ingreso embebido: el adjunto viaja inline con `contentId`, así los
 * clientes que muestran imágenes lo dibujan acá y los que no, igual lo reciben
 * como archivo (por eso el texto alternativo y la nota).
 */
function bloquesQrIngreso(cid: string): EmailBlock[] {
  return [
    block.divider(),
    block.heading('Tu QR de ingreso'),
    block.paragraph('Presentá este código al llegar al retiro para registrar tu asistencia.'),
    block.raw(
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px;">
        <tr><td align="center">
          <img src="cid:${escapeHtml(cid)}" alt="QR de inscripción" width="220" height="220" style="display:block;width:220px;height:220px;border:1px solid #e4e4e7;border-radius:10px;background:#ffffff;padding:10px;" />
        </td></tr>
      </table>`,
      'Tu QR de ingreso va adjunto a este correo como imagen (qr-inscripcion.png).'
    ),
    block.note(
      'Si tu correo no muestra la imagen, el mismo QR va adjunto como archivo (qr-inscripcion.png). También podés verlo y descargarlo desde la plataforma, en Inscripciones.'
    ),
  ]
}

export const pagoConfirmado = defineTemplate<PagoProps>({
  subject: () => 'Pago de Inscripción confirmado.',
  preheader: p => `${p.moneda ?? '$'} ${formatMonto(p.monto)}`,
  tags: () => ({ categoria: 'pago', estado: 'confirmado' }),
  blocks: p => {
    const blocks: EmailBlock[] = [
      block.heading('Confirmamos tu pago'),
      block.paragraph(`¡Hola, ${p.nombre}! Registramos el pago de la inscripción para ${p.evento}.`),
      block.facts([
        { label: 'Monto', value: `${p.moneda ?? '$'} ${formatMonto(p.monto)}` },
        ...(p.medioPago ? [{ label: 'Medio de pago', value: p.medioPago }] : []),
        ...(p.fechaPago ? [{ label: 'Fecha', value: formatDateAR(p.fechaPago) }] : []),
      ]),
    ]
    if (p.qrCid) blocks.push(...bloquesQrIngreso(p.qrCid))
    if (p.detalleUrl) blocks.push(block.button('Ver mi inscripción', p.detalleUrl))
    return blocks
  },
})

export const pagoRechazado = defineTemplate<PagoProps>({
  subject: p => `No pudimos validar tu pago — ${p.evento}`,
  preheader: p => p.motivo ?? 'Revisá los datos del comprobante',
  tags: () => ({ categoria: 'pago', estado: 'rechazado' }),
  blocks: p => {
    const blocks: EmailBlock[] = [
      block.heading('No pudimos validar tu pago'),
      block.paragraph(`¡Hola, ${p.nombre}! Revisamos el comprobante que enviaste para ${p.evento} y no pudimos confirmarlo.`),
      block.facts([
        { label: 'Monto informado', value: `${p.moneda ?? '$'} ${formatMonto(p.monto)}` },
        ...(p.medioPago ? [{ label: 'Medio de pago', value: p.medioPago }] : []),
      ]),
    ]
    if (p.motivo) blocks.push(block.note(`Motivo: ${p.motivo}`))
    if (p.detalleUrl) blocks.push(block.button('Cargar nuevamente el comprobante', p.detalleUrl))
    return blocks
  },
})

export type BajaRetiroProps = {
  nombre: string
  evento: string
  /** Cómo se devuelve la inscripción: automática por MP, a mano (transferencia) o nada que devolver. */
  devolucion: { tipo: 'mercadopago'; monto: number } | { tipo: 'manual' } | null
}

/** Aviso a quien dan de baja de un retiro (card #104). */
export const bajaRetiro = defineTemplate<BajaRetiroProps>({
  subject: p => `Baja de tu inscripción — ${p.evento}`,
  preheader: p =>
    p.devolucion?.tipo === 'mercadopago' ? 'Te devolvimos la inscripción por Mercado Pago' : `Ya no figurás en ${p.evento}`,
  tags: p => ({ categoria: 'inscripcion', estado: 'baja', devolucion: p.devolucion?.tipo ?? 'ninguna' }),
  blocks: p => {
    const blocks: EmailBlock[] = [
      block.heading(`¡Hola, ${p.nombre}!`),
      block.paragraph(`Te contamos que se dio de baja tu inscripción a ${p.evento}.`),
    ]
    if (p.devolucion?.tipo === 'mercadopago') {
      blocks.push(
        block.facts([
          { label: 'Devolución', value: `$ ${formatMonto(p.devolucion.monto)}` },
          { label: 'Medio', value: 'Mercado Pago' },
        ]),
        block.note('Mercado Pago acredita la devolución en el mismo medio con el que pagaste. Puede demorar unos días según tu banco o tarjeta.'),
      )
    } else if (p.devolucion?.tipo === 'manual') {
      blocks.push(block.paragraph('Por la devolución de lo que abonaste por transferencia, el equipo del retiro se va a poner en contacto con vos.'))
    }
    blocks.push(block.note('Si creés que es un error, respondé a este correo o comunicate con el equipo del retiro.'))
    return blocks
  },
})

// ─── Eventos ──────────────────────────────────────────────────────────────────

export const eventoCambioEstado = defineTemplate<{ evento: string; detalleUrl: string }>({
  subject: p => `Novedad sobre Retiro ${p.evento}`,
  tags: () => ({ categoria: 'evento', notificacion: 'cambio_estado' }),
  blocks: p => [
    block.paragraph(`Novedades en el retiro ${p.evento}.`),
    block.raw(
      `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Puede acceder a las mismas, haciendo clic en <a href="${escapeHtml(p.detalleUrl)}">${escapeHtml(p.detalleUrl)}</a>.</p>`,
      `Puede acceder a las mismas, haciendo clic en ${p.detalleUrl}`,
    ),
    block.paragraph('Bendiciones!'),
  ],
})

export type EventoEstadoProps = {
  evento: string
  organizacion?: string | null
  fechaInicio?: string | null
  lugar?: string | null
  detalleUrl?: string
  /** Comentario del Equipo Timón / responsable (motivo de la decisión). */
  comentario?: string | null
}

export const eventoAprobado = defineTemplate<EventoEstadoProps>({
  subject: p => `Retiro aprobado: ${p.evento}`,
  tags: () => ({ categoria: 'evento', estado: 'aprobado' }),
  blocks: p => {
    const blocks: EmailBlock[] = [
      block.heading('El retiro fue aprobado'),
      block.paragraph(`${p.evento} ya está aprobado y puede avanzar a publicación.`),
      block.facts([
        ...(p.organizacion ? [{ label: 'Organización', value: p.organizacion }] : []),
        ...(p.fechaInicio ? [{ label: 'Fecha', value: formatDateAR(p.fechaInicio) }] : []),
        ...(p.lugar ? [{ label: 'Lugar', value: p.lugar }] : []),
      ]),
    ]
    if (p.comentario) blocks.push(block.note(p.comentario))
    if (p.detalleUrl) blocks.push(block.button('Ver retiro', p.detalleUrl))
    return blocks
  },
})

export const eventoSuspendido = defineTemplate<EventoEstadoProps>({
  subject: p => `Retiro suspendido: ${p.evento}`,
  tags: () => ({ categoria: 'evento', estado: 'suspendido' }),
  blocks: p => {
    const blocks: EmailBlock[] = [
      block.heading('El retiro fue suspendido'),
      block.paragraph(`Te informamos que ${p.evento} quedó suspendido.`),
      block.facts([
        ...(p.organizacion ? [{ label: 'Organización', value: p.organizacion }] : []),
        ...(p.fechaInicio ? [{ label: 'Fecha prevista', value: formatDateAR(p.fechaInicio) }] : []),
      ]),
    ]
    if (p.comentario) blocks.push(block.note(`Motivo: ${p.comentario}`))
    if (p.detalleUrl) blocks.push(block.button('Ver retiro', p.detalleUrl))
    return blocks
  },
})

// ─── Registro ─────────────────────────────────────────────────────────────────

export const templates = {
  generico,
  accesoCreado,
  credencialesCecista,
  accesoParticipante,
  recuperarPassword,
  inscripcionRegistrada,
  interesConfirmado,
  nuevoInteresado,
  asignacionEquipo,
  recordatorioEvento,
  pagoConfirmado,
  pagoRechazado,
  bajaRetiro,
  eventoAprobado,
  eventoCambioEstado,
  eventoSuspendido,
} as const

export type TemplateName = keyof typeof templates
