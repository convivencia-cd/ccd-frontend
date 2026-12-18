export const dynamic = 'force-dynamic'

import { AUDIENCIA_RETIRO_LABEL, esRetiroCorto } from '@/lib/eventos/retiro-corto'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { coordinadoresHabilitados } from '@/lib/eventos/coordinadores-tipo-evento'
import { getUserContext, canPerform } from '@/lib/auth/context'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ArrowLeft, Edit2, Calendar, MapPin, Users, Settings2, Wallet } from 'lucide-react'
import DiscernimientoPanel from './_components/approval-panel'
import DatosNoticiasPannel from './_components/datos-noticias-panel'
import AprobacionFinalPanel from './_components/aprobacion-final-panel'
import SuspenderEventoButton from './_components/suspender-evento-button'
import SolicitarSuspensionPanel from './_components/solicitar-suspension-panel'
import { PublicarButton } from './_components/publicar-button'
import { IniciarEventoButton } from './_components/iniciar-evento-button'
import { FinalizarEventoButton } from './_components/finalizar-evento-button'
import FlyerUploadPanel from './_components/flyer-upload-panel'
import { muestraFlyers } from '@/lib/eventos/flyers'
import CierrePanel from './_components/cierre-panel'
import { puedeGestionarInteresado } from '@/lib/interesados/access'
import { InteresadoCard, INTERESADO_SELECT } from '../../interesados/_components/interesado-card'
import {
  canEditarCierre,
  canVerCierre,
  canVerCarismas,
  canVerInformeCcd,
  canEditarInformesConfidenciales,
  canCerrarConvivencia,
  canSubirFotosCierre,
  esCentralizadorDeEvento,
  ROLES_CARISMAS,
  type PreguntaInforme,
} from '@/lib/eventos/cierre'
import { canVerInformeEconomico } from '@/lib/eventos/informe-economico'
import { canGestionarEvento, canTomarAsistencia, canVerEquipoRetiro } from '@/lib/eventos/equipo'
import { EquipoRetiroCard, type IntegranteEquipo } from './_components/equipo-retiro-card'
import { canExportarFichasInscripcion } from '@/lib/eventos/inscripcion-datos'
import { ExportarFichasButton } from './_components/exportar-fichas-button'
import { cargarCarismas, cargarInformeCcd } from '@/lib/eventos/informes-cierre'
import { cargarFotosCierre } from '@/lib/eventos/fotos-cierre'
import { formatDateAR } from '@/lib/utils'
import { dioPresente } from '@/lib/eventos/presente'

const estadoClases: Record<string, string> = {
  borrador: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  solicitud: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-400',
  discernimiento_confra: 'bg-orange-100 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400',
  discernimiento_eqt: 'bg-sky-100 text-sky-700 dark:bg-sky-900/20 dark:text-sky-400',
  pendiente_datos_noticias: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/20 dark:text-indigo-400',
  pendiente_aprobacion_final: 'bg-violet-100 text-violet-700 dark:bg-violet-900/20 dark:text-violet-400',
  aprobado: 'bg-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400',
  publicado: 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400',
  en_curso: 'bg-teal-100 text-teal-700 dark:bg-teal-900/20 dark:text-teal-400',
  rechazado: 'bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400',
  suspendido: 'bg-orange-200 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  finalizado: 'bg-purple-100 text-purple-700 dark:bg-purple-900/20 dark:text-purple-400',
  cerrado: 'bg-purple-200 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  cancelado: 'bg-red-200 text-red-800 dark:bg-red-900/40 dark:text-red-300',
}

const estadoLabel: Record<string, string> = {
  borrador: 'Borrador',
  solicitud: 'Pend. Disc. Confra/Delegado',
  discernimiento_confra: 'Pend. Disc. Equipo Timón',
  discernimiento_eqt: 'Disc. Equipo Timón',
  pendiente_datos_noticias: 'Pendiente Datos Noticias',
  pendiente_aprobacion_final: 'Pend. Aprobación Final EqT',
  aprobado: 'Aprobado',
  publicado: 'Publicado',
  en_curso: 'En Curso',
  rechazado: 'Rechazado',
  suspendido: 'Suspendido',
  finalizado: 'Finalizado',
  cerrado: 'Cerrado',
  cancelado: 'Cancelado',
}

const tipoLabel: Record<string, string> = {
  convivencia: 'Convivencia',
  retiro: 'Retiro corto',
  taller: 'Taller',
}

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground">{value}</p>
    </div>
  )
}

export default async function EventoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [supabase, ctx] = await Promise.all([createClient(), getUserContext()])

  const { data: evento } = await supabase
    .from('eventos')
    .select(`
      id, nombre, tipo, estado, fecha_inicio, fecha_fin,
      modalidad, descripcion, notas, cupo_maximo, audiencia, requiere_inscripcion,
      pension, precio,
      requiere_discernimiento_confra, requiere_discernimiento_eqt,
      coordinadores_propuestos, asesor_propuesto, asesor_voluntario, es_apv,
      beca_inscripcion_total, beca_pension_total, becado_por,
      ciudad, codigo_postal, diocesis, provincia_evento, pais_evento,
      notas_discernimiento, casa_retiro_id,
      coordinador_asignado_id, asesor_asignado_id,
      solicitado_por, aprobado_por, rechazado_por, publicado_por,
      disc_confra_por, disc_eqt_por,
      solicitud_suspension_por, suspendido_por,
      centralizador_1_persona_id, centralizador_1_nombre, centralizador_1_email, centralizador_1_telefono,
      centralizador_2_persona_id, centralizador_2_nombre, centralizador_2_email, centralizador_2_telefono,
      centralizador_3_persona_id, centralizador_3_nombre, centralizador_3_email, centralizador_3_telefono,
      manuales_stock, manuales_necesarios, manuales_solicitados,
      tipo_evento_id,
      fecha_cierre, cerrado_por,
      cierre_bolso_manuales_completo, cierre_manuales_saldo_final,
      cierre_manuales_recibidos_de, cierre_manuales_entrego_a, cierre_manuales_notas,
      flyer_horizontal_url, flyer_cuadrado_url,
      notas_noticias, notas_aprobacion_final,
      solicitud_suspension_notas, solicitud_suspension_fecha,
      solicitud_suspension_por_persona:personas!solicitud_suspension_por(id, nombre, apellido),
      suspendido_por_persona:personas!suspendido_por(id, nombre, apellido),
      fecha_suspension, notas_suspension,
      fecha_solicitud, fecha_aprobacion, fecha_rechazo, motivo_rechazo,
      fecha_publicacion,
      organizacion_id, fraternidad_id,
      disc_confra_estado, disc_confra_fecha, disc_confra_notas,
      disc_eqt_estado, disc_eqt_fecha, disc_eqt_notas,
      disc_confra_por_persona:personas!disc_confra_por(id, nombre, apellido),
      disc_eqt_por_persona:personas!disc_eqt_por(id, nombre, apellido),
      confraternidad:organizaciones!organizacion_id(id, nombre),
      fraternidad:organizaciones!fraternidad_id(id, nombre),
      casa_retiro:casas_retiro!casa_retiro_id(id, nombre, ciudad, provincia, link_maps),
      coordinador_asignado:personas!coordinador_asignado_id(id, nombre, apellido),
      asesor_asignado:personas!asesor_asignado_id(id, nombre, apellido),
      solicitado_por_persona:personas!solicitado_por(id, nombre, apellido),
      aprobado_por_persona:personas!aprobado_por(id, nombre, apellido),
      rechazado_por_persona:personas!rechazado_por(id, nombre, apellido),
      publicado_por_persona:personas!publicado_por(id, nombre, apellido)
    `)
    .eq('id', id)
    .single()

  if (!evento) notFound()

  const { data: fechasEjecucion } = await supabase
    .from('evento_fechas')
    .select('id, fecha_inicio, fecha_fin')
    .eq('evento_id', id)
    .order('fecha_inicio')

  const { data: cambiosHistorial } = await supabase
    .from('evento_cambios')
    .select('id, nivel_disc, campo, valor_anterior, valor_nuevo, fecha, modificado_por, modificado_por_persona:personas!modificado_por(nombre, apellido)')
    .eq('evento_id', id)
    .order('fecha', { ascending: true })

  const { data: casasRetiro } = await supabase
    .from('casas_retiro')
    .select('id, nombre, ciudad, provincia')
    .order('nombre')

  // Paginado: Supabase corta la respuesta por defecto en 1000 filas y hay más
  // personas activas que eso (el combo se cortaba en la letra L).
  const personasCecistas: { id: string; nombre: string; apellido: string; email: string | null; telefono: string | null }[] = []
  {
    const pageSize = 1000
    let from = 0
    while (true) {
      const { data: page } = await supabase
        .from('personas')
        .select('id, nombre, apellido, email, telefono')
        .eq('estado', 'activo')
        .order('apellido')
        .order('nombre')
        .range(from, from + pageSize - 1)
      if (!page || page.length === 0) break
      personasCecistas.push(...page)
      if (page.length < pageSize) break
      from += pageSize
    }
  }

  // Personas con un ministerio institucional dado actualmente asignado (para los
  // desplegables de "Coordinador/es" y "Asesor/es" en discernimiento).
  // asignaciones_ministerio con fecha_fin IS NULL = vigente.
  type PersonaRol = { id: string; nombre: string; apellido: string; apodo: string | null }
  async function personasConMinisterioActivo(nombreMinisterio: string): Promise<PersonaRol[]> {
    const { data: ministerio } = await supabase
      .from('ministerios')
      .select('id')
      .eq('nombre', nombreMinisterio)
      .maybeSingle()
    if (!ministerio) return []

    const { data: asignaciones } = await supabase
      .from('asignaciones_ministerio')
      .select('persona:personas!persona_id(id, nombre, apellido, apodo)')
      .eq('ministerio_id', ministerio.id)
      .eq('estado', 'activo')
      .is('fecha_fin', null)

    const seen = new Set<string>()
    return ((asignaciones ?? []) as unknown as { persona: PersonaRol | null }[])
      .map(a => a.persona)
      .filter((p): p is PersonaRol => {
        if (!p || seen.has(p.id)) return false
        seen.add(p.id)
        return true
      })
      .sort((a, b) => a.apellido.localeCompare(b.apellido) || a.nombre.localeCompare(b.nombre))
  }

  // Personas con el modo de participación Asesor vigente (incluye a los cecistas
  // sacerdotes/obispos/cardenales, que lo suman automáticamente).
  async function personasConModoAsesorActivo(): Promise<PersonaRol[]> {
    const { data } = await supabase
      .from('persona_modos')
      .select('persona:personas!persona_id(id, nombre, apellido, apodo, fecha_baja)')
      .eq('modo', 'asesor')
      .is('fecha_fin', null)
    return ((data ?? []) as unknown as { persona: (PersonaRol & { fecha_baja: string | null }) | null }[])
      .map(m => m.persona)
      .filter((p): p is PersonaRol & { fecha_baja: string | null } => !!p && !p.fecha_baja)
      .map(({ id, nombre, apellido, apodo }) => ({ id, nombre, apellido, apodo }))
  }

  const [coordinadoresRolDisponibles, asesoresMinisterio, asesoresModo] = await Promise.all([
    // Card #47: solo coordinadores habilitados para el tipo de este evento.
    coordinadoresHabilitados(supabase, evento.tipo_evento_id),
    personasConMinisterioActivo('Asesor'),
    personasConModoAsesorActivo(),
  ])

  // Asesores elegibles: ministerio Asesor o modo Asesor vigente, sin repetir.
  const asesoresRolDisponibles = [...new Map(
    [...asesoresMinisterio, ...asesoresModo].map(p => [p.id, p])
  ).values()].sort((a, b) => a.apellido.localeCompare(b.apellido) || a.nombre.localeCompare(b.nombre))

  // Servidores y familiares activos (para el buscador que aparece al elegir "Otro").
  // Join embebido en vez de un .in('id', [...]) sobre personas: con ~900 ids activos
  // ese .in() arma una URL de más de 30.000 caracteres que Supabase rechaza con
  // "Bad Request", y al no chequear el error la lista quedaba silenciosamente vacía.
  // Paginado: ya son más de 900 filas y PostgREST corta en 1000.
  type PersonaEmbebida = { id: string; nombre: string; apellido: string; apodo: string | null; fecha_baja: string | null }
  const modosServidorFamiliar: { personas: PersonaEmbebida | null }[] = []
  {
    const pageSize = 1000
    let from = 0
    while (true) {
      const { data: page } = await supabase
        .from('persona_modos')
        .select('persona_id, personas(id, nombre, apellido, apodo, fecha_baja)')
        .in('modo', ['servidor', 'familiar'])
        .is('fecha_fin', null)
        .is('personas.fecha_baja', null)
        .order('id')
        .range(from, from + pageSize - 1)
      if (!page || page.length === 0) break
      modosServidorFamiliar.push(...(page as unknown as { personas: PersonaEmbebida | null }[]))
      if (page.length < pageSize) break
      from += pageSize
    }
  }

  const seenSF = new Set<string>()
  const personasServidoresFamiliares: { id: string; nombre: string; apellido: string; apodo: string | null }[] =
    modosServidorFamiliar
      .map(pm => pm.personas)
      .filter((p): p is PersonaEmbebida => {
        if (!p || seenSF.has(p.id)) return false
        seenSF.add(p.id)
        return true
      })
      .map(p => ({ id: p.id, nombre: p.nombre, apellido: p.apellido, apodo: p.apodo }))
      .sort((a, b) => a.apellido.localeCompare(b.apellido) || a.nombre.localeCompare(b.nombre))

  // ─── Datos del Cierre (solo si el evento está finalizado/cerrado y el usuario puede verlo) ───
  const cierreEvento = {
    estado: evento.estado,
    organizacion_id: evento.organizacion_id ?? null,
    fraternidad_id: evento.fraternidad_id ?? null,
    coordinador_asignado_id: (evento as Record<string, unknown>).coordinador_asignado_id as string | null,
    centralizador_1_persona_id: (evento as Record<string, unknown>).centralizador_1_persona_id as string | null,
    centralizador_2_persona_id: (evento as Record<string, unknown>).centralizador_2_persona_id as string | null,
    centralizador_3_persona_id: (evento as Record<string, unknown>).centralizador_3_persona_id as string | null,
  }
  const showCierre = canVerCierre(ctx, cierreEvento)

  // Becas en Pensión se gestiona desde /eventos/[id]/gestion.

  // ─── Interesados del evento: mismo seguimiento que /interesados, a mano ───
  const canInteresados = ctx ? await puedeGestionarInteresado(supabase, ctx, id) : false
  let interesadosEvento: unknown[] = []
  if (canInteresados) {
    const { data: interesadosData } = await supabase
      .from('evento_participantes')
      .select(INTERESADO_SELECT)
      .eq('evento_id', id)
      .eq('estado_participacion', 'interesado')
      .order('fecha_inscripcion', { ascending: false })
    interesadosEvento = interesadosData ?? []
  }

  // ─── Equipo del retiro (card #99): solo lectura, desde que se publica ───
  const ESTADOS_EQUIPO_VISIBLE = ['publicado', 'en_curso', 'finalizado', 'cerrado']
  const showEquipo = ESTADOS_EQUIPO_VISIBLE.includes(evento.estado) && canVerEquipoRetiro(ctx, cierreEvento)
  let equipoRetiro: IntegranteEquipo[] = []
  if (showEquipo) {
    const [{ data: equipoData }, { data: gruposData }] = await Promise.all([
      supabase
        .from('evento_participantes')
        .select('id, rol_en_evento, persona:personas!persona_id(nombre, apellido)')
        .eq('evento_id', id)
        .in('rol_en_evento', ['servidor', 'musica', 'equipo_auxiliar'])
        .neq('estado_participacion', 'cancelado'),
      supabase.from('evento_grupos').select('nombre, servidor_participante_id').eq('evento_id', id),
    ])
    const grupoPorServidor = new Map(
      ((gruposData ?? []) as { nombre: string; servidor_participante_id: string | null }[])
        .filter(g => g.servidor_participante_id)
        .map(g => [g.servidor_participante_id as string, g.nombre])
    )
    equipoRetiro = ((equipoData ?? []) as unknown as Omit<IntegranteEquipo, 'grupo'>[]).map(i => ({
      ...i,
      grupo: grupoPorServidor.get(i.id) ?? null,
    }))
  }

  // Botón "Inscriptos": mismo acceso que /inscriptos (card #98) para este evento.
  const canVerInscriptosEvento =
    !!ctx &&
    ['publicado', 'en_curso', 'finalizado', 'cerrado'].includes(evento.estado) &&
    (canPerform(ctx, 'view.inscriptos', evento.organizacion_id ?? null) ||
      (evento.fraternidad_id ? canPerform(ctx, 'view.inscriptos', evento.fraternidad_id) : false) ||
      (!!ctx.persona_id && ctx.persona_id === cierreEvento.coordinador_asignado_id) ||
      esCentralizadorDeEvento(ctx, cierreEvento))

  type ParticipanteRow = {
    persona_id: string
    rol_en_evento: string
    estado_participacion: string
    fecha_asistencia: string | null
    persona: { nombre: string; apellido: string; email: string | null; telefono: string | null } | null
  }
  let participantes: ParticipanteRow[] = []
  if (showCierre) {
    const { data: parts } = await supabase
      .from('evento_participantes')
      .select('persona_id, rol_en_evento, estado_participacion, fecha_asistencia, persona:personas!persona_id(nombre, apellido, email, telefono)')
      .eq('evento_id', id)
    participantes = (parts ?? []) as unknown as ParticipanteRow[]
  }

  // Informe Económico: vive en su propia pantalla (/eventos/[id]/informe-economico).
  const showIE = canVerInformeEconomico(ctx, cierreEvento)

  // Solo quienes dieron el presente: no interesados ni preinscriptos (card #74).
  const conviventesCierre = participantes
    .filter(p => p.rol_en_evento === 'convivente' && dioPresente(p))
    .map(p => ({
      persona_id: p.persona_id,
      nombre: p.persona?.nombre ?? '',
      apellido: p.persona?.apellido ?? '',
      email: p.persona?.email ?? null,
      telefono: p.persona?.telefono ?? null,
      rol: p.rol_en_evento,
    }))

  // Planilla de Carismas: servidores, asesor y coordinador (en ese orden), con
  // la fraternidad de cada uno ("no omitir los apellidos ni la fraternidad").
  const evaluadosCierre = participantes
    .filter(p => (ROLES_CARISMAS as readonly string[]).includes(p.rol_en_evento) && p.estado_participacion !== 'cancelado')
    .map(p => ({ persona_id: p.persona_id, rol_en_evento: p.rol_en_evento, persona: p.persona ? { nombre: p.persona.nombre, apellido: p.persona.apellido } : null }))
  // El asesor y el coordinador asignados viven en columnas de `eventos`: se
  // suman si no están ya cargados como participantes.
  if (showCierre) {
    const asignados = evento as unknown as Record<'asesor_asignado' | 'coordinador_asignado', { id: string; nombre: string; apellido: string } | null>
    for (const [rol, persona] of [['asesor', asignados.asesor_asignado], ['coordinador', asignados.coordinador_asignado]] as const) {
      if (persona && !evaluadosCierre.some(p => p.persona_id === persona.id)) {
        evaluadosCierre.push({ persona_id: persona.id, rol_en_evento: rol, persona: { nombre: persona.nombre, apellido: persona.apellido } })
      }
    }
  }
  const fraternidadPorPersona = new Map<string, string>()
  if (evaluadosCierre.length > 0) {
    const { data: membresias } = await supabase
      .from('persona_organizacion')
      .select('persona_id, organizacion:organizaciones!organizacion_id(nombre)')
      .in('persona_id', evaluadosCierre.map(p => p.persona_id))
      .eq('tipo_relacion', 'fraternidad')
      .is('fecha_fin', null)
    for (const m of (membresias ?? []) as unknown as { persona_id: string; organizacion: { nombre: string } | null }[]) {
      if (m.organizacion?.nombre) fraternidadPorPersona.set(m.persona_id, m.organizacion.nombre)
    }
  }
  const servidoresCierre = evaluadosCierre
    .map(p => ({
      persona_id: p.persona_id,
      nombre: p.persona?.nombre ?? '',
      apellido: p.persona?.apellido ?? '',
      rol: p.rol_en_evento,
      fraternidad: fraternidadPorPersona.get(p.persona_id) ?? null,
    }))
    .sort((a, b) =>
      (ROLES_CARISMAS as readonly string[]).indexOf(a.rol) - (ROLES_CARISMAS as readonly string[]).indexOf(b.rol) ||
      a.apellido.localeCompare(b.apellido) || a.nombre.localeCompare(b.nombre))

  // Preguntas de los informes del cierre: una lista por informe (migración 092).
  // select('*') y no las columnas por nombre: si 092 todavía no se corrió, la
  // consulta no falla y el Informe para Responsables cae a las de Equipo Timón,
  // que es lo que mostraba antes.
  let preguntasEqt: PreguntaInforme[] = []
  let preguntasResponsables: PreguntaInforme[] = []
  let preguntasCarismas: PreguntaInforme[] = []
  if (showCierre && evento.tipo_evento_id) {
    const { data: tipoEvento } = await supabase
      .from('tipos_eventos')
      .select('*')
      .eq('id', evento.tipo_evento_id)
      .maybeSingle()
    const lista = (v: unknown): PreguntaInforme[] | null => (Array.isArray(v) ? (v as PreguntaInforme[]) : null)
    preguntasEqt = lista(tipoEvento?.preguntas_informe) ?? []
    preguntasResponsables = lista(tipoEvento?.preguntas_informe_responsables) ?? preguntasEqt
    preguntasCarismas = lista(tipoEvento?.preguntas_carismas) ?? []
  }

  // Solo Cecistas para el combo de entrega/recepción de manuales (punto 9 del cierre).
  // Consulta separada de `personasCecistas` (que pese al nombre trae TODAS las personas
  // activas, usada por otros paneles para elegir coordinador/asesor/centralizador).
  let cecistasSoloList: { id: string; nombre: string; apellido: string }[] = []
  if (showCierre) {
    const pageSize = 1000
    let from = 0
    while (true) {
      const { data: page } = await supabase
        .from('personas')
        .select('id, nombre, apellido')
        .eq('estado', 'activo')
        .eq('tipo_persona', 'cecista')
        .order('apellido')
        .order('nombre')
        .range(from, from + pageSize - 1)
      if (!page || page.length === 0) break
      cecistasSoloList.push(...page)
      if (page.length < pageSize) break
      from += pageSize
    }
  }

  const campoLabel: Record<string, string> = {
    nombre: 'Nombre', fecha_inicio: 'Fecha inicio', fecha_fin: 'Fecha fin',
    ciudad: 'Ciudad', provincia_evento: 'Provincia', pais_evento: 'País',
    codigo_postal: 'CP', diocesis: 'Diócesis',
    coordinadores_propuestos: 'Coordinadores propuestos', asesor_propuesto: 'Asesor propuesto',
    asesor_voluntario: 'Asesor voluntario', modalidad: 'Modalidad',
    notas: 'Notas', casa_retiro_id: 'Casa de Retiro',
    coordinador_asignado_id: 'Coordinador asignado', asesor_asignado_id: 'Asesor asignado',
    beca_inscripcion_total: 'Beca del retiro: inscripción', beca_pension_total: 'Beca del retiro: pensión',
    becado_por: 'Becado por',
    fechas_ejecucion: 'Fechas de ejecución',
    estado: 'Estado',
  }

  const nivelDiscLabel: Record<string, string> = {
    confra: 'Confraternidad',
    eqt: 'Equipo Timón',
  }

  const confraternidad = evento.confraternidad as { id: string; nombre: string } | null
  const fraternidad = evento.fraternidad as { id: string; nombre: string } | null
  const casaRetiro = evento.casa_retiro as { id: string; nombre: string; ciudad?: string | null; provincia?: string | null; link_maps?: string | null } | null
  const coordinadorAsignado = (evento as Record<string, unknown>).coordinador_asignado as { id: string; nombre: string; apellido: string } | null
  const asesorAsignado = (evento as Record<string, unknown>).asesor_asignado as { id: string; nombre: string; apellido: string } | null

  type PersonaRef = { id: string; nombre: string; apellido: string }
  const solicitadoPor = evento.solicitado_por_persona as PersonaRef | null
  const aprobadoPor = evento.aprobado_por_persona as PersonaRef | null
  const rechazadoPor = evento.rechazado_por_persona as PersonaRef | null
  const publicadoPor = evento.publicado_por_persona as PersonaRef | null
  const discConfraPor = evento.disc_confra_por_persona as PersonaRef | null
  const discEqtPor = evento.disc_eqt_por_persona as PersonaRef | null

  // Resolve a UUID or plain-text name to { texto, personaId } using the fetched personas list.
  // Tries: UUID match, then "Apellido, Nombre" format, then "Nombre Apellido" format.
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const allPersonas = (personasCecistas ?? []) as { id: string; nombre: string; apellido: string }[]
  function resolveVal(val: string): { texto: string; personaId: string | null } {
    const t = val.trim()
    if (!t) return { texto: t, personaId: null }
    if (UUID_RE.test(t)) {
      const p = allPersonas.find(x => x.id === t)
      return p ? { texto: `${p.nombre} ${p.apellido}`, personaId: p.id } : { texto: t, personaId: null }
    }
    const lower = t.toLowerCase()
    const byName = allPersonas.find(x => {
      const fmtApellidoNombre = `${x.apellido}, ${x.nombre}`.toLowerCase()
      const fmtNombreApellido = `${x.nombre} ${x.apellido}`.toLowerCase()
      const fmtApellidoNombreNoComma = `${x.apellido} ${x.nombre}`.toLowerCase()
      return lower === fmtApellidoNombre || lower === fmtNombreApellido || lower === fmtApellidoNombreNoComma
    })
    return { texto: t, personaId: byName?.id ?? null }
  }

  const estadoDiscLabel: Record<string, string> = {
    aprobado_sin_modificaciones: 'Aprobado sin modificaciones',
    aprobado_con_modificaciones: 'Aprobado con modificaciones',
    rechazado: 'Rechazado',
  }

  type EntradaHistorial = {
    fecha: string
    label: string
    persona: string | null
    personaId: string | null
    extra?: string
    tipo: 'solicitud' | 'discernimiento' | 'aprobacion' | 'rechazo' | 'publicacion'
  }

  const timelineHistorial: EntradaHistorial[] = []

  const ev = evento as Record<string, unknown>

  if (evento.fecha_solicitud) {
    timelineHistorial.push({
      fecha: evento.fecha_solicitud,
      label: 'Solicitud enviada',
      persona: solicitadoPor ? `${solicitadoPor.nombre} ${solicitadoPor.apellido}` : null,
      personaId: (ev.solicitado_por as string | null) ?? null,
      tipo: 'solicitud',
    })
  }
  if (evento.disc_confra_fecha && evento.disc_confra_estado) {
    timelineHistorial.push({
      fecha: evento.disc_confra_fecha,
      label: `Disc. Confraternidad — ${estadoDiscLabel[evento.disc_confra_estado] ?? evento.disc_confra_estado}`,
      persona: discConfraPor ? `${discConfraPor.nombre} ${discConfraPor.apellido}` : null,
      personaId: (ev.disc_confra_por as string | null) ?? null,
      extra: evento.disc_confra_notas ?? undefined,
      tipo: 'discernimiento',
    })
  }
  if (evento.disc_eqt_fecha && evento.disc_eqt_estado) {
    timelineHistorial.push({
      fecha: evento.disc_eqt_fecha,
      label: `Disc. Equipo Timón — ${estadoDiscLabel[evento.disc_eqt_estado] ?? evento.disc_eqt_estado}`,
      persona: discEqtPor ? `${discEqtPor.nombre} ${discEqtPor.apellido}` : null,
      personaId: (ev.disc_eqt_por as string | null) ?? null,
      extra: evento.disc_eqt_notas ?? undefined,
      tipo: 'discernimiento',
    })
  }
  if (evento.fecha_aprobacion) {
    timelineHistorial.push({
      fecha: evento.fecha_aprobacion,
      label: 'Aprobado',
      persona: aprobadoPor ? `${aprobadoPor.nombre} ${aprobadoPor.apellido}` : null,
      personaId: (ev.aprobado_por as string | null) ?? null,
      tipo: 'aprobacion',
    })
  }
  if (evento.fecha_rechazo) {
    timelineHistorial.push({
      fecha: evento.fecha_rechazo,
      label: 'Rechazado',
      persona: rechazadoPor ? `${rechazadoPor.nombre} ${rechazadoPor.apellido}` : null,
      personaId: (ev.rechazado_por as string | null) ?? null,
      extra: evento.motivo_rechazo ?? undefined,
      tipo: 'rechazo',
    })
  }
  if (ev.fecha_publicacion) {
    timelineHistorial.push({
      fecha: ev.fecha_publicacion as string,
      label: 'Publicado',
      persona: publicadoPor ? `${publicadoPor.nombre} ${publicadoPor.apellido}` : null,
      personaId: (ev.publicado_por as string | null) ?? null,
      tipo: 'publicacion',
    })
  }

  timelineHistorial.sort((a, b) => a.fecha.localeCompare(b.fecha))

  const canEdit = ctx && canPerform(ctx, 'event.update', evento.organizacion_id ?? null)
  // El Centralizador es quien opera el evento en el terreno: arrancarlo,
  // tomar asistencia y finalizarlo son parte de su función aunque no tenga los
  // permisos de catálogo event.publish/event.update, que son de conducción.
  // Publicar y suspender siguen siendo ajenos: esas son decisiones del EqT.
  const esCentralizador = esCentralizadorDeEvento(ctx, cierreEvento)

  const canPublish = ctx && evento.estado === 'aprobado' && canPerform(ctx, 'event.publish', evento.organizacion_id ?? null)
  const canIniciar = ctx && evento.estado === 'publicado' &&
    (canPerform(ctx, 'event.publish', evento.organizacion_id ?? null) || esCentralizador)
  const canFinalizar = ctx && evento.estado === 'en_curso' &&
    (canPerform(ctx, 'event.publish', evento.organizacion_id ?? null) || esCentralizador)
  // Cada botón tiene su propio permiso (card #88): Editar = event.update,
  // Gestionar = event.manage, Tomar asistencia = event.attendance.
  const canAsistencia =
    (evento.estado === 'publicado' || evento.estado === 'en_curso') &&
    canTomarAsistencia(ctx, cierreEvento)

  // finalizado incluido: Becas en Pensión vive en Gestión y sigue editable hasta el cierre.
  const canGestion =
    (evento.estado === 'publicado' || evento.estado === 'en_curso' || evento.estado === 'finalizado') &&
    canGestionarEvento(ctx, cierreEvento)

  // Fichas de inscripción (card #97): desde que se publica, que es cuando hay inscriptos.
  const canExportarFichas =
    ['publicado', 'en_curso', 'finalizado', 'cerrado'].includes(evento.estado) &&
    canExportarFichasInscripcion(ctx, cierreEvento)

  // Datos noticias panel: visible when pendiente_datos_noticias and user has permission
  const esSolicitante = ctx?.persona_id && ctx.persona_id === (evento as Record<string, unknown>).solicitado_por
  const canDatosNoticias = ctx && evento.estado === 'pendiente_datos_noticias' && (
    esSolicitante ||
    canPerform(ctx, 'event.approve_confra', evento.organizacion_id ?? null) ||
    canPerform(ctx, 'event.approve_eqt')
  )

  // Aprobación final panel: visible when pendiente_aprobacion_final and user is EqT
  const canAprobacionFinal = ctx &&
    evento.estado === 'pendiente_aprobacion_final' &&
    canPerform(ctx, 'event.approve_eqt')

  // Cierre de convivencia
  const canEditarCierrePanel = canEditarCierre(ctx, cierreEvento)
  const canVerCarismasCierre = canVerCarismas(ctx, cierreEvento)
  const canVerInformeEqtCierre = canVerInformeCcd(ctx, cierreEvento, 'eqt')
  const canVerInformeResponsablesCierre = canVerInformeCcd(ctx, cierreEvento, 'responsables')
  const canEditarConfidencial = canEditarInformesConfidenciales(ctx, cierreEvento)
  // Confidenciales: viven en evento_informes_cierre (RLS cerrada) y solo se leen
  // si el usuario puede verlos, así no viajan al cliente.
  const [informeEqtCierre, informeResponsablesCierre, carismasCierre, fotosCierre] = showCierre
    ? await Promise.all([
        canVerInformeEqtCierre ? cargarInformeCcd(id, 'eqt') : Promise.resolve(null),
        canVerInformeResponsablesCierre ? cargarInformeCcd(id, 'responsables') : Promise.resolve(null),
        canVerCarismasCierre ? cargarCarismas(id) : Promise.resolve(null),
        cargarFotosCierre(supabase, id),
      ])
    : [null, null, null, []]
  const canSubirFotos = canSubirFotosCierre(ctx, cierreEvento)
  const canCerrar = canCerrarConvivencia(ctx, cierreEvento)

  const ESTADOS_TERMINALES = ['suspendido', 'cancelado', 'finalizado', 'cerrado', 'rechazado']

  // Suspender directo: solo Timonel, cualquier estado no-terminal excepto pendiente_aprobacion_final
  const canSuspend = ctx &&
    canPerform(ctx, 'event.suspend') &&
    !ESTADOS_TERMINALES.includes(evento.estado) &&
    evento.estado !== 'pendiente_aprobacion_final'

  // Solicitar suspensión: quien tenga el permiso (asignable) y no pueda suspender directo.
  // Aplica tanto a la confraternidad como a la fraternidad del evento (quien lo solicitó).
  const canSolicitarSuspension = ctx &&
    !canPerform(ctx, 'event.suspend') &&
    !ESTADOS_TERMINALES.includes(evento.estado) &&
    (canPerform(ctx, 'event.request_suspend', evento.organizacion_id ?? null) ||
      (evento.fraternidad_id ? canPerform(ctx, 'event.request_suspend', evento.fraternidad_id) : false))

  // Una vez publicado, el proceso de discernimiento/aprobación ya es historia —
  // se ocultan esos bloques y queda solo lo operativo (fechas, ubicación, equipo asignado).
  const ESTADOS_EVENTO_TERMINADO = ['publicado', 'en_curso', 'finalizado']
  const mostrarProcesoDiscernimiento = !ESTADOS_EVENTO_TERMINADO.includes(evento.estado)

  // Build discernimiento niveles for the panel
  type NivelDiscernimiento = {
    nivel: 'confra' | 'eqt'
    title: string
    yaRegistrado?: { estado: string; fecha: string | null; notas: string | null }
  }

  const discNiveles: NivelDiscernimiento[] = []

  if (ctx) {
    const estado = evento.estado
    const requiereConfra = evento.requiere_discernimiento_confra ?? false
    const requiereEqt = evento.requiere_discernimiento_eqt ?? false
    const confraId = evento.organizacion_id

    // Confra level — show if requiereConfra and user can approve_confra
    // Manda el estado, no los datos de un discernimiento anterior: si el evento
    // volvió a un estado pendiente (cambio manual), el panel tiene que pedir el
    // discernimiento de nuevo aunque disc_*_estado siga cargado de la vez pasada.
    if (requiereConfra && canPerform(ctx, 'event.approve_confra', confraId)) {
      if (estado === 'solicitud') {
        // Confra needs to act on this solicitud
        discNiveles.push({
          nivel: 'confra',
          title: 'Discernimiento Confraternidad / Delegado',
        })
      } else if (evento.disc_confra_estado) {
        // Already discerned — show read-only
        discNiveles.push({
          nivel: 'confra',
          title: 'Discernimiento Confraternidad / Delegado',
          yaRegistrado: {
            estado: evento.disc_confra_estado,
            fecha: evento.disc_confra_fecha ?? null,
            notas: evento.disc_confra_notas ?? null,
          },
        })
      }
    }

    // EqT level — show only if requiereEqt and user can approve_eqt
    if (requiereEqt && canPerform(ctx, 'event.approve_eqt')) {
      if (
        estado === 'discernimiento_confra' ||
        estado === 'discernimiento_eqt' ||
        (estado === 'solicitud' && !requiereConfra)
      ) {
        discNiveles.push({
          nivel: 'eqt',
          title: 'Discernimiento Equipo Timón',
        })
      } else if (evento.disc_eqt_estado && estado !== 'solicitud') {
        // En "solicitud" todavía no le toca al EqT: un discernimiento viejo no aplica.
        discNiveles.push({
          nivel: 'eqt',
          title: 'Discernimiento Equipo Timón',
          yaRegistrado: {
            estado: evento.disc_eqt_estado,
            fecha: evento.disc_eqt_fecha ?? null,
            notas: evento.disc_eqt_notas ?? null,
          },
        })
      }
    }
  }

  // Paneles de la columna lateral. Con uno solo queda fijo al scrollear; con
  // varios apilados no, porque la columna puede ser más alta que la pantalla.
  const cantPanelesLaterales = [
    discNiveles.length > 0,
    canDatosNoticias,
    canAprobacionFinal,
    canSolicitarSuspension,
  ].filter(Boolean).length
  const hayPanelesLaterales = cantPanelesLaterales > 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link href="/eventos" className="inline-flex items-center gap-2 text-primary hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Volver a Retiros
        </Link>
        <div className="flex items-center gap-2 flex-wrap">
          {canPublish && <PublicarButton eventoId={id} />}
          {canIniciar && <IniciarEventoButton eventoId={id} />}
          {canGestion && (
            <Link href={`/eventos/${id}/gestion`}>
              <Button variant="outline" size="sm" className="gap-2 bg-transparent">
                <Settings2 className="h-4 w-4" />
                Gestionar retiro
              </Button>
            </Link>
          )}
          {canAsistencia && (
            <Link href={`/eventos/${id}/asistencia`}>
              <Button variant="outline" size="sm" className="gap-2 bg-transparent">
                <Users className="h-4 w-4" />
                Tomar asistencia
              </Button>
            </Link>
          )}
          {canVerInscriptosEvento && (
            <Link href={`/inscriptos?evento_id=${id}`}>
              <Button variant="outline" size="sm" className="gap-2 bg-transparent">
                <Users className="h-4 w-4" />
                Inscriptos
              </Button>
            </Link>
          )}
          {canExportarFichas && <ExportarFichasButton eventoId={id} />}
          {showIE && (
            <Link href={`/eventos/${id}/informe-economico`}>
              <Button variant="outline" size="sm" className="gap-2 bg-transparent">
                <Wallet className="h-4 w-4" />
                Informe económico
              </Button>
            </Link>
          )}
          {canFinalizar && <FinalizarEventoButton eventoId={id} />}
          {canEdit && (
            <Link href={`/eventos/${id}/editar`}>
              <Button variant="outline" size="sm" className="gap-2 bg-transparent">
                <Edit2 className="h-4 w-4" />
                Editar
              </Button>
            </Link>
          )}
          {canSuspend && <SuspenderEventoButton eventoId={id} />}
        </div>
      </div>

      {/* Rejection notice — full width */}
      {evento.estado === 'rechazado' && (
        <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/30 p-5 space-y-1">
          <p className="font-semibold text-red-800 dark:text-red-300 text-sm uppercase tracking-wide">
            Solicitud Rechazada
          </p>
          {rechazadoPor && (
            <p className="text-sm text-red-700 dark:text-red-400">
              Rechazado por: {rechazadoPor.nombre} {rechazadoPor.apellido}
              {evento.fecha_rechazo && ` el ${formatDateAR(evento.fecha_rechazo)}`}
            </p>
          )}
          {evento.motivo_rechazo && (
            <p className="text-sm text-red-700 dark:text-red-400">Motivo: {evento.motivo_rechazo}</p>
          )}
        </div>
      )}

      {/* Suspension notice — full width */}
      {evento.estado === 'suspendido' && (
        <div className="rounded-lg border border-orange-300 bg-orange-50 dark:border-orange-700 dark:bg-orange-950/30 p-5 space-y-1">
          <p className="font-semibold text-orange-800 dark:text-orange-300 text-sm uppercase tracking-wide">
            Retiro Suspendido
          </p>
          {(() => {
            const suspendidoPorPersona = (evento as Record<string, unknown>).suspendido_por_persona as { nombre: string; apellido: string } | null
            const fechaSuspension = (evento as Record<string, unknown>).fecha_suspension as string | null
            const notasSuspension = (evento as Record<string, unknown>).notas_suspension as string | null
            return (
              <>
                {suspendidoPorPersona && (
                  <p className="text-sm text-orange-700 dark:text-orange-400">
                    Suspendido por: {suspendidoPorPersona.nombre} {suspendidoPorPersona.apellido}
                    {fechaSuspension && ` el ${formatDateAR(fechaSuspension)}`}
                  </p>
                )}
                {notasSuspension && (
                  <p className="text-sm text-orange-700 dark:text-orange-400">Motivo: {notasSuspension}</p>
                )}
              </>
            )
          })()}
        </div>
      )}

      {/* Suspension request notice — full width. Visible cuando hay una solicitud pendiente
          (motivo cargado por quien la solicitó) y el evento aún no fue suspendido/terminal.
          Le muestra al Equipo Timón el porqué de la solicitud antes de resolverla. */}
      {(() => {
        const solicitudNotas = (evento as Record<string, unknown>).solicitud_suspension_notas as string | null
        const solicitudFecha = (evento as Record<string, unknown>).solicitud_suspension_fecha as string | null
        const solicitudPor = (evento as Record<string, unknown>).solicitud_suspension_por_persona as { nombre: string; apellido: string } | null
        if (!solicitudNotas || ESTADOS_TERMINALES.includes(evento.estado)) return null
        return (
          <div className="rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30 p-5 space-y-1">
            <p className="font-semibold text-amber-800 dark:text-amber-300 text-sm uppercase tracking-wide">
              Solicitud de Suspensión Pendiente
            </p>
            {solicitudPor && (
              <p className="text-sm text-amber-700 dark:text-amber-400">
                Solicitada por: {solicitudPor.nombre} {solicitudPor.apellido}
                {solicitudFecha && ` el ${formatDateAR(solicitudFecha)}`}
              </p>
            )}
            <p className="text-sm text-amber-700 dark:text-amber-400">Motivo: {solicitudNotas}</p>
          </div>
        )
      })()}

      {/* Main grid: event card + sidebar */}
      <div className={hayPanelesLaterales ? 'grid gap-6 lg:grid-cols-3 items-start' : undefined}>

      <div className="lg:col-span-2 space-y-6">
      <Card className="border-border bg-card">
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
                {tipoLabel[evento.tipo] ?? evento.tipo}
              </p>
              <CardTitle className="text-2xl text-foreground">{evento.nombre}</CardTitle>
            </div>
            <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium ${estadoClases[evento.estado] ?? estadoClases.borrador}`}>
              {estadoLabel[evento.estado] ?? evento.estado}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">

          {/* Organización */}
          <div className="grid gap-3 sm:grid-cols-2">
            {confraternidad && (
              <div className="flex items-start gap-2 text-sm">
                <Users className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Confraternidad</p>
                  <Link href={`/organizaciones/${confraternidad.id}`} className="text-primary underline underline-offset-2 hover:opacity-80">
                    {confraternidad.nombre}
                  </Link>
                </div>
              </div>
            )}
            {fraternidad && (
              <div className="flex items-start gap-2 text-sm">
                <Users className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Fraternidad</p>
                  <Link href={`/organizaciones/${fraternidad.id}`} className="text-primary underline underline-offset-2 hover:opacity-80">
                    {fraternidad.nombre}
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Fechas y modalidad */}
          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            <div className="flex items-start gap-2">
              <Calendar className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Fechas propuestas</p>
                <p className="text-foreground">{formatDateAR(evento.fecha_inicio)} — {formatDateAR(evento.fecha_fin)}</p>
              </div>
            </div>
            <Field label="Modalidad" value={evento.modalidad} />
            {(evento.beca_inscripcion_total || evento.beca_pension_total) && (
              <Field
                label="Beca del retiro"
                value={`${[evento.beca_inscripcion_total && 'Inscripción', evento.beca_pension_total && 'Pensión'].filter(Boolean).join(' y ')}${evento.becado_por ? ` · por ${evento.becado_por}` : ''}`}
              />
            )}
            {esRetiroCorto(evento.tipo) && (
              <>
                <Field
                  label="Destinatarios"
                  value={evento.audiencia === 'abierto' ? AUDIENCIA_RETIRO_LABEL.abierto : AUDIENCIA_RETIRO_LABEL.cerrado}
                />
                <Field label="Inscripción previa" value={evento.requiere_inscripcion ? 'Sí' : 'No requiere'} />
                <Field label="Cupo máximo" value={evento.cupo_maximo != null ? String(evento.cupo_maximo) : null} />
              </>
            )}
            <div>
              <p className="text-xs text-muted-foreground">Valor de Inscripción</p>
              {evento.es_apv ? (
                <p className="text-sm text-foreground">De Aporte Voluntario (DAV)</p>
              ) : (evento as Record<string, unknown>).precio != null && Number((evento as Record<string, unknown>).precio) > 0 ? (
                <p className="text-sm text-foreground">${Number((evento as Record<string, unknown>).precio).toLocaleString('es-AR')}</p>
              ) : (
                <p className="text-sm text-muted-foreground italic">Sin definir</p>
              )}
            </div>
          </div>

          {/* Fechas de ejecución */}
          {fechasEjecucion && fechasEjecucion.length > 0 && (
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Fechas de ejecución</p>
              <div className="space-y-1">
                {(fechasEjecucion as Array<{ id: string; fecha_inicio: string; fecha_fin: string }>).map((f, i) => (
                  <div key={f.id} className="flex items-center gap-2 text-sm">
                    <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground w-16">Período {i + 1}</span>
                    <span className="text-foreground">{formatDateAR(f.fecha_inicio)} — {formatDateAR(f.fecha_fin)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ubicación */}
          {(evento.ciudad || evento.provincia_evento) && (
            <div className="flex items-start gap-2 text-sm">
              <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
              <div className="grid gap-2 sm:grid-cols-3 flex-1">
                <Field label="Ciudad" value={evento.ciudad} />
                <Field label="Provincia" value={evento.provincia_evento} />
                <Field label="País" value={evento.pais_evento} />
                <Field label="CP" value={evento.codigo_postal} />
                <Field label="Diócesis" value={evento.diocesis} />
              </div>
            </div>
          )}

          {/* Casa de retiro */}
          {casaRetiro && (
            <div className="border-t border-border pt-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Casa de Retiro</p>
                <Link href={`/casas-retiro/${casaRetiro.id}`} className="text-primary underline underline-offset-2 hover:opacity-80 font-medium">
                  {casaRetiro.nombre}
                </Link>
                {(casaRetiro.ciudad || casaRetiro.provincia) && (
                  <p className="text-xs text-muted-foreground">{[casaRetiro.ciudad, casaRetiro.provincia].filter(Boolean).join(', ')}</p>
                )}
                {casaRetiro.link_maps && (
                  <a href={casaRetiro.link_maps} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-0.5">
                    <MapPin className="h-3 w-3" />
                    Ver en Google Maps
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Personas propuestas — visible durante el discernimiento; una vez publicado
              queda la sección "Personas asignadas (Equipo Timón)" como fuente definitiva. */}
          {evento.disc_confra_estado && (evento.coordinadores_propuestos || evento.asesor_propuesto) &&
            mostrarProcesoDiscernimiento && (
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Personas propuestas (Confraternidad)</p>
              <div className="grid gap-2 sm:grid-cols-2 text-sm">
                {evento.coordinadores_propuestos && (
                  <div>
                    <p className="text-xs text-muted-foreground">Coordinador/es</p>
                    <div className="space-y-0.5">
                      {String(evento.coordinadores_propuestos).split(',').map((v, i) => {
                        const { texto, personaId } = resolveVal(v)
                        return personaId ? (
                          <Link key={i} href={`/personas/${personaId}`} className="block text-primary underline underline-offset-2 hover:opacity-80 font-medium">
                            {texto}
                          </Link>
                        ) : (
                          <p key={i} className="text-foreground">{texto}</p>
                        )
                      })}
                    </div>
                  </div>
                )}
                {evento.asesor_propuesto && (
                  <div>
                    <p className="text-xs text-muted-foreground">Asesor</p>
                    {(() => {
                      const { texto, personaId } = resolveVal(String(evento.asesor_propuesto))
                      return personaId ? (
                        <Link href={`/personas/${personaId}`} className="text-primary underline underline-offset-2 hover:opacity-80 font-medium">
                          {texto}
                          {evento.asesor_voluntario && <span className="ml-2 text-xs text-muted-foreground font-normal">(voluntario)</span>}
                        </Link>
                      ) : (
                        <p className="text-foreground">
                          {texto}
                          {evento.asesor_voluntario && <span className="ml-2 text-xs text-muted-foreground">(voluntario)</span>}
                        </p>
                      )
                    })()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Coordinador y asesor asignados por EqT */}
          {(coordinadorAsignado || asesorAsignado) && (
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Personas asignadas (Equipo Timón)</p>
              <div className="grid gap-2 sm:grid-cols-2 text-sm">
                {coordinadorAsignado && (
                  <div>
                    <p className="text-xs text-muted-foreground">Coordinador asignado</p>
                    <Link href={`/personas/${coordinadorAsignado.id}`} className="text-primary underline underline-offset-2 hover:opacity-80 font-medium">
                      {coordinadorAsignado.nombre} {coordinadorAsignado.apellido}
                    </Link>
                  </div>
                )}
                {asesorAsignado && (
                  <div>
                    <p className="text-xs text-muted-foreground">Asesor asignado</p>
                    <Link href={`/personas/${asesorAsignado.id}`} className="text-primary underline underline-offset-2 hover:opacity-80 font-medium">
                      {asesorAsignado.nombre} {asesorAsignado.apellido}
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Centralizadores — always show on published events */}
          {(() => {
            const centralizadoresList = [
              { personaId: (evento as Record<string, unknown>).centralizador_1_persona_id as string | null, nombre: evento.centralizador_1_nombre as string | null, email: evento.centralizador_1_email as string | null, telefono: evento.centralizador_1_telefono as string | null, label: 'Centralizador 1' },
              { personaId: (evento as Record<string, unknown>).centralizador_2_persona_id as string | null, nombre: evento.centralizador_2_nombre as string | null, email: evento.centralizador_2_email as string | null, telefono: evento.centralizador_2_telefono as string | null, label: 'Centralizador 2' },
              { personaId: (evento as Record<string, unknown>).centralizador_3_persona_id as string | null, nombre: evento.centralizador_3_nombre as string | null, email: evento.centralizador_3_email as string | null, telefono: evento.centralizador_3_telefono as string | null, label: 'Centralizador 3' },
            ]
            const tieneAlguno = centralizadoresList.some(c => c.nombre)
            const showSection = tieneAlguno || evento.estado === 'publicado' || evento.estado === 'finalizado'
            if (!showSection) return null
            return (
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Centralizadores</p>
                {tieneAlguno ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {centralizadoresList.filter(c => c.nombre).map((c) => (
                      <div key={c.label} className="space-y-0.5 text-sm">
                        <p className="text-xs text-muted-foreground">{c.label}</p>
                        {c.personaId ? (
                          <Link href={`/personas/${c.personaId}`} className="block font-medium text-primary underline underline-offset-2 hover:opacity-80">
                            {c.nombre}
                          </Link>
                        ) : (
                          <p className="font-medium text-foreground">{c.nombre}</p>
                        )}
                        {c.email && (
                          <a href={`mailto:${c.email}`} className="block text-xs text-primary hover:underline truncate">
                            {c.email}
                          </a>
                        )}
                        {c.telefono && (
                          <a href={`tel:${c.telefono}`} className="block text-xs text-primary hover:underline">
                            {c.telefono}
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">No definidos aún.</p>
                )}
              </div>
            )
          })()}

          {/* Discernimiento — proceso ya cerrado una vez publicado el evento */}
          {mostrarProcesoDiscernimiento && (
            <div className="grid gap-2 sm:grid-cols-2 text-sm border-t border-border pt-4">
              <div>
                <p className="text-xs text-muted-foreground">Disc. Confraternidad / Delegado</p>
                <p className="text-foreground">{evento.requiere_discernimiento_confra ? 'Sí' : 'No'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Disc. Equipo Timón</p>
                <p className="text-foreground">{evento.requiere_discernimiento_eqt ? 'Sí' : 'No'}</p>
              </div>
            </div>
          )}

          {/* Notas del evento */}
          {evento.notas && (
            <div className="space-y-1 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Notas aclaratorias</p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{evento.notas}</p>
            </div>
          )}

          {/* Notas de discernimiento */}
          {evento.notas_discernimiento && (
            <div className="space-y-1 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Notas de discernimiento</p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{evento.notas_discernimiento}</p>
            </div>
          )}

          {/* Historial — proceso ya cerrado una vez publicado el evento */}
          {mostrarProcesoDiscernimiento && (
          <div className="border-t border-border pt-4 space-y-3">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Historial</p>

            {timelineHistorial.length > 0 && (
              <div className="space-y-1.5">
                {timelineHistorial.map((entrada, i) => (
                  <div key={i} className="text-xs text-muted-foreground border-l-2 border-border pl-2">
                    <span className={`font-medium ${entrada.tipo === 'rechazo' ? 'text-destructive' : entrada.tipo === 'publicacion' ? 'text-green-700 dark:text-green-400' : 'text-foreground'}`}>
                      {entrada.label}
                    </span>
                    {entrada.persona && (
                      entrada.personaId ? (
                        <span> · <Link href={`/personas/${entrada.personaId}`} className="text-primary underline underline-offset-1 hover:opacity-80">{entrada.persona}</Link></span>
                      ) : (
                        <span> · {entrada.persona}</span>
                      )
                    )}
                    <span> · {formatDateAR(entrada.fecha)}</span>
                    {entrada.extra && (
                      <p className="mt-0.5 pl-1 text-muted-foreground italic">{entrada.extra}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {cambiosHistorial && cambiosHistorial.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Cambios registrados</p>
                {(cambiosHistorial as Array<{
                  id: string
                  nivel_disc: string
                  campo: string
                  valor_anterior: string | null
                  valor_nuevo: string | null
                  fecha: string | null
                  modificado_por: string | null
                  modificado_por_persona: { nombre: string; apellido: string } | null
                }>).map((c) => {
                  const resolvedNuevo = c.valor_nuevo ? resolveVal(c.valor_nuevo) : null
                  const resolvedAnterior = c.valor_anterior ? resolveVal(c.valor_anterior) : null
                  const modPor = c.modificado_por_persona
                  const modPorId = c.modificado_por
                  return (
                    <div key={c.id} className="text-xs text-muted-foreground border-l-2 border-border pl-2">
                      <span className="font-medium text-foreground">{campoLabel[c.campo] ?? c.campo}</span>
                      {': '}
                      <span className="line-through opacity-60">
                        {resolvedAnterior ? resolvedAnterior.texto : '—'}
                      </span>
                      {' → '}
                      {resolvedNuevo?.personaId ? (
                        <Link href={`/personas/${resolvedNuevo.personaId}`} className="text-primary underline underline-offset-1 hover:opacity-80">
                          {resolvedNuevo.texto}
                        </Link>
                      ) : (
                        <span className="text-foreground">{resolvedNuevo ? resolvedNuevo.texto : '—'}</span>
                      )}
                      {modPor && (
                        modPorId ? (
                          <span> · <Link href={`/personas/${modPorId}`} className="text-primary underline underline-offset-1 hover:opacity-80">{modPor.nombre} {modPor.apellido}</Link></span>
                        ) : (
                          <span> · {modPor.nombre} {modPor.apellido}</span>
                        )
                      )}
                      <span> · {nivelDiscLabel[c.nivel_disc] ?? c.nivel_disc}</span>
                      {c.fecha && <span> · {formatDateAR(c.fecha.split('T')[0])}</span>}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          )}
        </CardContent>
      </Card>

      {/* Flyers, debajo de la ficha: ocupan el espacio que deja la columna
          lateral. Desde Pendiente Datos Noticias; quien carga los datos para
          noticias también los sube, porque son obligatorios para pedir la
          publicación. */}
      {muestraFlyers(evento.estado) && (ctx?.is_admin || canDatosNoticias) && (
        <FlyerUploadPanel
          eventoId={id}
          flyerHorizontalUrl={(ev.flyer_horizontal_url as string | null) ?? null}
          flyerCuadradoUrl={(ev.flyer_cuadrado_url as string | null) ?? null}
          obligatorio={evento.estado === 'pendiente_datos_noticias'}
        />
      )}
      </div>

      {/* Columna lateral. Todos los paneles van apilados en una sola columna:
          sueltos, cada uno ocupaba su propia celda de la grilla y el segundo
          (p. ej. Datos para Noticias junto al Discernimiento) caía debajo de la
          tarjeta del evento, a la izquierda. */}
      {hayPanelesLaterales && (
      <div className={`lg:col-span-1 order-first lg:order-last space-y-6 ${cantPanelesLaterales === 1 ? 'lg:sticky lg:top-6' : ''}`}>
      {/* Discernimiento sidebar */}
      {discNiveles.length > 0 && (
        <div>
          <div>
            <DiscernimientoPanel
              eventoId={id}
              tipo={evento.tipo}
              niveles={discNiveles}
              evento={{
                nombre: evento.nombre,
                fecha_inicio: evento.fecha_inicio ?? null,
                fecha_fin: evento.fecha_fin ?? null,
                ciudad: evento.ciudad ?? null,
                provincia_evento: evento.provincia_evento ?? null,
                pais_evento: evento.pais_evento ?? null,
                codigo_postal: evento.codigo_postal ?? null,
                diocesis: evento.diocesis ?? null,
                coordinadores_propuestos: evento.coordinadores_propuestos ?? null,
                asesor_propuesto: evento.asesor_propuesto ?? null,
                asesor_voluntario: evento.asesor_voluntario ?? null,
                modalidad: evento.modalidad ?? null,
                notas: evento.notas ?? null,
                casa_retiro_id: (evento as Record<string, unknown>).casa_retiro_id as string | null,
                coordinador_asignado_id: (evento as Record<string, unknown>).coordinador_asignado_id as string | null,
                asesor_asignado_id: (evento as Record<string, unknown>).asesor_asignado_id as string | null,
                beca_inscripcion_total: evento.beca_inscripcion_total ?? false,
                beca_pension_total: evento.beca_pension_total ?? false,
                becado_por: evento.becado_por ?? null,
              }}
              fechasEjecucion={(fechasEjecucion ?? []) as { id: string; fecha_inicio: string; fecha_fin: string }[]}
              casasRetiro={(casasRetiro ?? []) as { id: string; nombre: string; ciudad?: string | null; provincia?: string | null }[]}
              personas={(personasCecistas ?? []) as { id: string; nombre: string; apellido: string }[]}
              coordinadoresRol={coordinadoresRolDisponibles}
              asesoresRol={asesoresRolDisponibles}
              serviciosBusqueda={personasServidoresFamiliares}
            />
          </div>
        </div>
      )}

      {/* Datos Noticias sidebar */}
      {canDatosNoticias && (
        <div>
          <div>
            <DatosNoticiasPannel
              eventoId={id}
              inicial={{
                casa_retiro_id: (evento as Record<string, unknown>).casa_retiro_id as string | null,
                precio: (evento as Record<string, unknown>).precio as number | null,
                pension: (evento as Record<string, unknown>).pension as number | null,
                centralizador_1_persona_id: (evento as Record<string, unknown>).centralizador_1_persona_id as string | null,
                centralizador_1_nombre: (evento as Record<string, unknown>).centralizador_1_nombre as string | null,
                centralizador_1_email: (evento as Record<string, unknown>).centralizador_1_email as string | null,
                centralizador_1_telefono: (evento as Record<string, unknown>).centralizador_1_telefono as string | null,
                centralizador_2_persona_id: (evento as Record<string, unknown>).centralizador_2_persona_id as string | null,
                centralizador_2_nombre: (evento as Record<string, unknown>).centralizador_2_nombre as string | null,
                centralizador_2_email: (evento as Record<string, unknown>).centralizador_2_email as string | null,
                centralizador_2_telefono: (evento as Record<string, unknown>).centralizador_2_telefono as string | null,
                centralizador_3_persona_id: (evento as Record<string, unknown>).centralizador_3_persona_id as string | null,
                centralizador_3_nombre: (evento as Record<string, unknown>).centralizador_3_nombre as string | null,
                centralizador_3_email: (evento as Record<string, unknown>).centralizador_3_email as string | null,
                centralizador_3_telefono: (evento as Record<string, unknown>).centralizador_3_telefono as string | null,
                manuales_stock: (evento as Record<string, unknown>).manuales_stock as number | null,
                manuales_necesarios: (evento as Record<string, unknown>).manuales_necesarios as number | null,
                notas_noticias: (evento as Record<string, unknown>).notas_noticias as string | null,
              }}
              casasRetiro={(casasRetiro ?? []) as { id: string; nombre: string; ciudad?: string | null; provincia?: string | null }[]}
              personas={(personasCecistas ?? []) as { id: string; nombre: string; apellido: string; email?: string | null; telefono?: string | null }[]}
              motivoDevolucion={(evento as Record<string, unknown>).notas_aprobacion_final as string | null}
              canCrearCasaRetiro={!!ctx && canPerform(ctx, 'casas_retiro.create')}
              tieneFlyer={!!ev.flyer_horizontal_url && !!ev.flyer_cuadrado_url}
            />
          </div>
        </div>
      )}

      {/* Aprobación Final sidebar (EqT) */}
      {canAprobacionFinal && (
        <div>
          <div>
            <AprobacionFinalPanel
              eventoId={id}
              tipo={evento.tipo}
              inicial={{
                casa_retiro_id: (evento as Record<string, unknown>).casa_retiro_id as string | null,
                coordinador_asignado_id: (evento as Record<string, unknown>).coordinador_asignado_id as string | null,
                asesor_asignado_id: (evento as Record<string, unknown>).asesor_asignado_id as string | null,
                centralizador_1_persona_id: (evento as Record<string, unknown>).centralizador_1_persona_id as string | null,
                centralizador_1_nombre: (evento as Record<string, unknown>).centralizador_1_nombre as string | null,
                centralizador_1_email: (evento as Record<string, unknown>).centralizador_1_email as string | null,
                centralizador_1_telefono: (evento as Record<string, unknown>).centralizador_1_telefono as string | null,
                centralizador_2_persona_id: (evento as Record<string, unknown>).centralizador_2_persona_id as string | null,
                centralizador_2_nombre: (evento as Record<string, unknown>).centralizador_2_nombre as string | null,
                centralizador_2_email: (evento as Record<string, unknown>).centralizador_2_email as string | null,
                centralizador_2_telefono: (evento as Record<string, unknown>).centralizador_2_telefono as string | null,
                centralizador_3_persona_id: (evento as Record<string, unknown>).centralizador_3_persona_id as string | null,
                centralizador_3_nombre: (evento as Record<string, unknown>).centralizador_3_nombre as string | null,
                centralizador_3_email: (evento as Record<string, unknown>).centralizador_3_email as string | null,
                centralizador_3_telefono: (evento as Record<string, unknown>).centralizador_3_telefono as string | null,
                notas_aprobacion_final: (evento as Record<string, unknown>).notas_aprobacion_final as string | null,
              }}
              casasRetiro={(casasRetiro ?? []) as { id: string; nombre: string; ciudad?: string | null; provincia?: string | null }[]}
              personas={(personasCecistas ?? []) as { id: string; nombre: string; apellido: string; email?: string | null; telefono?: string | null }[]}
              coordinadores={coordinadoresRolDisponibles}
            />
          </div>
        </div>
      )}

      {/* Solicitar Suspensión sidebar (confra/solicitante) */}
      {canSolicitarSuspension && (
        <div>
          <div>
            <SolicitarSuspensionPanel
              eventoId={id}
              inicial={{
                solicitud_suspension_notas: (evento as Record<string, unknown>).solicitud_suspension_notas as string | null,
                solicitud_suspension_fecha: (evento as Record<string, unknown>).solicitud_suspension_fecha as string | null,
              }}
            />
          </div>
        </div>
      )}
      </div>
      )}

      </div>

      {showEquipo && <EquipoRetiroCard integrantes={equipoRetiro} />}

      {/* Interesados — seguimiento de contacto de este evento */}
      {canInteresados && interesadosEvento.length > 0 && (
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-foreground">
              Interesados ({interesadosEvento.length})
            </CardTitle>
            <Link
              href={`/interesados?evento_id=${id}`}
              className="text-sm text-primary hover:underline"
            >
              Ver en Interesados
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {interesadosEvento.map((it) => (
              <InteresadoCard key={(it as { id: string }).id} it={it} mostrarEvento={false} />
            ))}
          </CardContent>
        </Card>
      )}

      {/* Cierre de la Convivencia — visible en finalizado/cerrado a quien tenga acceso */}
      {showCierre && (
        <CierrePanel
          eventoId={id}
          estado={evento.estado}
          eventoInfo={{
            nombre: evento.nombre,
            fecha_inicio: evento.fecha_inicio ?? null,
            confraternidad_nombre: confraternidad?.nombre ?? null,
            lugar: casaRetiro
              ? [casaRetiro.nombre, casaRetiro.ciudad].filter(Boolean).join(', ')
              : (ev.ciudad as string | null) ?? null,
          }}
          canEditar={!!canEditarCierrePanel}
          canVerCarismas={!!canVerCarismasCierre}
          canVerInformeEqt={!!canVerInformeEqtCierre}
          canVerInformeResponsables={!!canVerInformeResponsablesCierre}
          canEditarConfidencial={!!canEditarConfidencial}
          canCerrar={!!canCerrar}
          canSubirFotos={!!canSubirFotos}
          fotos={fotosCierre}
          conviventes={conviventesCierre}
          servidores={servidoresCierre}
          cecistas={cecistasSoloList}
          preguntasEqt={preguntasEqt}
          preguntasResponsables={preguntasResponsables}
          preguntasCarismas={preguntasCarismas}
          canVerInformeEconomico={showIE}
          inicial={{
            cierre_bolso_manuales_completo: (ev.cierre_bolso_manuales_completo as boolean | null) ?? null,
            cierre_manuales_saldo_final: (ev.cierre_manuales_saldo_final as number | null) ?? null,
            cierre_manuales_recibidos_de: (ev.cierre_manuales_recibidos_de as string | null) ?? null,
            cierre_manuales_entrego_a: (ev.cierre_manuales_entrego_a as string | null) ?? null,
            cierre_manuales_notas: (ev.cierre_manuales_notas as string | null) ?? null,
            informe_eqt_respuestas: informeEqtCierre,
            informe_responsables_respuestas: informeResponsablesCierre,
            informe_carismas: carismasCierre,
          }}
        />
      )}
    </div>
  )
}
