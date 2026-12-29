// Particularidades de los retiros cortos (card #118). Un retiro corto es un
// evento con tipo 'retiro': usa el mismo circuito que una convivencia.

export type Audiencia = 'cerrado' | 'abierto'

/** En la base se guarda 'cerrado'; para los retiros cortos se muestra "Interno". */
export const AUDIENCIA_RETIRO_LABEL: Record<Audiencia, string> = {
  cerrado: 'Interno (solo cecistas)',
  abierto: 'Abierto (cecistas y público en general)',
}

export const MAX_NOMBRE_RETIRO = 150

export const esRetiroCorto = (tipo: string | null | undefined) => tipo === 'retiro'

/** El nombre sugerido se puede cambiar al solicitar solo en retiros cortos y talleres. */
export const permiteNombrePropio = (tipo: string | null | undefined) =>
  tipo === 'retiro' || tipo === 'taller'

/** Audiencia inicial según el alcance del tipo. Mixto equivale a abierto. */
export const audienciaSugerida = (alcance: string | null | undefined): Audiencia =>
  alcance === 'abierto' || alcance === 'mixto' ? 'abierto' : 'cerrado'

/**
 * Retiro corto interno: solo lo ven los cecistas (usuarios internos), nunca la
 * web pública ni las cuentas de Participante. Misma regla que la RLS de 108.
 */
export const esSoloCecistas = (ev: { tipo?: string | null; audiencia?: string | null }) =>
  esRetiroCorto(ev.tipo) && ev.audiencia === 'cerrado'

/**
 * Filtro PostgREST (`.or(...)`) que deja afuera los retiros cortos internos.
 * Equivale a `tipo IS DISTINCT FROM 'retiro' OR audiencia IS DISTINCT FROM 'cerrado'`.
 */
export const FILTRO_VISIBLE_PUBLICO =
  'tipo.is.null,tipo.neq.retiro,audiencia.is.null,audiencia.neq.cerrado'

/** Solo un retiro corto interno puede prescindir de la inscripción. */
/**
 * Un retiro corto no puede salir aprobado del discernimiento del Equipo Timón
 * ni publicarse en la aprobación final (card #132) sin coordinador y asesor
 * asignados: si falta cualquiera de los dos, no avanza. Rechazar, suspender o
 * devolver sí se puede. Devuelve lo que falta, vacío si está todo.
 */
export function faltantesAprobacionEqt(ev: {
  tipo: string | null | undefined
  coordinador_asignado_id?: unknown
  asesor_asignado_id?: unknown
}): string[] {
  if (!esRetiroCorto(ev.tipo)) return []
  const falta = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '')
  return [
    ...(falta(ev.coordinador_asignado_id) ? ['coordinador'] : []),
    ...(falta(ev.asesor_asignado_id) ? ['asesor'] : []),
  ]
}

export const mensajeFaltantesAprobacionEqt = (faltan: string[], verbo: 'aprobar' | 'publicar' = 'aprobar') =>
  `Para ${verbo} un retiro corto hay que asignar ${faltan.join(' y ')}.`

export const requiereInscripcionEfectivo = (
  tipo: string | null | undefined,
  audiencia: unknown,
  valor: unknown,
): boolean => !(esRetiroCorto(tipo) && audiencia === 'cerrado' && valor === false)

type Entrada = {
  nombre?: unknown
  audiencia?: unknown
  requiere_inscripcion?: unknown
  cupo_maximo?: unknown
}

type Campos = {
  nombre?: string
  audiencia?: Audiencia
  requiere_inscripcion?: boolean
  cupo_maximo?: number
}

/**
 * Valida los campos propios de la solicitud. `tipo` es la categoría del tipo de
 * retiro, no lo que diga el cliente. Devuelve solo lo que hay que guardar: en
 * las convivencias no se toca nada, quedan los valores por defecto de siempre.
 */
export function normalizarSolicitudRetiro(
  tipo: string | null | undefined,
  datos: Entrada,
): { campos: Campos; error: null } | { campos: null; error: string } {
  const campos: Campos = {}

  if (permiteNombrePropio(tipo)) {
    const nombre = typeof datos.nombre === 'string' ? datos.nombre.trim() : ''
    if (!nombre) return { campos: null, error: 'Completá el nombre del retiro.' }
    if (nombre.length > MAX_NOMBRE_RETIRO) {
      return { campos: null, error: `El nombre del retiro no puede superar los ${MAX_NOMBRE_RETIRO} caracteres.` }
    }
    campos.nombre = nombre
  }

  if (esRetiroCorto(tipo)) {
    if (datos.audiencia !== 'cerrado' && datos.audiencia !== 'abierto') {
      return { campos: null, error: 'Indicá si el retiro es Interno o Abierto.' }
    }
    campos.audiencia = datos.audiencia
    campos.requiere_inscripcion = requiereInscripcionEfectivo(tipo, datos.audiencia, datos.requiere_inscripcion)

    const cupo = Number(datos.cupo_maximo)
    if (!Number.isInteger(cupo) || cupo < 1 || cupo > 10000) {
      return { campos: null, error: 'El cupo máximo debe ser un número entero mayor a 0.' }
    }
    campos.cupo_maximo = cupo
  }

  return { campos, error: null }
}
