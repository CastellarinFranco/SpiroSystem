-- 1. Retirar PROBLEMA_DETECTADO de trabajos_impresion (no se registran fallos de impresion)
UPDATE trabajos_impresion
SET resultado_bitacora = NULL
WHERE resultado_bitacora = 'PROBLEMA_DETECTADO';

ALTER TABLE trabajos_impresion
    DROP CONSTRAINT chk_trabajos_resultado;

ALTER TABLE trabajos_impresion
    ADD CONSTRAINT chk_trabajos_resultado CHECK (
        resultado_bitacora IS NULL OR resultado_bitacora IN ('BIEN', 'CON_DETALLES')
    );

-- 2. Secuencia atomica para numeracion automatica de pedidos
CREATE SEQUENCE seq_pedidos_numero_pedido START WITH 1 INCREMENT BY 1;
