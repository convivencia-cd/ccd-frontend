// Tipos y orden de "Mis retiros" (Panel de Inicio). Sin dependencias de
// servidor: lo usan el loader y el componente cliente.
import { ESTADO_LABEL } from './calendario-shared'

export type MiRetiro = {
  id: string
  nombre: string
  tipo: string
  /** Estado del retiro (eventos.estado). */
  estado: string
  fechaInicio: string | null
  fechaFin: string | null
  lugar: string | null
  /** Rol(es) del usuario y, si es convivente, el estado de su inscripción. */
  participacion: string
  href: string | null
}

/** Orden de los grupos: primero lo vigente, al final lo que ya terminó. */
export const ORDEN_ESTADOS = [
  'en_curso',
  'publicado',
  'aprobado',
  'pendiente_aprobacion_final',
  'pendiente_datos_noticias',
  'discernimiento_eqt',
  'discernimiento_confra',
  'solicitud',
  'suspendido',
  'finalizado',
  'cerrado',
  'cancelado',
]

export const ESTADOS_TERMINADOS = ['finalizado', 'cerrado', 'cancelado']

export function labelEstadoRetiro(estado: string): string {
  return estado === 'cancelado' ? 'Cancelado' : ESTADO_LABEL[estado] ?? estado
}
