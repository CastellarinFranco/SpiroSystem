-- Sincronizar secuencia con el maximo numero_pedido ya existente en PostgreSQL/Neon
SELECT setval(
    'seq_pedidos_numero_pedido',
    COALESCE((SELECT MAX(numero_pedido) FROM pedidos), 0) + 1,
    false
);
