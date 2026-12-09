import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { criarApp, type TmdbApiProvider } from "../api/_app.ts";
import { abrirBancoSqlite } from "../infra/sqlite/database.ts";
import { SqlitePortfolioRepository } from "../infra/sqlite/portfolioRepository.ts";
import { SqliteSessaoRepository } from "../infra/sqlite/sessaoRepository.ts";
import { SqliteUsuarioRepository } from "../infra/sqlite/usuarioRepository.ts";
import { SqliteVotacaoRepository } from "../infra/sqlite/votacaoRepository.ts";
import { AuthService } from "../services/authService.ts";
import { PortfolioService } from "../services/portfolioService.ts";
import { VotacaoService } from "../services/votacaoService.ts";

const TMDB_FAKE: TmdbApiProvider = {
  buscarFilmes(nome: string) {
    return Promise.resolve([
      {
        id: 598,
        titulo: `Resultado para ${nome}: Cidade de Deus`,
        poster: "https://image.tmdb.org/t/p/w500/cidade.jpg",
      },
    ]);
  },
  buscarDetalhesFilmePorId(id: number) {
    return Promise.resolve({
      id,
      title: id === 598 ? "Cidade de Deus" : `Filme #${id}`,
      poster_path: "https://image.tmdb.org/t/p/w500/cidade.jpg",
      overview: "Clássico do cinema brasileiro.",
      release_date: "2002-08-30",
      director: "Fernando Meirelles",
    });
  },
};

Deno.test("API REST Express: fluxo completo de auth, portfólio, votação e CORS", async () => {
  const db = abrirBancoSqlite(":memory:");
  const usuarioRepo = new SqliteUsuarioRepository(db);
  const sessaoRepo = new SqliteSessaoRepository(db);
  const portfolioRepo = new SqlitePortfolioRepository(db);
  const votacaoRepo = new SqliteVotacaoRepository(db);

  const authService = new AuthService({ usuarioRepo, sessaoRepo });
  const portfolioService = new PortfolioService({
    authService,
    portfolioRepo,
  });
  const votacaoService = new VotacaoService({
    authService,
    portfolioRepo,
    votacaoRepo,
  });

  await authService.garantirOrganizadorInicial({
    nome: "Organizador ICT",
    email: "org@unifesp.br",
    senha: "senha123",
  });

  const app = criarApp({
    authService,
    portfolioService,
    votacaoService,
    usuarioRepo,
    tmdb: TMDB_FAKE,
  });

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Preflight CORS e healthcheck
    const preflight = await fetch(baseUrl, { method: "OPTIONS" });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "*");

    const info = await fetch(baseUrl);
    assert.equal(info.status, 200);

    // 2. Cadastro de membro e login de ambos
    const resCadastro = await fetch(`${baseUrl}/auth/cadastro`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nome: "Marina",
        email: "marina@unifesp.br",
        senha: "senha123",
      }),
    });
    assert.equal(resCadastro.status, 201);

    const loginMembro = await (
      await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "marina@unifesp.br",
          senha: "senha123",
        }),
      })
    ).json();
    assert.ok(loginMembro.token);

    const loginOrg = await (
      await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "org@unifesp.br",
          senha: "senha123",
        }),
      })
    ).json();
    assert.ok(loginOrg.token);

    // 3. Membro não pode adicionar filme ao portfólio (403)
    const tentativaMembro = await fetch(`${baseUrl}/portfolio`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginMembro.token}`,
      },
      body: JSON.stringify({ tmdbId: 598 }),
    });
    assert.equal(tentativaMembro.status, 403);

    // 4. Organizador busca no TMDB e adiciona filme ao portfólio
    const resBusca = await fetch(`${baseUrl}/tmdb/buscar?q=Cidade`, {
      headers: { authorization: `Bearer ${loginOrg.token}` },
    });
    assert.equal(resBusca.status, 200);

    const resAddPortfolio = await fetch(`${baseUrl}/portfolio`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginOrg.token}`,
      },
      body: JSON.stringify({ tmdbId: 598 }),
    });
    assert.equal(resAddPortfolio.status, 201);

    // 5. Ciclo completo da votação via HTTP
    const resCriarVotacao = await fetch(`${baseUrl}/votacao`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginOrg.token}`,
      },
      body: JSON.stringify({ nSelecionados: 5 }),
    });
    assert.equal(resCriarVotacao.status, 201);

    const resIndicar = await fetch(`${baseUrl}/votacao/indicacoes`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginMembro.token}`,
      },
      body: JSON.stringify({ tmdbId: 598 }),
    });
    assert.equal(resIndicar.status, 201);
    const corpoIndicar = await resIndicar.json();
    assert.deepEqual(corpoIndicar.votacao.usuariosQueIndicaram, [
      loginMembro.usuario.id,
    ]);

    const resSortear = await fetch(`${baseUrl}/votacao/sortear`, {
      method: "POST",
      headers: { authorization: `Bearer ${loginOrg.token}` },
    });
    assert.equal(resSortear.status, 200);

    const resVoto = await fetch(`${baseUrl}/votacao/votos`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginMembro.token}`,
      },
      body: JSON.stringify({
        filmeId: 598,
        justificativa: "Fotografia e narrativa impecáveis!",
      }),
    });
    assert.equal(resVoto.status, 201);
    const corpoVoto = await resVoto.json();
    assert.equal(corpoVoto.votacao.votos[0].usuarioNome, "Marina");

    const resEncerrar = await fetch(`${baseUrl}/votacao/encerrar`, {
      method: "POST",
      headers: { authorization: `Bearer ${loginOrg.token}` },
    });
    assert.equal(resEncerrar.status, 200);
    const corpoEncerrar = await resEncerrar.json();
    assert.equal(corpoEncerrar.vencedor.id, 598);
    assert.equal(corpoEncerrar.votacao.status, "ENCERRADA");

    // 6. Atualização de nome e foto de perfil via HTTP
    const jpegMinimo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==";

    const resFotoInvalida = await fetch(`${baseUrl}/usuarios/perfil`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginMembro.token}`,
      },
      body: JSON.stringify({ fotoPerfil: "data:image/png;base64,AAAA" }),
    });
    assert.equal(resFotoInvalida.status, 400);

    const resAtualizarPerfil = await fetch(`${baseUrl}/usuarios/perfil`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginMembro.token}`,
      },
      body: JSON.stringify({
        nome: "Marina Silva",
        fotoPerfil: jpegMinimo,
      }),
    });
    assert.equal(resAtualizarPerfil.status, 200);
    const corpoPerfil = await resAtualizarPerfil.json();
    assert.equal(corpoPerfil.usuario.nome, "Marina Silva");
    assert.ok(corpoPerfil.usuario.fotoPerfilAtualizadaEm);

    const resFoto = await fetch(
      `${baseUrl}/usuarios/${loginMembro.usuario.id}/foto`,
    );
    assert.equal(resFoto.status, 200);
    assert.equal(resFoto.headers.get("content-type"), "image/jpeg");
    const bytesFoto = new Uint8Array(await resFoto.arrayBuffer());
    assert.equal(bytesFoto[0], 0xff);
    assert.equal(bytesFoto[1], 0xd8);

    const resRemoverFoto = await fetch(`${baseUrl}/usuarios/perfil`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginMembro.token}`,
      },
      body: JSON.stringify({ fotoPerfil: null }),
    });
    assert.equal(resRemoverFoto.status, 200);
    const corpoSemFoto = await resRemoverFoto.json();
    assert.equal(corpoSemFoto.usuario.fotoPerfilAtualizadaEm, null);

    const resFotoRemovida = await fetch(
      `${baseUrl}/usuarios/${loginMembro.usuario.id}/foto`,
    );
    assert.equal(resFotoRemovida.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});
