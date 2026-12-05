CREATE TABLE "avaliacoes" (
	"id" serial PRIMARY KEY NOT NULL,
	"loja_id" integer NOT NULL,
	"pedido_id" integer,
	"origem" text DEFAULT 'site' NOT NULL,
	"nome" text NOT NULL,
	"cidade" text,
	"nota" integer NOT NULL,
	"comentario" text NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"resposta" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "avaliacoes_pedido_id_unique" UNIQUE("pedido_id")
);
--> statement-breakpoint
CREATE TABLE "videos_vitrine" (
	"id" serial PRIMARY KEY NOT NULL,
	"loja_id" integer NOT NULL,
	"url" text NOT NULL,
	"titulo" text,
	"produto_id" integer,
	"ordem" integer DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "avaliacoes" ADD CONSTRAINT "avaliacoes_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacoes" ADD CONSTRAINT "avaliacoes_pedido_id_pedidos_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos_vitrine" ADD CONSTRAINT "videos_vitrine_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos_vitrine" ADD CONSTRAINT "videos_vitrine_produto_id_produtos_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produtos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "avaliacoes_loja_status" ON "avaliacoes" USING btree ("loja_id","status");--> statement-breakpoint
CREATE INDEX "videos_vitrine_loja" ON "videos_vitrine" USING btree ("loja_id","ordem");