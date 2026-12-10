import { NOME_SISTEMA } from "@/core/shared/versao";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">{NOME_SISTEMA}</h1>
      <p className="mt-2 text-zinc-600">
        Base do projeto (etapa 1). Os módulos de inventário serão adicionados nas próximas etapas.
      </p>
    </main>
  );
}
