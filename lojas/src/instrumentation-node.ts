import { carregarSegredos } from "@/lib/segredos";

export async function carregarSegredosAoLigar() {
  try {
    await carregarSegredos();
  } catch (e) {
    // sem banco (ex.: durante a montagem) o site liga do mesmo jeito; os canais ficam desligados
    console.error("Não consegui ler os códigos dos canais:", e instanceof Error ? e.message : e);
  }
}
