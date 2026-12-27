-- Permitir numero_pedido NULL en pedidos eliminados (baja logica) y compactar huecos existentes
ALTER TABLE pedidos
    ALTER COLUMN numero_pedido DROP NOT NULL;

-- Los pedidos eliminados no conservan numero_pedido
UPDATE pedidos
SET numero_pedido = NULL
WHERE activo = FALSE;

-- Desplazar temporalmente los numeros activos para evitar colisiones de UNIQUE al renumerar
UPDATE pedidos
SET numero_pedido = numero_pedido + 1000000
WHERE activo = TRUE
  AND numero_pedido IS NOT NULL;

-- Reasignar numeracion correlativa continua 1..N preservando el orden original
UPDATE pedidos p
SET numero_pedido = (
    SELECT r.rn
    FROM (
        SELECT id, ROW_NUMBER() OVER (ORDER BY numero_pedido ASC, id ASC) AS rn
        FROM pedidos
        WHERE activo = TRUE
    ) r
    WHERE r.id = p.id
)
WHERE p.activo = TRUE;
