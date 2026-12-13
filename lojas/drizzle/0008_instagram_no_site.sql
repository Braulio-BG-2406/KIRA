CREATE TABLE "instagram_contas" (
	"loja_id" integer PRIMARY KEY NOT NULL,
	"usuario" text NOT NULL,
	"seguidores" integer,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instagram_posts" (
	"id" serial PRIMARY KEY NOT NULL,
	"loja_id" integer NOT NULL,
	"ig_id" text NOT NULL,
	"tipo" text NOT NULL,
	"link" text NOT NULL,
	"imagem" text NOT NULL,
	"legenda" text,
	"curtidas" integer,
	"comentarios" integer,
	"visualizacoes" integer,
	"publicado_em" timestamp with time zone NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "instagram_contas" ADD CONSTRAINT "instagram_contas_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instagram_posts" ADD CONSTRAINT "instagram_posts_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "instagram_posts_loja_ig" ON "instagram_posts" USING btree ("loja_id","ig_id");--> statement-breakpoint
CREATE INDEX "instagram_posts_loja_data" ON "instagram_posts" USING btree ("loja_id","publicado_em");