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

/** Solo un retiro corto interno puede prescindir de la inscripción. */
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
