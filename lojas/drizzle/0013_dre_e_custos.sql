-- Feita para rodar em qualquer banco: num banco novo cria tudo; na VPS, onde uma versão anterior da DRE
-- (0012_dre_e_custos) já rodou, pula o que existe. Também repete, sem duplicar, a conta do cliente (0012):
-- como a DRE antiga tinha data mais nova, o Drizzle pularia a 0012 nesse banco.
CREATE TABLE IF NOT EXISTS "sessoes_clientes" (
	"id" text PRIMARY KEY NOT NULL,
	"cliente_id" integer NOT NULL,
	"loja_id" integer NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN IF NOT EXISTS "senha_hash" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN IF NOT EXISTS "conta_criada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN IF NOT EXISTS "aceite_privacidade_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN IF NOT EXISTS "enderecos" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "sessoes_clientes" ADD CONSTRAINT "sessoes_clientes_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "sessoes_clientes" ADD CONSTRAINT "sessoes_clientes_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sessoes_clientes_cliente" ON "sessoes_clientes" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clientes_loja_email" ON "clientes" USING btree ("loja_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "clientes_conta_email" ON "clientes" USING btree ("loja_id","email") WHERE "clientes"."senha_hash" is not null;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "custo_historico" (
	"id" serial PRIMARY KEY NOT NULL,
	"loja_id" integer NOT NULL,
	"variante_id" integer NOT NULL,
	"custo_anterior_centavos" integer NOT NULL,
	"custo_novo_centavos" integer NOT NULL,
	"origem" text NOT NULL,
	"nota" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "loja_custos" (
	"loja_id" integer PRIMARY KEY NOT NULL,
	"config" jsonb DEFAULT '{"taxaCartaoBp":0,"taxaPixMpBp":0,"taxaBoletoBp":0,"taxaPixDiretoBp":0,"taxaMarketplaceBp":0,"impostoBp":0,"embalagemCentavos":0,"insumosPorPecaCentavos":0,"comissaoBp":0,"comissaoSoForaDoSite":true,"freteGratisCentavos":0,"custosFixos":[]}'::jsonb NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN IF NOT EXISTS "mp_tipo_pagamento" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN IF NOT EXISTS "taxa_pagamento_centavos" integer;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "custo_historico" ADD CONSTRAINT "custo_historico_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "custo_historico" ADD CONSTRAINT "custo_historico_variante_id_variantes_id_fk" FOREIGN KEY ("variante_id") REFERENCES "public"."variantes"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "loja_custos" ADD CONSTRAINT "loja_custos_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "custo_historico_variante" ON "custo_historico" USING btree ("variante_id","criado_em");--> statement-breakpoint
-- Infinite: valores da aba CONFIG.-INSUMOS da planilha (insumos por peça, comissão das vendedoras e custos fixos do mês)
INSERT INTO "loja_custos" ("loja_id", "config") SELECT "id", '{"taxaCartaoBp": 0, "taxaPixMpBp": 0, "taxaBoletoBp": 0, "taxaPixDiretoBp": 0, "taxaMarketplaceBp": 0, "impostoBp": 0, "embalagemCentavos": 0, "insumosPorPecaCentavos": 828, "comissaoBp": 3000, "comissaoSoForaDoSite": true, "freteGratisCentavos": 0, "custosFixos": [{"nome": "Aluguel", "valorCentavos": 50000, "categoria": "Aluguel"}, {"nome": "Luz", "valorCentavos": 15000, "categoria": "Contas (luz, água, internet)"}, {"nome": "Água", "valorCentavos": 6000, "categoria": "Contas (luz, água, internet)"}, {"nome": "Telefone", "valorCentavos": 3800, "categoria": "Contas (luz, água, internet)"}, {"nome": "Internet", "valorCentavos": 10000, "categoria": "Plataforma e internet"}, {"nome": "Assistente", "valorCentavos": 40000, "categoria": "Salários e comissões"}, {"nome": "Influencer", "valorCentavos": 50000, "categoria": "Marketing e anúncios"}, {"nome": "Tráfego pago", "valorCentavos": 30000, "categoria": "Marketing e anúncios"}, {"nome": "Produção de conteúdo (2x)", "valorCentavos": 60000, "categoria": "Marketing e anúncios"}, {"nome": "Brinde mensal", "valorCentavos": 15000, "categoria": "Marketing e anúncios"}, {"nome": "Advogados", "valorCentavos": 65000, "categoria": "Outras despesas"}, {"nome": "Treinamentos", "valorCentavos": 20000, "categoria": "Outras despesas"}, {"nome": "Adapta (12x)", "valorCentavos": 10000, "categoria": "Sistemas e assinaturas"}, {"nome": "Maletas Estojoias (10x)", "valorCentavos": 14390, "categoria": "Outras despesas"}]}'::jsonb FROM "lojas" WHERE "slug" = 'infinite' ON CONFLICT DO NOTHING;
