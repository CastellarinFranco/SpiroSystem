-- Indice parcial para acelerar filtros de entregas de la semana, atrasados y orden por fecha estimada
CREATE INDEX IF NOT EXISTS idx_pedidos_fecha_estimada_activo
    ON pedidos (fecha_estimada)
    WHERE activo = TRUE;
