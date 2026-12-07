# Filmático

## Objetivo
- **O que é:** Aplicação web para organização de sessões de filmes em universidade. Também funciona como rede social para interações e uso ativo de usuários.

## Stack e Execução

- **Backend** Typescript 6.0.3 com Deno 2.9.6
- **Persistência:** SQLite local via `node:sqlite` (`DatabaseSync`), configurado por `DB_PATH` (padrão `data/filmatico.db`)
- **Autenticação:** E-mail institucional obrigatório (`@unifesp.br`), hash PBKDF2-SHA256 (`Web Crypto API`) e sessão por token opaco persistida no SQLite
- **API externa** TMDB (token definido em `TMDB_TOKEN` no `.env`)
- **Variáveis de ambiente (`.env`):** `TMDB_TOKEN`, `DB_PATH`, `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA`
- **Execução:** `deno task dev` (ou `.\node_modules\deno\deno.exe task dev`)
- **Testes:** `deno task test` (ou `.\node_modules\.bin\deno.cmd task test`)

## Arquitetura e Pastas
- `domain/` — Tipos discriminados (`Usuario = Membro | Organizador`), validações, contratos de repositório e regras puras.
- `services/` — Casos de uso agnósticos (`authService`, `portfolioService`, `votacaoService`) prontos para CLI e futura API Web.
- `infra/` — Implementações de I/O (`sqlite/`, `crypto/`, `tmdb/`).
- `main.ts` — Entrypoint da CLI atual.
- `tests/` — Testes automatizados com `Deno.test` e `node:assert/strict`.

## Regras do Projeto
- Manter domain/ puro, sem importar `main.ts`, `services/` ou `infra/`.
- Evitar uso de `any`. Se utilizar, justifique.
- Evitar herança de classes. Preferir composição, interfaces/tipos e funções.
- Separação de papéis: cadastro público cria sempre `Membro`; apenas `Organizador` cria/encerra votações e promove membros.
- Escopo de persistência atual: usuários, sessões, portfólio de filmes e `VotacaoSemanal` ficam persistidos no SQLite.
- Responder sempre em português.