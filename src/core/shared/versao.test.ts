import { describe, expect, it } from "vitest";
import { NOME_SISTEMA } from "./versao";

describe("núcleo compartilhado", () => {
  it("expõe o nome do sistema", () => {
    expect(NOME_SISTEMA).toContain("Inventário");
  });
});
