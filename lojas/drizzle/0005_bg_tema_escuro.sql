-- BG Imports passa para o tema escuro da Infinite (joalheria), a pedido do dono (05/12/2026).
-- Só muda se ainda estiver no tema claro de relojoaria: uma escolha feita depois no painel é respeitada.
UPDATE "lojas" SET "tema" = 'joalheria', "cor_primaria" = '#0b0b0c', "cor_destaque" = '#b89a67'
WHERE "slug" = 'bg-imports' AND "tema" = 'relojoaria';
--> statement-breakpoint
-- A BG vende só relógios: some do menu toda coleção vazia que não seja de relógios.
DELETE FROM "categorias" c
USING "lojas" l
WHERE c."loja_id" = l."id" AND l."slug" = 'bg-imports'
  AND c."slug" NOT LIKE 'relogio%'
  AND NOT EXISTS (SELECT 1 FROM "produtos" p WHERE p."categoria_id" = c."id");
