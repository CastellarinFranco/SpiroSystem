-- Indices unicos parciales e indices operativos exclusivos de PostgreSQL (Neon)

CREATE UNIQUE INDEX ux_clientes_whatsapp_activo
    ON clientes (whatsapp)
    WHERE whatsapp IS NOT NULL AND activo = TRUE;

CREATE UNIQUE INDEX ux_clientes_instagram_activo
    ON clientes (LOWER(instagram))
    WHERE instagram IS NOT NULL AND activo = TRUE;

CREATE INDEX idx_modelos_nombre_activo
    ON modelos (LOWER(nombre))
    WHERE activo = TRUE;

CREATE INDEX idx_pedidos_estado_fecha
    ON pedidos (estado, fecha_solicitado)
    WHERE activo = TRUE;

CREATE INDEX idx_pagos_pedido_fk_activo
    ON pagos_pedido (pedido_id)
    WHERE activo = TRUE;

CREATE INDEX idx_trabajos_estado_activo
    ON trabajos_impresion (estado)
    WHERE activo = TRUE;
