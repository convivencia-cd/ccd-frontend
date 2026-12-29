-- ============================================================
-- Migración 107: retiros cortos, etapa 1 (card #118).
--
-- CORRER ANTES DE DESPLEGAR: la ficha y la edición del retiro leen
-- eventos.requiere_inscripcion; sin la columna, la ficha da 404.
--
-- 1. eventos.requiere_inscripcion: un retiro corto interno puede prescindir de
--    la inscripción (ej. Jornada de Irradiación). Todo lo demás la requiere.
-- 2. Retiros cortos existentes: hasta hoy el alta no guardaba la audiencia y
--    todos quedaban en 'cerrado' por defecto. Los que ya fueron públicos
--    pasan a 'abierto', para no desaparecer de la web en la etapa 2; los que
--    están en trámite toman el alcance de su tipo. Convivencias, talleres y
--    encuentros no se tocan.
-- 3. Tipos de retiro corto 'mixto' → 'abierto' (significan lo mismo).
--
-- Los puntos 2 y 3 corren UNA sola vez (al crear la columna): repetir el script
-- no pisa los internos cargados después.
--
-- Para ver antes qué va a cambiar:
--   SELECT e.id, e.nombre, e.estado, e.audiencia, t.alcance
--     FROM public.eventos e LEFT JOIN public.tipos_eventos t ON t.id = e.tipo_evento_id
--    WHERE e.tipo = 'retiro' ORDER BY e.fecha_inicio;
-- ============================================================

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'eventos'
       AND column_name = 'requiere_inscripcion'
  ) THEN
    ALTER TABLE public.eventos
      ADD COLUMN requiere_inscripcion BOOLEAN NOT NULL DEFAULT TRUE;

    UPDATE public.eventos
       SET audiencia = 'abierto'
     WHERE tipo = 'retiro'
       AND audiencia IS DISTINCT FROM 'abierto'
       AND estado IN ('publicado', 'en_curso', 'finalizado', 'cerrado', 'suspendido');

    UPDATE public.eventos e
       SET audiencia = 'abierto'
      FROM public.tipos_eventos t
     WHERE t.id = e.tipo_evento_id
       AND e.tipo = 'retiro'
       AND e.audiencia IS DISTINCT FROM 'abierto'
       AND t.alcance IN ('abierto', 'mixto');

    UPDATE public.tipos_eventos
       SET alcance = 'abierto'
     WHERE categoria = 'retiro' AND alcance = 'mixto';
  END IF;
END $$;

COMMENT ON COLUMN public.eventos.requiere_inscripcion IS
  'FALSE solo en retiros cortos internos sin inscripción previa (card #118).';

COMMIT;

NOTIFY pgrst, 'reload schema';
