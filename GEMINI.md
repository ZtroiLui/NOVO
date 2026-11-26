# Filmático

## Objetivo
- **O que é:** Aplicação web para organização de sessões de filmes em universidade. Também funciona como rede social para interações e uso ativo de usuários.

## Stack e Execução

- **Backend** Typescript 6.0.3 com Deno 2.9.6
- **API externa** TMDB (token definido em `TMDB_TOKEN` no `.env`)
- **Execução:** `deno task dev` (ou `.\node_modules\deno\deno.exe task dev`)

## Regras do Projeto
- Manter o código de domínio em `domain/` sem importar `main.ts`.
- Evitar uso de `any`. Se utilizar, justifique.
- Responder sempre em português.