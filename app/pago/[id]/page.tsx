import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { PagoStepper, type DatosPago, type PersonaDatos } from './_components/pago-stepper'
import { hayCuentaCobroCentral, obtenerDatosTransferenciaCentral } from '@/lib/mercadopago/org-account'
import {
  cargarEventosRealizados,
  cargarInscripcionDatos,
  cargarTiposEventosRealizables,
} from '@/lib/eventos/inscripcion-datos-server'
import { nombreLegible } from '@/lib/personas/eventos-realizados'
import { motivoInscripcionCerrada } from '@/lib/eventos/vigencia-inscripcion'
import { saldoInscripcion } from '@/lib/eventos/saldo'
import type { DiocesisRow } from '@/components/diocesis-field'

// El precio, los datos de la persona y el estado del pago cambian fuera de
// esta página (centralizador, webhook de Mercado Pago) — nunca cachear.
export const dynamic = 'force-dynamic'

const PAGO_BANNER: Record<
  string,
  { icon: typeof CheckCircle2; wrap: string; icono: string; titulo: string; mensaje: string }
> = {
  success: {
    icon: CheckCircle2,
    wrap: 'border-green-200 bg-green-50',
    icono: 'text-green-600',
    titulo: '¡Pago confirmado!',
    mensaje: 'Recibimos tu pago y tu lugar quedó reservado. ¡Te esperamos!',
  },
  pending: {
    icon: Clock,
    wrap: 'border-amber-200 bg-amber-50',
    icono: 'text-amber-600',
    titulo: 'Pago en proceso',
    mensaje: 'Tu pago está siendo procesado. En cuanto se acredite, vas a quedar inscripto.',
  },
  failure: {
    icon: XCircle,
    wrap: 'border-red-200 bg-red-50',
    icono: 'text-red-600',
    titulo: 'El pago no se completó',
    mensaje: 'Algo falló al procesar el pago. Podés volver a intentarlo desde acá abajo.',
  },
}

function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-50 border-b border-border bg-white/95 backdrop-blur supports-backdrop-filter:bg-white/80">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/logoccd.jpeg" alt="Convivencia con Dios" width={32} height={32} className="rounded-md" priority />
            <span className="text-sm font-semibold text-foreground" translate="no">Convivencia con Dios</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 bg-background">
        <div className="mx-auto max-w-2xl px-4 py-8">{children}</div>
      </main>

      <footer className="px-4 py-8 text-center text-sm text-white/80" style={{ backgroundColor: '#1B3A4C' }}>
        <p className="font-medium text-white mb-1" translate="no">Convivencia con Dios</p>
        <p>© {new Date().getFullYear()} Todos los derechos reservados.</p>
      </footer>
    </div>
  )
}

export default async function PagoInscripcionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ pago?: string }>
}) {
  const { id } = await params
  const { pago } = await searchParams
  const banner = pago ? PAGO_BANNER[pago] : undefined

  // Página pública sin sesión: la credencial es el UUID del participante que
  // viajó en el mail. Cliente de servicio porque ni personas ni organizaciones
  // tienen lectura anónima.
  const supabase = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const { data: participante } = await supabase
    .from('evento_participantes')
    .select(`
      id, estado_participacion, valor_inscripcion, beca_inscripcion,
      persona:personas!persona_id(
        id, nombre, apellido, email, telefono, tipo_documento, documento,
        fecha_nacimiento, direccion, direccion_nro, localidad, codigo_postal, provincia, pais,
        apodo, sexo, estado_vida, nacionalidad, nivel_estudios, ocupacion, diocesis,
        estado_eclesial, estado_eclesial_rango, institucion_religiosa,
        formacion_religiosa, participacion_grupos_iglesia, accion_social
      ),
      evento:eventos!evento_id(
        id, nombre, estado, fecha_inicio, fecha_fin, precio, beca_inscripcion_total, ciudad, provincia_evento,
        casa_retiro:casas_retiro!casa_retiro_id(nombre)
      )
    `)
    .eq('id', id)
    .maybeSingle()

  if (!participante) notFound()

  const persona = participante.persona as unknown as PersonaDatos | null
  const evento = participante.evento as unknown as {
    id: string
    nombre: string
    estado: string | null
    fecha_inicio: string | null
    fecha_fin: string | null
    precio: number | null
    beca_inscripcion_total: boolean | null
    ciudad: string | null
    provincia_evento: string | null
    casa_retiro: { nombre: string } | null
  } | null

  if (!persona || !evento) notFound()

  const { data: pagoRow } = await supabase
    .from('pagos')
    .select('id, estado_pago, medio_pago')
    .eq('evento_participante_id', id)
    .eq('concepto', 'inscripcion')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const dadoDeBaja = participante.estado_participacion === 'cancelado'
  const yaInscripto = !dadoDeBaja && participante.estado_participacion !== 'interesado'
  const yaPago = pagoRow?.estado_pago === 'confirmado'
  const comprobanteEnRevision = pagoRow?.estado_pago === 'pendiente' && pagoRow?.medio_pago === 'transferencia'

  const lugar = [evento.casa_retiro?.nombre, evento.ciudad, evento.provincia_evento].filter(Boolean).join(', ')

  // Card #111: el link vence cuando arranca el retiro (o si la persona fue dada de baja).
  const cerrada = dadoDeBaja
    ? 'Tu inscripción a este retiro fue dada de baja. Si creés que es un error, comunicate con los organizadores.'
    : yaInscripto || yaPago
      ? null
      : motivoInscripcionCerrada(evento)
  if (cerrada) {
    return (
      <PublicShell>
        <div className="rounded-xl border border-border bg-muted/40 p-6 text-center">
          <Clock className="mx-auto h-12 w-12 text-muted-foreground" />
          <h1 className="mt-4 text-xl font-bold text-foreground">Este link ya no está vigente</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Hola {persona.nombre}, {cerrada.charAt(0).toLowerCase() + cerrada.slice(1)}
          </p>
        </div>
        <div className="mt-6 text-center">
          <Link href={`/e/${evento.id}`} className="text-sm text-[#F08020] hover:underline">
            Ver el detalle del retiro
          </Link>
        </div>
      </PublicShell>
    )
  }

  if (yaInscripto || yaPago) {
    return (
      <PublicShell>
        <div className="rounded-xl border border-green-200 bg-green-50 p-6 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
          <h1 className="mt-4 text-xl font-bold text-foreground">Tu inscripción ya está registrada</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Hola {persona.nombre}, ya tenemos tu lugar confirmado para <strong>{evento.nombre}</strong>. Si tenés
            dudas, escribinos y te ayudamos.
          </p>
        </div>
        <div className="mt-6 text-center">
          <Link href={`/e/${evento.id}`} className="text-sm text-[#F08020] hover:underline">
            Ver el detalle del retiro
          </Link>
        </div>
      </PublicShell>
    )
  }

  // Las inscripciones se cobran siempre en la cuenta central (Equipo Timón),
  // tanto por Mercado Pago como por transferencia.
  const [mpDisponible, datosPago, inscripcionDatos, tiposRealizables, eventosRealizados, { data: diocesis }] = await Promise.all([
    hayCuentaCobroCentral(),
    obtenerDatosTransferenciaCentral() as Promise<DatosPago | null>,
    // Lo que la persona ya respondió, si vuelve a abrir el link antes de pagar.
    cargarInscripcionDatos(id),
    // Checklist de convivencias/retiros/talleres realizados: mismo catálogo y
    // misma tabla que el perfil del cecista.
    cargarTiposEventosRealizables(),
    cargarEventosRealizados(persona.id),
    // Catálogo de diócesis: la RLS no deja leerlo sin sesión, así que el
    // desplegable lo recibe desde acá.
    supabase.from('diocesis').select('nombre, pais, provincia').eq('estado', 'activa').order('nombre'),
  ])

  const BannerIcon = banner?.icon

  return (
    <PublicShell>
      {banner && BannerIcon && (
        <div className={`mb-6 flex items-start gap-3 rounded-xl border p-4 ${banner.wrap}`}>
          <BannerIcon className={`mt-0.5 h-5 w-5 shrink-0 ${banner.icono}`} />
          <div>
            <p className="font-semibold text-foreground">{banner.titulo}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{banner.mensaje}</p>
          </div>
        </div>
      )}

      <PagoStepper
        participanteId={id}
        persona={persona}
        evento={{
          id: evento.id,
          nombre: evento.nombre,
          fechaInicio: evento.fecha_inicio,
          fechaFin: evento.fecha_fin,
          lugar: lugar || null,
          // Card #118: lo que le toca pagar a esta persona; 0 = sin pago.
          monto: saldoInscripcion(evento, participante),
        }}
        mpDisponible={mpDisponible}
        datosPago={datosPago}
        comprobanteEnRevision={comprobanteEnRevision}
        inscripcionInicial={inscripcionDatos}
        tiposRealizables={tiposRealizables.map((t) => ({ id: t.id, nombre: nombreLegible(t.nombre) }))}
        eventosRealizados={eventosRealizados}
        diocesis={(diocesis ?? []) as DiocesisRow[]}
      />
    </PublicShell>
  )
}
