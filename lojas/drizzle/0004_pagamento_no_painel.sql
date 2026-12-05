CREATE TABLE "loja_pagamentos" (
	"loja_id" integer PRIMARY KEY NOT NULL,
	"mercadopago_token" text,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "loja_pagamentos" ADD CONSTRAINT "loja_pagamentos_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;