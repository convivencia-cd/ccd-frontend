'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tag, ArrowLeft, Users, FileText, Plus, Trash2, UsersRound } from 'lucide-react'

interface Ministerio {
  id: string
  nombre: string
}

interface Pregunta {
  id: string
  texto: string
}

// Un módulo de preguntas por informe del cierre. `campo` es la columna de tipos_eventos.
const MODULOS_PREGUNTAS = [
  {
    campo: 'preguntas_informe_responsables',
    titulo: 'Preguntas del Informe para Responsables',
    ayuda: 'El coordinador las responde al cerrar cada retiro de este tipo. Las ve quien tenga el permiso "Ver Informe de la CcD para Responsables".',
  },
  {
    campo: 'preguntas_informe',
    titulo: 'Preguntas del Informe para Equipo Timón',
    ayuda: 'El coordinador las responde al cerrar cada retiro de este tipo. Las ve quien tenga el permiso "Ver Informe de la CcD para Equipo Timón".',
  },
  {
    campo: 'preguntas_carismas',
    titulo: 'Preguntas de la Planilla de Carismas',
    ayuda: 'El coordinador las responde por cada servidor del equipo. Si no hay preguntas, la planilla es un texto libre por servidor.',
  },
] as const

type CampoPreguntas = (typeof MODULOS_PREGUNTAS)[number]['campo']

export default function EditarTipoEventoForm() {
  const router = useRouter()
  const params = useParams()
  const id = params.id as string

  const [loading, setLoading] = useState(false)
  const [loadingData, setLoadingData] = useState(true)
  const [loadingRoles, setLoadingRoles] = useState(true)
  const [error, setError] = useState('')
  const [formData, setFormData] = useState({
    nombre: '',
    categoria: 'convivencia',
    alcance: 'interno',
    requiere_discernimiento_confra: false,
    requiere_discernimiento_eqt: false,
    requisitos: '',
    precio_inscripcion: '',
    precio_pension: '',
    activo: true,
  })
  const [rolesOpciones, setRolesOpciones] = useState<Ministerio[]>([])
  const [rolesSeleccionados, setRolesSeleccionados] = useState<Set<string>>(new Set())
  const [preguntas, setPreguntas] = useState<Record<CampoPreguntas, Pregunta[]>>({
    preguntas_informe_responsables: [],
    preguntas_informe: [],
    preguntas_carismas: [],
  })
  const [nombresGrupos, setNombresGrupos] = useState<string[]>([])

  useEffect(() => {
    fetch(`/api/tipos-eventos/${id}`)
      .then(res => res.json())
      .then(data => {
        if (data) {
          setFormData({
            nombre: data.nombre ?? '',
            categoria: data.categoria ?? 'convivencia',
            alcance: data.alcance ?? 'interno',
            requiere_discernimiento_confra: data.requiere_discernimiento_confra ?? false,
            requiere_discernimiento_eqt: data.requiere_discernimiento_eqt ?? false,
            requisitos: data.requisitos ?? '',
            precio_inscripcion: data.precio_inscripcion != null ? String(data.precio_inscripcion) : '',
            precio_pension: data.precio_pension != null ? String(data.precio_pension) : '',
            activo: data.activo ?? true,
          })
          const lista = (v: unknown): Pregunta[] => (Array.isArray(v) ? v : [])
          setPreguntas({
            preguntas_informe_responsables: lista(data.preguntas_informe_responsables),
            preguntas_informe: lista(data.preguntas_informe),
            preguntas_carismas: lista(data.preguntas_carismas),
          })
          setNombresGrupos(
            Array.isArray(data.nombres_grupos) ? data.nombres_grupos.map((n: unknown) => String(n)) : []
          )
        }
        setLoadingData(false)
      })
      .catch(() => {
        setError('No se pudo cargar el tipo de retiro')
        setLoadingData(false)
      })

    fetch(`/api/tipos-eventos/${id}/roles-solicitantes`)
      .then(res => res.json())
      .then(data => {
        setRolesOpciones(data.opciones ?? [])
        setRolesSeleccionados(new Set(data.seleccionados ?? []))
        setLoadingRoles(false)
      })
      .catch(() => setLoadingRoles(false))
  }, [id])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target
    const checked = (e.target as HTMLInputElement).checked
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
      // Card #118: los retiros cortos son Interno o Abierto; mixto equivale a abierto.
      ...(name === 'categoria' && value === 'retiro' && prev.alcance === 'mixto' ? { alcance: 'abierto' } : {}),
    }))
  }

  const addPregunta = (campo: CampoPreguntas) =>
    setPreguntas(prev => ({ ...prev, [campo]: [...prev[campo], { id: crypto.randomUUID(), texto: '' }] }))
  const updatePregunta = (campo: CampoPreguntas, pid: string, texto: string) =>
    setPreguntas(prev => ({ ...prev, [campo]: prev[campo].map(p => (p.id === pid ? { ...p, texto } : p)) }))
  const removePregunta = (campo: CampoPreguntas, pid: string) =>
    setPreguntas(prev => ({ ...prev, [campo]: prev[campo].filter(p => p.id !== pid) }))

  const addNombreGrupo = () => setNombresGrupos(prev => [...prev, ''])
  const updateNombreGrupo = (i: number, nombre: string) =>
    setNombresGrupos(prev => prev.map((n, idx) => (idx === i ? nombre : n)))
  const removeNombreGrupo = (i: number) => setNombresGrupos(prev => prev.filter((_, idx) => idx !== i))

  const toggleRol = (ministerioId: string) => {
    setRolesSeleccionados(prev => {
      const next = new Set(prev)
      if (next.has(ministerioId)) next.delete(ministerioId)
      else next.add(ministerioId)
      return next
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const [resForm, resRoles] = await Promise.all([
        fetch(`/api/tipos-eventos/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...formData,
            preguntas_informe_responsables: preguntas.preguntas_informe_responsables.filter(p => p.texto.trim()),
            preguntas_informe: preguntas.preguntas_informe.filter(p => p.texto.trim()),
            preguntas_carismas: preguntas.preguntas_carismas.filter(p => p.texto.trim()),
            nombres_grupos: nombresGrupos.map(n => n.trim()).filter(Boolean),
          }),
        }),
        fetch(`/api/tipos-eventos/${id}/roles-solicitantes`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ministerio_ids: Array.from(rolesSeleccionados) }),
        }),
      ])

      if (!resForm.ok) {
        const { error: apiError } = await resForm.json()
        throw new Error(apiError ?? 'Error al guardar')
      }
      if (!resRoles.ok) {
        const { error: apiError } = await resRoles.json()
        throw new Error(apiError ?? 'Error al guardar roles')
      }

      router.push('/tipos-eventos')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error inesperado')
    } finally {
      setLoading(false)
    }
  }

  if (loadingData) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground text-sm">
        Cargando...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/tipos-eventos">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Volver
          </Link>
        </Button>
        <Tag className="h-7 w-7 text-primary" />
        <h1 className="text-2xl font-bold">Editar Tipo de Retiro</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Datos del tipo</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {error && (
                <p className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="nombre">
                  Nombre <span className="text-destructive">*</span>
                </label>
                <input
                  id="nombre"
                  name="nombre"
                  type="text"
                  required
                  value={formData.nombre}
                  onChange={handleChange}
                  placeholder="Ej: Convivencia con Dios"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="categoria">
                    Categoría <span className="text-destructive">*</span>
                  </label>
                  <select
                    id="categoria"
                    name="categoria"
                    required
                    value={formData.categoria}
                    onChange={handleChange}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="convivencia">Convivencia</option>
                    <option value="retiro">Retiro corto</option>
                    <option value="taller">Taller</option>
                    <option value="encuentro">Encuentro</option>
                    <option value="otro">Otro</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="alcance">
                    Alcance <span className="text-destructive">*</span>
                  </label>
                  <select
                    id="alcance"
                    name="alcance"
                    required
                    value={formData.alcance}
                    onChange={handleChange}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="interno">Interno</option>
                    <option value="abierto">Abierto</option>
                    {formData.categoria !== 'retiro' && <option value="mixto">Mixto</option>}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium">Estado</p>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    name="activo"
                    checked={formData.activo}
                    onChange={handleChange}
                    className="h-4 w-4 rounded border-input"
                  />
                  <span className="text-sm">Activo (disponible para elegir al crear retiros)</span>
                </label>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium">Discernimiento requerido</p>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    name="requiere_discernimiento_confra"
                    checked={formData.requiere_discernimiento_confra}
                    onChange={handleChange}
                    className="h-4 w-4 rounded border-input"
                  />
                  <span className="text-sm">Requiere discernimiento Confraternidad</span>
                </label>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    name="requiere_discernimiento_eqt"
                    checked={formData.requiere_discernimiento_eqt}
                    onChange={handleChange}
                    className="h-4 w-4 rounded border-input"
                  />
                  <span className="text-sm">Requiere discernimiento Equipo Timón</span>
                </label>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="requisitos">
                  Requisitos a considerar
                </label>
                <textarea
                  id="requisitos"
                  name="requisitos"
                  rows={4}
                  value={formData.requisitos}
                  onChange={handleChange}
                  placeholder="Descripción de requisitos o condiciones especiales..."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="precio_inscripcion">
                    Valor de inscripción estándar
                  </label>
                  <input
                    id="precio_inscripcion"
                    name="precio_inscripcion"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.precio_inscripcion}
                    onChange={handleChange}
                    placeholder="Sin valor estándar"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="precio_pension">
                    Valor de pensión estándar
                  </label>
                  <input
                    id="precio_pension"
                    name="precio_pension"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.precio_pension}
                    onChange={handleChange}
                    placeholder="Sin valor estándar"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  Se copian automáticamente al crear un retiro de este tipo y después se pueden cambiar en cada retiro.
                  Cambiarlos acá no modifica los retiros ya creados.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="max-w-2xl">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">Roles que pueden solicitar este tipo</CardTitle>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Solo los roles con el permiso "Solicitar retiros" están disponibles aquí.
            </p>
          </CardHeader>
          <CardContent>
            {loadingRoles ? (
              <p className="text-sm text-muted-foreground py-2">Cargando roles...</p>
            ) : rolesOpciones.length === 0 ? (
              <p className="text-sm text-muted-foreground py-2">
                No hay roles con el permiso "Solicitar retiros" configurado.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {rolesOpciones.map((rol) => (
                  <label
                    key={rol.id}
                    className="flex items-center gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={rolesSeleccionados.has(rol.id)}
                      onChange={() => toggleRol(rol.id)}
                      className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                    />
                    <span className="text-sm font-medium">{rol.nombre}</span>
                  </label>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {MODULOS_PREGUNTAS.map(({ campo, titulo, ayuda }) => (
          <Card key={campo} className="max-w-2xl">
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">{titulo}</CardTitle>
              </div>
              <p className="text-xs text-muted-foreground mt-1">{ayuda}</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {preguntas[campo].length === 0 && (
                  <p className="text-sm text-muted-foreground">No hay preguntas definidas todavía.</p>
                )}
                {preguntas[campo].map((p, i) => (
                  <div key={p.id} className="flex items-start gap-2">
                    <span className="mt-2 text-xs text-muted-foreground w-5 shrink-0">{i + 1}.</span>
                    <textarea
                      rows={2}
                      value={p.texto}
                      onChange={e => updatePregunta(campo, p.id, e.target.value)}
                      placeholder="Escribí la pregunta..."
                      className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                    />
                    <button
                      type="button"
                      onClick={() => removePregunta(campo, p.id)}
                      className="mt-2 text-destructive hover:opacity-70"
                      title="Eliminar pregunta"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => addPregunta(campo)} className="gap-1">
                  <Plus className="h-4 w-4" /> Agregar pregunta
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        <Card className="max-w-2xl">
          <CardHeader>
            <div className="flex items-center gap-2">
              <UsersRound className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">Nombres de Grupo</CardTitle>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              De esta lista se eligen los nombres al armar los grupos de cada retiro de este tipo (ej.: Jerusalem).
              Dentro de un mismo retiro cada nombre se usa una sola vez.
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {nombresGrupos.length === 0 && (
                <p className="text-sm text-muted-foreground">No hay nombres de grupo definidos todavía.</p>
              )}
              {nombresGrupos.map((nombre, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-xs text-muted-foreground">{i + 1}.</span>
                  <input
                    value={nombre}
                    onChange={e => updateNombreGrupo(i, e.target.value)}
                    placeholder="Jerusalem"
                    className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <button
                    type="button"
                    onClick={() => removeNombreGrupo(i)}
                    className="text-destructive hover:opacity-70"
                    title="Eliminar nombre"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addNombreGrupo} className="gap-1">
                <Plus className="h-4 w-4" /> Agregar nombre
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="max-w-2xl flex gap-3">
          <Button type="submit" disabled={loading}>
            {loading ? 'Guardando...' : 'Guardar cambios'}
          </Button>
          <Button asChild variant="outline">
            <Link href="/tipos-eventos">Cancelar</Link>
          </Button>
        </div>
      </form>
    </div>
  )
}
