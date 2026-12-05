// roda uma vez quando o servidor liga
export async function register() {
  // o "if" com NEXT_RUNTIME deixa o banco fora da parte do site que roda sem Node (middleware)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { carregarSegredosAoLigar } = await import("./instrumentation-node");
    await carregarSegredosAoLigar();
  }
}
