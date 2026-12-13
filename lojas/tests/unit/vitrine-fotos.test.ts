import { describe, expect, it } from "vitest";
import { fotosDaVitrine, visualComFotos } from "@/lib/vitrine-fotos";

const fixo = {
  abertura: { titulo: ["O tempo passa."], frase: "x", imagem: "", botao: "Ver" },
  paineis: [{ titulo: "Colares", frase: "", imagem: "/lojas/infinite/colares-panel.webp", categoria: "colares" }],
};

describe("fotos da página inicial", () => {
  it("sem fotos do painel, fica o visual fixo", () => {
    expect(visualComFotos(fixo, {})).toEqual(fixo);
  });

  it("fotos enviadas no painel ficam por cima, mantendo os textos da abertura", () => {
    const v = visualComFotos(fixo, {
      abertura: "/uploads/a.webp",
      paineis: [{ titulo: "Relógios", frase: "", imagem: "/uploads/b.webp", categoria: "relogios" }],
      destaque: { titulo: "Linha", frase: "", imagem: "/uploads/c.webp", categoria: "relogios" },
    });
    expect(v.abertura).toEqual({ ...fixo.abertura, imagem: "/uploads/a.webp" });
    expect(v.paineis?.[0].categoria).toBe("relogios");
    expect(v.destaque?.imagem).toBe("/uploads/c.webp");
  });

  it("ignora endereços de fora e painel sem coleção", () => {
    const f = fotosDaVitrine({ abertura: "https://x.com/a.png", paineis: [{ titulo: "", frase: "", imagem: "/uploads/b.png", categoria: "" }] });
    expect(f.abertura).toBeUndefined();
    expect(f.paineis).toEqual([]);
  });
});
