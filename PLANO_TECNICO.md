# Plano técnico — Área do Cliente: Gestão de Inventário (MVP)

Status: **proposta para revisão**. Nenhuma implementação foi feita. Este documento fecha o modelo de dados, a arquitetura e as etapas, com base nas decisões registradas e na análise de `inventário-atualizado.csv`.

---

## 1. Escopo do MVP

Incluído:
1. Importação da planilha (CSV) com prévia, validação e confirmação.
2. Lista de equipamentos com busca e filtros.
3. Cadastro, edição e detalhe de equipamento.
4. Dashboard com indicadores simples.

Fora do MVP: histórico de responsabilidade, devoluções, integração com GLPI, categorias além de "Máquina" (a arquitetura já deixa espaço para elas), e a categoria "próprio" de propriedade.

## 2. Decisões que orientam este plano

| Tema | Decisão |
|---|---|
| Moeda | R$ |
| Valor mensal | Por equipamento |
| Categoria do MVP | "Máquina" (notebooks) |
| Marca/modelo inconsistentes | Mantidos como na planilha, sem correção automática |
| Itens sem valor | Entram com status de preço **pendente** |
| Data de referência da planilha | 14/08 (assumido 14/08/2026, a confirmar) |
| Chave primária | ID interno (UUID) |
| Identificador principal | Serial, **opcional**, com unicidade condicional |
| Banco de dados | PostgreSQL gerenciado (Neon ou Supabase, via Marketplace da Vercel) |
| Hospedagem | Vercel |

## 3. Stack proposta

- **Framework:** Next.js (App Router) com TypeScript.
- **Banco:** PostgreSQL.
- **ORM e migrações:** Drizzle ORM com drizzle-kit.
- **Validação:** Zod, compartilhada entre importação, formulários e API.
- **Leitura de CSV:** biblioteca de parsing com suporte a separador `;` e a UTF-8.
- **Interface:** Tailwind CSS com componentes acessíveis (por exemplo, shadcn/ui).
- **Testes:** Vitest para regras e importação; Playwright para o fluxo de importação ponta a ponta.
- **Autenticação:** a definir (ver seção 11). O MVP não deve ficar público.

A escolha exata de bibliotecas pode mudar na implementação, mas a separação de camadas da seção 4 não muda.

## 4. Arquitetura modular

```
src/
  core/                  # regras de negócio puras, sem framework
    equipamentos/        # entidade, tipos, regras (unicidade, status de preço)
    importacao/         # pipeline: parse -> validar -> classificar -> aplicar
    dashboard/           # cálculo dos indicadores
    shared/              # tipos e utilitários comuns
  db/                    # schema Drizzle, migrações, repositórios
    schema.ts
    repositories/
  features/              # casos de uso expostos à interface
    equipamentos/
    importacao/
    dashboard/
  app/                   # rotas Next.js (páginas e route handlers)
    (inventario)/
      equipamentos/
      importar/
      page.tsx           # dashboard
  components/            # componentes de interface, sem regra de negócio
  tests/
    fixtures/            # cópia do CSV de referência
```

Regras de dependência:
- `core` não importa nada de `db`, `app` ou `components`.
- `features` orquestra `core` e `db`.
- `app` e `components` só falam com `features`.

Isso permite trocar o banco ou adicionar um novo módulo (outra área do sistema) sem reescrever o núcleo.

## 5. Modelo de dados

### `fornecedores`
- `id` (uuid, PK)
- `nome` (text, único)
- `criado_em`, `atualizado_em`

Valores iniciais: "EMC Tecnologia Ltda" e "LowCost".

### `equipamentos`
- `id` (uuid, PK)
- `categoria` (enum; MVP usa apenas `maquina`, exibido como "Máquina")
- `serial` (text, **nullable**)
- `marca` (text, nullable)
- `modelo` (text, nullable)
- `status` (enum: `estoque`, … — MVP usa `estoque`)
- `propriedade` (enum: `outsourcing`, … — MVP usa `outsourcing`)
- `fornecedor_id` (FK → `fornecedores`, nullable)
- `devolucao_prevista` (date, nullable) — campo reservado, fora da interface no MVP
- `observacoes` (text, nullable)
- `origem_importacao_id` (FK → `importacoes`, nullable)
- `criado_em`, `atualizado_em`

Índices e restrições:
- Índice **único parcial** em `serial` onde `serial IS NOT NULL`. Serial repetido é erro; serial vazio é permitido.
- Índices em `status`, `fornecedor_id`, `marca` e `modelo` para filtros e dashboard.

Observação: como o serial pode não existir em impressoras e periféricos, o equipamento sem serial é identificado só pelo ID interno. A regra de unicidade só deve ser ampliada (por exemplo, por marca + serial) depois de cruzarmos as demais fontes, como combinado.

### `precos_mensais` (histórico de valor por equipamento)
- `id` (uuid, PK)
- `equipamento_id` (FK → `equipamentos`)
- `valor_mensal` (numeric(12,2), **nullable**)
- `status_preco` (enum: `informado`, `pendente`)
- `vigencia_inicio` (date)
- `vigencia_fim` (date, nullable)
- `origem_importacao_id` (FK → `importacoes`, nullable)

Regras:
- Um equipamento tem no máximo um preço com `vigencia_fim` nulo.
- Item sem valor na planilha: `valor_mensal` nulo e `status_preco = pendente`.
- Reimportação com novo valor fecha o preço anterior (`vigencia_fim`) e abre um novo. O histórico não é sobrescrito.

Esse desenho atende o requisito "valor mensal por equipamento" e permite acompanhar mudanças de preço entre importações.

### `importacoes`
- `id` (uuid, PK)
- `nome_arquivo` (text)
- `data_referencia` (date) — 14/08/2026, a confirmar
- `status` (enum: `previa`, `confirmada`, `cancelada`)
- `total_linhas`, `novas`, `atualizadas`, `com_erro`, `pendentes_preco` (integer)
- `criado_em`, `confirmado_em`

### `importacao_linhas`
- `id` (uuid, PK)
- `importacao_id` (FK → `importacoes`)
- `numero_linha` (integer) — número da linha no arquivo
- `dados_brutos` (jsonb) — linha original, para auditoria
- `resultado` (enum: `nova`, `atualizada`, `sem_alteracao`, `erro`, `duplicado_no_arquivo`)
- `mensagens` (jsonb) — lista de erros e avisos

Essa tabela permite mostrar na prévia e depois na confirmação exatamente o que aconteceu com cada linha.

## 6. Mapeamento da planilha

| Coluna do CSV | Campo | Tratamento |
|---|---|---|
| Tipo | `categoria` | "Máquina" → `maquina`. Outro valor é erro. |
| Serial | `serial` | Trim e maiúsculas. Vazio vira nulo. |
| Marca | `marca` | Texto como está. |
| Modelo | `modelo` | Texto como está. |
| Status | `status` | "Estoque" → `estoque`. |
| Propriedade | `propriedade` | "Outsourcing" → `outsourcing`. |
| Fornecedor | `fornecedor_id` | Cria o fornecedor se não existir. |
| Valor mensal | `precos_mensais` | Vazio → `pendente`. Vírgula ou ponto decimal, conforme a regra da seção 7. |
| Demais colunas | — | Ignoradas no MVP, mas preservadas em `dados_brutos`. |

## 7. Pipeline de importação

1. **Upload:** o usuário envia o CSV. Limite de tamanho definido (sugestão: 5 MB).
2. **Leitura:** separador `;`, cabeçalho obrigatório, codificação UTF-8. Falha de cabeçalho para o processo.
3. **Validação por linha:** Zod aplica os tipos e as regras da seção 6. Cada erro vai para `mensagens`.
4. **Classificação:**
   - Serial repetido dentro do arquivo → `duplicado_no_arquivo` (erro, não importa nenhuma das ocorrências sem decisão).
   - Serial já existente no banco → `atualizada` (ou `sem_alteracao`, se nada mudou).
   - Serial novo ou sem serial → `nova`.
5. **Prévia:** tela com contagens por resultado e lista de erros e pendências de preço. Nada é gravado nesta etapa.
6. **Confirmação:** grava tudo em uma **única transação**. Se algo falhar, nada é gravado.
7. **Auditoria:** a importação fica registrada com o arquivo original referenciado.

Decisão técnica sugerida: linhas com erro não bloqueiam a importação das demais, mas o usuário precisa confirmar explicitamente que quer importar apenas as válidas.

Linhas com `sem serial` não têm como ser comparadas com o banco. Na reimportação, serão tratadas como novas. Isso deve aparecer como aviso na prévia. Se for um problema real, a regra de chave alternativa entra na lista de decisões pendentes (seção 11).

## 8. API e casos de uso

Rotas (route handlers ou server actions, a confirmar):

- `GET /api/equipamentos` — lista com filtros (marca, modelo, fornecedor, status, preço pendente), busca textual e paginação.
- `POST /api/equipamentos` — cadastro manual.
- `GET /api/equipamentos/:id` — detalhe, com preço atual e histórico de preços.
- `PATCH /api/equipamentos/:id` — edição.
- `POST /api/importacoes` — envia o arquivo e retorna a prévia.
- `POST /api/importacoes/:id/confirmar` — aplica a importação.
- `GET /api/dashboard` — indicadores.

Indicadores do dashboard (MVP):
- Total de equipamentos.
- Equipamentos por fornecedor.
- Equipamentos por modelo.
- Custo mensal total (somente preços informados) e quantidade de itens com preço pendente.
- Equipamentos sem responsável identificado (no MVP, todos).

## 9. Interface

- **Dashboard (`/`):** cards com os indicadores e gráfico simples por fornecedor.
- **Equipamentos (`/equipamentos`):** tabela com busca, filtros e paginação. Colunas: serial, marca, modelo, fornecedor, status, valor mensal (ou "pendente").
- **Detalhe (`/equipamentos/[id]`):** dados do equipamento, preço atual e histórico de preço.
- **Novo equipamento:** formulário com validação.
- **Importar (`/importar`):** envio do arquivo, prévia com contagens e erros, botão de confirmação.

Padrões: sem jargão técnico, rótulos em português, estados vazios e de erro explicados, e textos de "pendente" visíveis para que não passem despercebidos.

## 10. Testes e critérios de aceite

Fixture: a planilha de referência, copiada para `tests/fixtures/`.

Valores esperados ao importar a planilha:
- 464 equipamentos.
- 0 seriais duplicados.
- 455 com preço informado e 9 com preço pendente.
- Custo mensal total de R$ 93.458,00 (soma dos 455 preços).
- 293 itens do fornecedor EMC e 171 da LowCost.
- Linhas 247, 271, 285, 274 e 275 importadas sem correção (conforme decisão).

Testes unitários (`core`): validação de cada coluna, regra de unicidade condicional, classificação das linhas, fechamento de preço ao reimportar.

Testes de integração: importação em transação, reimportação idempotente (importar duas vezes o mesmo arquivo não altera nada na segunda vez).

Testes ponta a ponta: fluxo completo de importação pela interface.

## 11. Decisões pendentes

1. **Autenticação:** qual método de login? Opções: Auth.js com login por e-mail, ou um provedor gerenciado (por exemplo, Clerk). Recomendação: começar com login simples restrito aos usuários da equipe, para não expor os dados.
2. **Banco:** Neon ou Supabase? Os dois funcionam com a Vercel. Recomendação: Neon, pela simplicidade para este tamanho de dado.
3. **Ano da data de referência:** confirmar 14/08/2026.
4. **Chave alternativa para itens sem serial:** precisamos de uma? Só depois de ver os dados de impressoras e periféricos.
5. **Repositório:** o repositório atual só tem uma página "Hello World" de teste. Confirmar se posso substituí-la pela estrutura acima ou se quer manter algo dela.
6. **Limite de tamanho do upload:** 5 MB é suficiente?

## 12. Etapas de implementação

Cada etapa só começa depois da aprovação do plano e termina com verificação.

1. **Base do projeto:** Next.js, TypeScript, Tailwind, configuração de testes, deploy de teste na Vercel. Verificação: build e página inicial no ambiente da Vercel.
2. **Banco e migrações:** schema da seção 5, seeds de fornecedores. Verificação: migrações aplicam e revertem em ambiente de teste.
3. **Núcleo e importação:** regras de `core`, pipeline e prévia. Verificação: testes unitários e a fixture com os valores da seção 10.
4. **Confirmação da importação:** gravação em transação e registro de auditoria. Verificação: reimportação idempotente.
5. **Lista, detalhe e cadastro:** filtros, paginação, edição. Verificação: testes de integração e teste manual de filtros.
6. **Dashboard:** indicadores da seção 8. Verificação: números batendo com os valores esperados.
7. **Autenticação e revisão final:** proteção das rotas. Verificação: acesso negado sem login.

## 13. Riscos

- **Limites da Vercel:** tempo de execução e tamanho de requisição. Mitigado pelo limite de 5 MB e pela importação em uma transação curta. Se o arquivo crescer muito, a importação passa para processamento em partes.
- **Dados ruins na origem:** marcas e modelos inconsistentes já existem. Mitigado por não corrigir automaticamente e por mostrar as linhas na prévia.
- **Mudança de regra de unicidade:** o índice parcial pode precisar de ajuste quando entrarem outras categorias. Mitigado por manter a regra em `core`, com testes.
- **Dados sensíveis:** no MVP não há dados pessoais; ao incluir responsável, revisar a conformidade com a LGPD.

---

Próximo passo após sua aprovação deste plano: a etapa 1 (base do projeto). Nada será implementado antes disso.
