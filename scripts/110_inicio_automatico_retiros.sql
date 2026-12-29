-- ============================================================
-- Migración 110: paso automático de Publicado a En curso (card #144).
--
-- 1. Función iniciar_eventos_del_dia(): pasa a 'en_curso' todo evento
--    'publicado' cuya fecha de inicio ya llegó (fecha de Argentina). Es el
--    mismo cambio que hace el botón "Iniciar Retiro" de Gestión, que sigue
--    funcionando para iniciarlo a mano antes.
-- 2. Tarea programada (pg_cron) que la corre cada hora, al minuto 5.
-- 3. Lectura pública de eventos en curso, finalizados y cerrados, para que
--    la home los siga mostrando ("Retiros en curso" y "Retiros anteriores").
--    Igual que en la 108, los retiros cortos internos quedan afuera.
-- 4. Corre la función una vez: corrige los publicados que ya empezaron.
--
-- El paso automático NO manda el mail de cambio de estado (nadie hizo la
-- acción). El manual sí, como siempre.
--
-- Idempotente: se puede correr más de una vez.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.iniciar_eventos_del_dia()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  hoy date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  cantidad integer;
BEGIN
  UPDATE public.eventos
     SET estado = 'en_curso',
         -- Inicio real: el que haya cargado alguien, o el comienzo del día de inicio.
         fecha_inicio_real = COALESCE(
           fecha_inicio_real,
           fecha_inicio::timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires'
         )
   WHERE estado = 'publicado'
     AND fecha_inicio IS NOT NULL
     AND fecha_inicio <= hoy;
  GET DIAGNOSTICS cantidad = ROW_COUNT;
  RETURN cantidad;
END;
$$;

COMMENT ON FUNCTION public.iniciar_eventos_del_dia() IS
  'Card #144: pasa a en_curso los eventos publicados cuya fecha de inicio ya llegó. La corre pg_cron cada hora.';

-- Solo la corre la tarea programada (y quien tenga acceso al SQL Editor).
REVOKE ALL ON FUNCTION public.iniciar_eventos_del_dia() FROM PUBLIC, anon, authenticated;

-- Con el mismo nombre, cron.schedule actualiza la tarea en vez de duplicarla.
SELECT cron.schedule(
  'iniciar-eventos-del-dia',
  '5 * * * *',
  'SELECT public.iniciar_eventos_del_dia()'
);

BEGIN;

DROP POLICY IF EXISTS "public_read_en_curso_y_anteriores" ON public.eventos;
CREATE POLICY "public_read_en_curso_y_anteriores" ON public.eventos
  FOR SELECT
  TO anon, authenticated
  USING (
    estado IN ('en_curso', 'finalizado', 'cerrado')
    AND (tipo IS DISTINCT FROM 'retiro' OR audiencia IS DISTINCT FROM 'cerrado')
  );

COMMIT;

-- Corrige ahora los que quedaron publicados con la fecha ya pasada.
SELECT public.iniciar_eventos_del_dia() AS eventos_pasados_a_en_curso;

NOTIFY pgrst, 'reload schema';

-- Verificación:
--   SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'iniciar-eventos-del-dia';
--   SELECT estado, count(*) FROM public.eventos GROUP BY estado;
--   (no tiene que quedar ningún 'publicado' con fecha_inicio pasada)
