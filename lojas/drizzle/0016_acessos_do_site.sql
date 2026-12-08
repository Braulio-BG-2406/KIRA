CREATE TABLE IF NOT EXISTS "produto_visualizacoes_dia" (
	"id" serial PRIMARY KEY NOT NULL,
	"loja_id" integer NOT NULL,
	"dia" date NOT NULL,
	"produto_slug" text NOT NULL,
	"visualizacoes" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "visitas_dia" (
	"id" serial PRIMARY KEY NOT NULL,
	"loja_id" integer NOT NULL,
	"dia" date NOT NULL,
	"visitante" text NOT NULL,
	"origem" text DEFAULT 'direto' NOT NULL,
	"paginas" integer DEFAULT 1 NOT NULL,
	"etapa" integer DEFAULT 0 NOT NULL,
	"celular" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "produto_visualizacoes_dia" ADD CONSTRAINT "produto_visualizacoes_dia_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "visitas_dia" ADD CONSTRAINT "visitas_dia_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "produto_visualizacoes_loja_dia_produto" ON "produto_visualizacoes_dia" USING btree ("loja_id","dia","produto_slug");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "visitas_dia_loja_dia_visitante" ON "visitas_dia" USING btree ("loja_id","dia","visitante");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "visitas_dia_loja_visitante" ON "visitas_dia" USING btree ("loja_id","visitante");