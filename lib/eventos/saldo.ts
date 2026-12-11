// Saldo exigible de inscripción y de pensión (card #118, etapa 3).
//
// Un único cálculo para todo lo que cobra o muestra un monto: Mercado Pago,
// transferencia, la pantalla /pago/[id], el mail de confirmación del
// centralizador, el panel de becas y el informe económico.
//
// Dos niveles de beca:
//   - del retiro (lo habitual, la decide el EqT al aprobar): exime a todos de
//     la inscripción y/o la pensión → saldo 0;
//   - de la persona: un importe en pesos que se descuenta de su valor.
// El valor de cada concepto es el propio de la persona si se cargó, si no el
// general del retiro.

export type EventoSaldo = {
  precio?: number | string | null
  pension?: number | string | null
  beca_inscripcion_total?: boolean | null
  beca_pension_total?: boolean | null
}

export type ParticipanteSaldo = {
  valor_inscripcion?: number | string | null
  beca_inscripcion?: number | string | null
  valor_pension?: number | string | null
  beca_pension?: number | string | null
}

const num = (v: number | string | null | undefined): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const redondear = (n: number) => Math.round(n * 100) / 100

/** Valor de inscripción de la persona antes de becas; null = el retiro no lo tiene definido. */
export function valorInscripcion(evento: EventoSaldo, p: ParticipanteSaldo = {}): number | null {
  return num(p.valor_inscripcion) ?? num(evento.precio)
}

/** Valor de pensión de la persona antes de becas (0 si no está definido). */
export function valorPension(evento: EventoSaldo, p: ParticipanteSaldo = {}): number {
  return num(p.valor_pension) ?? num(evento.pension) ?? 0
}

/**
 * Lo que la persona tiene que pagar de inscripción.
 * null = sin definir: el retiro no tiene valor cargado y nadie lo becó. No es
 * "gratis": un valor vacío nunca inscribe a nadie sin pagar.
 */
export function saldoInscripcion(evento: EventoSaldo, p: ParticipanteSaldo = {}): number | null {
  if (evento.beca_inscripcion_total) return 0
  const valor = valorInscripcion(evento, p)
  if (valor == null) return null
  return redondear(Math.max(0, valor - (num(p.beca_inscripcion) ?? 0)))
}

/** Lo que la persona tiene que pagar de pensión (sin descontar pagos ya hechos). */
export function saldoPension(evento: EventoSaldo, p: ParticipanteSaldo = {}): number {
  if (evento.beca_pension_total) return 0
  return redondear(Math.max(0, valorPension(evento, p) - (num(p.beca_pension) ?? 0)))
}

/** Importe becado de inscripción (para el informe): lo que no paga por beca. */
export function becaInscripcionOtorgada(evento: EventoSaldo, p: ParticipanteSaldo = {}): number {
  const valor = valorInscripcion(evento, p) ?? 0
  if (evento.beca_inscripcion_total) return valor
  return redondear(Math.min(valor, num(p.beca_inscripcion) ?? 0))
}

/** Importe becado de pensión (para el informe). */
export function becaPensionOtorgada(evento: EventoSaldo, p: ParticipanteSaldo = {}): number {
  const valor = valorPension(evento, p)
  if (evento.beca_pension_total) return valor
  return redondear(Math.min(valor, num(p.beca_pension) ?? 0))
}

/** Texto corto para "Becado por" (o null si no hay). */
export function textoBecadoPor(v: unknown, max = 200): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}
