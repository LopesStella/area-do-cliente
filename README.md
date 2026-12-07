# FT One · Área do Cliente — Inventário (protótipo do MVP)

Protótipo navegável da Área do Cliente do FT One, módulo de inventário de equipamentos.
Usa **dados simulados** de dois clientes fictícios para validar telas, fluxo e regras antes de ligar a planilha real ou o GLPI.

## Como abrir

É um único arquivo HTML, sem build nem dependências instaladas:

```bash
# opção 1: abrir direto no navegador
open index.html            # macOS
xdg-open index.html        # Linux

# opção 2: servidor local
npx serve .                # ou: python3 -m http.server
```

Fontes (Inter) e ícones (Tabler Icons) são carregados por CDN, então é preciso estar online para vê-los.

## O que tem

| Tela | Rota | Conteúdo |
| --- | --- | --- |
| Visão geral | `#painel` | Total de equipamentos, computadores em uso e em estoque, total mensal, pendências (sem responsável, sem localização), gráficos por tipo e por unidade. Cada cartão ou barra abre a lista já filtrada. |
| Equipamentos | `#lista` | Busca, filtros por tipo, unidade e situação, contador de resultados, estado vazio e link com filtros. |
| Ficha | `#eq-<id>` | Identificação, responsável, unidade, localização, situação, última atualização e valor mensal. |

Os filtros ficam no endereço, por exemplo `#lista-t-computadores-s-estoque`, então o botão Voltar funciona e o link pode ser compartilhado.

O seletor **Visualizar como** troca entre os clientes fictícios para demonstrar o isolamento: cada cliente vê só os próprios ativos.

## Regras implementadas

- Situação é um campo fechado (Em uso, Em estoque, Em manutenção, Devolvido) e é a base dos números do painel.
- "Computadores" soma desktops e notebooks.
- Total mensal considera só equipamentos alugados, exceto os devolvidos.
- Campos vazios aparecem como "Não informado"; sem responsável aparece em alerta; sem localização em destaque suave.

## Visual

Segue os Fundamentos do Produto FT One: navy `#0E1B33` / `#071221`, fundo `#F3F7FC`, cards brancos com raio 12 e `elevation-surface`, Inter 400/600/650, Tabler Icons e gradiente ciano → violeta restrito ao item selecionado da navegação.

## Próximos passos

1. Trocar os dados simulados pela planilha real do cliente.
2. Definir a stack definitiva e o banco (sugestão: Next.js + Postgres/Supabase com Row Level Security por cliente).
3. Login por cliente e publicação para um cliente piloto.
4. Integração futura com o sistema geral e o GLPI.
