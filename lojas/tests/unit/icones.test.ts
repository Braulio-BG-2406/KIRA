import { describe, expect, it } from "vitest";
import { ICONES_PADRAO, iconesDaLoja, varsDosIcones } from "@/lib/icones";

describe("ícones da loja", () => {
  it("sem nada escolhido usa o dourado padrão", () => {
    const i = iconesDaLoja({});
    expect(i.cor).toBe(ICONES_PADRAO.cor);
    expect(i.formato).toBe("redondo");
    expect(i.cartoesColoridos).toBe(true);
    expect(varsDosIcones(i)["--ic-raio"]).toBe("9999px");
  });

  it("aceita só cores #rrggbb e imagens enviadas pela loja", () => {
    const i = iconesDaLoja({
      cor: "#ff0000",
      fundo: "red; background:url(x)",
      formato: "quadrado",
      imagens: { whatsapp: "/uploads/a.png", busca: "https://outro-site.com/x.png", sacola: "javascript:alert(1)" },
    });
    expect(i.cor).toBe("#ff0000");
    expect(i.fundo).toBe(ICONES_PADRAO.fundo);
    expect(i.imagens).toEqual({ whatsapp: "/uploads/a.png" });
    expect(varsDosIcones(i)["--ic-raio"]).toBe("10px");
  });
});
