import Link from 'next/link'
import { Calendar, Lock, MapPin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { UserContext } from '@/lib/auth/context'
import { createClient } from '@/lib/supabase/server'
import { motivoInscripcionCerrada } from '@/lib/eventos/vigencia-inscripcion'
import { formatDateAR } from '@/lib/utils'
import { QuieroParticiparCecista } from './quiero-participar-cecista'

// Card #118: retiros cortos internos publicados, solo para cecistas (usuarios
// internos). La RLS ya los oculta a anónimos y Participantes.

const ESTADO_LABEL: Record<string, string> = {
  inscripto: 'Estás inscripto',
  en_curso: 'Asististe',
  completado: 'Asististe',
  lista_espera: 'Estás en lista de espera',
}

type RetiroInterno = {
  id: string
  nombre: string
  estado: string
  fecha_inicio: string
  fecha_fin: string
  ciudad: string | null
  provincia_evento: string | null
  flyer_cuadrado_url: string | null
  requiere_inscripcion: boolean
  casa_retiro: { nombre: string } | null
}

export async function RetirosCecistas({ ctx }: { ctx: UserContext }) {
  if (!ctx.es_interno) return null
  const supabase = await createClient()
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })

  const { data } = await supabase
    .from('eventos')
    .select(
      'id, nombre, estado, fecha_inicio, fecha_fin, ciudad, provincia_evento, flyer_cuadrado_url, requiere_inscripcion, casa_retiro:casas_retiro!casa_retiro_id(nombre)',
    )
    // Card #144: en curso sigue visible el día del retiro (p. ej. para ir sin inscripción).
    .in('estado', ['publicado', 'en_curso'])
    .eq('tipo', 'retiro')
    .eq('audiencia', 'cerrado')
    .gte('fecha_fin', hoy)
    .order('fecha_inicio', { ascending: true })

  const retiros = (data ?? []) as unknown as RetiroInterno[]
  if (retiros.length === 0) return null

  const misEstados = new Map<string, { id: string; estado: string }>()
  if (ctx.persona_id) {
    const { data: mias } = await supabase
      .from('evento_participantes')
      .select('id, evento_id, estado_participacion')
      .eq('persona_id', ctx.persona_id)
      .in('evento_id', retiros.map(r => r.id))
      .neq('estado_participacion', 'cancelado')
    for (const p of mias ?? []) misEstados.set(p.evento_id, { id: p.id, estado: p.estado_participacion })
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-foreground">
          <Lock className="h-5 w-5 text-primary" />
          Retiros para cecistas
        </CardTitle>
        <CardDescription>Retiros internos de la comunidad. No se publican en la web.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {retiros.map(r => {
            const lugar = r.casa_retiro?.nombre ?? ([r.ciudad, r.provincia_evento].filter(Boolean).join(', ') || null)
            const miEstado = misEstados.get(r.id)
            const cerrada = motivoInscripcionCerrada(r)
            return (
              <li key={r.id} className="flex flex-col overflow-hidden rounded-xl border border-border">
                {r.flyer_cuadrado_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.flyer_cuadrado_url} alt={`Flyer de ${r.nombre}`} className="aspect-square w-full object-cover" />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center bg-muted px-4 text-center text-sm font-medium text-muted-foreground">
                    {r.nombre}
                  </div>
                )}
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <Link href={`/e/${r.id}`} className="font-semibold leading-snug text-foreground hover:underline">
                    {r.nombre}
                  </Link>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    {formatDateAR(r.fecha_inicio)} — {formatDateAR(r.fecha_fin)}
                  </p>
                  {lugar && (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {lugar}
                    </p>
                  )}
                  <div className="mt-auto pt-2">
                    {!r.requiere_inscripcion ? (
                      <p className="text-sm text-muted-foreground">No requiere inscripción: andá directamente, se toma asistencia el día del retiro.</p>
                    ) : miEstado?.estado === 'interesado' ? (
                      cerrada ? (
                        <p className="text-sm text-muted-foreground">{cerrada}</p>
                      ) : (
                        <div className="space-y-1.5">
                          <Button asChild className="w-full">
                            <Link href={`/pago/${miEstado.id}`}>Completar inscripción</Link>
                          </Button>
                          <p className="text-xs text-muted-foreground">Empezaste la inscripción y falta terminarla.</p>
                        </div>
                      )
                    ) : miEstado ? (
                      <p className="text-sm font-medium text-green-700 dark:text-green-400">{ESTADO_LABEL[miEstado.estado] ?? miEstado.estado}</p>
                    ) : cerrada ? (
                      <p className="text-sm text-muted-foreground">{cerrada}</p>
                    ) : ctx.persona_id ? (
                      <QuieroParticiparCecista eventoId={r.id} />
                    ) : (
                      <p className="text-sm text-muted-foreground">Tu usuario no está vinculado a una persona.</p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
