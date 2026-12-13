CREATE TABLE "sessoes_clientes" (
	"id" text PRIMARY KEY NOT NULL,
	"cliente_id" integer NOT NULL,
	"loja_id" integer NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "senha_hash" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "conta_criada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "aceite_privacidade_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "enderecos" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "sessoes_clientes" ADD CONSTRAINT "sessoes_clientes_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes_clientes" ADD CONSTRAINT "sessoes_clientes_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessoes_clientes_cliente" ON "sessoes_clientes" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "clientes_loja_email" ON "clientes" USING btree ("loja_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "clientes_conta_email" ON "clientes" USING btree ("loja_id","email") WHERE "clientes"."senha_hash" is not null;