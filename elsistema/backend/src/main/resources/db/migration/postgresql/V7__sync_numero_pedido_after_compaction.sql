-- Resincronizar secuencia de numero_pedido tras compactacion de huecos en PostgreSQL/Neon
SELECT setval(
    'seq_pedidos_numero_pedido',
    COALESCE((SELECT MAX(numero_pedido) FROM pedidos WHERE activo = TRUE), 0) + 1,
    false
);
