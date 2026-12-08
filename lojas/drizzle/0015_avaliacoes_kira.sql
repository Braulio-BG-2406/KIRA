ALTER TABLE "avaliacoes" ADD COLUMN IF NOT EXISTS "avisada_kira_em" timestamp with time zone;--> statement-breakpoint
-- as já aprovadas ou escondidas não precisam de aviso; as pendentes a Kira avisa uma vez
UPDATE "avaliacoes" SET "avisada_kira_em" = now() WHERE "status" <> 'pendente' AND "avisada_kira_em" IS NULL;
