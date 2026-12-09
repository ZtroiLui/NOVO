import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import type { AddressInfo } from "node:net";
import { criarApp } from "../api/_app.ts";
import { abrirBancoSqlite } from "../infra/sqlite/database.ts";
import { SqliteUsuarioRepository } from "../infra/sqlite/usuarioRepository.ts";
import { SqliteSessaoRepository } from "../infra/sqlite/sessaoRepository.ts";
import { SqlitePortfolioRepository } from "../infra/sqlite/portfolioRepository.ts";
import { SqliteVotacaoRepository } from "../infra/sqlite/votacaoRepository.ts";
import { SqliteJornalRepository } from "../infra/sqlite/jornalRepository.ts";
import { AuthService } from "../services/authService.ts";
import { PortfolioService } from "../services/portfolioService.ts";
import { VotacaoService } from "../services/votacaoService.ts";
import { JornalService } from "../services/jornalService.ts";

Deno.test("API Jornal: sessão obrigatória para escrever, leitura pública, status e perfil", async () => {
  const db = abrirBancoSqlite(":memory:");
  const usuarioRepo = new SqliteUsuarioRepository(db);
  const authService = new AuthService({ usuarioRepo, sessaoRepo: new SqliteSessaoRepository(db) });
  const portfolioRepo = new SqlitePortfolioRepository(db);
  const app = criarApp({
    authService, usuarioRepo,
    portfolioService: new PortfolioService({ authService, portfolioRepo }),
    votacaoService: new VotacaoService({ authService, portfolioRepo, votacaoRepo: new SqliteVotacaoRepository(db) }),
    jornalService: new JornalService({ authService, usuarioRepo, jornalRepo: new SqliteJornalRepository(db) }),
    tmdb: {
      buscarFilmes: (nome) =>
        Promise.resolve([
          {
            id: 157336,
            titulo: `Interestelar (${nome})`,
            poster: "https://image.tmdb.org/t/p/w500/interestelar.jpg",
          },
        ]),
      buscarDetalhesFilmePorId: (id) =>
        Promise.resolve({
          id,
          title: "Interestelar",
          poster_path: "https://image.tmdb.org/t/p/w500/interestelar.jpg",
          overview: "",
          release_date: "2014-11-05",
          director: "Christopher Nolan",
        }),
    },
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const enviar = (caminho: string, dados: unknown, token?: string) => fetch(`${base}${caminho}`, {
    method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(dados),
  });
  try {
    const usuario = await authService.cadastrarMembro({ nome: "Teste", email: "teste@unifesp.br", senha: "senha123" });
    const { token } = await authService.login({ email: usuario.email, senha: "senha123" });
    assert.equal((await enviar("/jornal", { texto: "Sem sessão" })).status, 401);
    assert.equal((await enviar("/jornal", { texto: "" }, token)).status, 400);
    const foto = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAADAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD1eiiivz89k//Z";
    const criacao = await enviar("/jornal", { texto: "Cinema!", imagens: [foto], autorId: 999 }, token);
    assert.equal(criacao.status, 201);
    const { publicacao } = await criacao.json();
    assert.equal(publicacao.autor.id, usuario.id);
    const imagem = await fetch(`${base}/jornal/${publicacao.id}/imagens/0`);
    assert.equal(imagem.status, 200);
    assert.equal(imagem.headers.get("content-type"), "image/jpeg");
    assert.deepEqual(Buffer.from(await imagem.arrayBuffer()), Buffer.from(foto.split(",")[1], "base64"));
    assert.equal((await fetch(`${base}/jornal/${publicacao.id}/imagens/1`)).status, 404);
    const resposta = await enviar(`/jornal/${publicacao.id}/respostas`, { texto: "Concordo!" }, token);
    assert.equal(resposta.status, 201);
    const feed = await (await fetch(`${base}/jornal`)).json();
    assert.equal(feed.publicacoes.length, 1);
    assert.equal(feed.publicacoes[0].quantidadeRespostas, 1);
    const discussao = await (await fetch(`${base}/jornal/${publicacao.id}`)).json();
    assert.equal(discussao.publicacoes.length, 1);
    const perfil = await (await fetch(`${base}/jornal/perfis/${usuario.id}`)).json();
    assert.equal(perfil.publicacoes.length, 2);
    assert.equal("email" in perfil.perfil, false);
    assert.equal((await fetch(`${base}/jornal/9999`)).status, 404);
    assert.equal((await fetch(`${base}/jornal?antes=abc`)).status, 400);
    assert.equal((await enviar("/jornal", { texto: "a".repeat(1_300_000) }, token)).status, 413);
    assert.equal((await fetch(base)).status, 200);

    // Membro autenticado pode buscar qualquer filme na API do TMDB para mencionar no Jornal
    const buscaMembro = await fetch(`${base}/tmdb/buscar?q=Interestelar`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(buscaMembro.status, 200);
    const { filmes } = await buscaMembro.json();
    assert.equal(filmes[0].id, 157336);

    // Rejeita filme mencionado com URL de pôster inválida
    const mencaoInvalida = await enviar("/jornal", {
      texto: "Teste",
      filmeMencionado: { tmdbId: 157336, titulo: "Interestelar", poster: "https://evil.example/a.jpg" },
    }, token);
    assert.equal(mencaoInvalida.status, 400);

    // Publicação mencionando filme fora do portfólio (mesmo sem texto)
    const criacaoComFilme = await enviar("/jornal", {
      texto: "",
      filmeMencionado: {
        tmdbId: 157336,
        titulo: "Interestelar",
        poster: "https://image.tmdb.org/t/p/w500/interestelar.jpg",
      },
    }, token);
    assert.equal(criacaoComFilme.status, 201);
    const { publicacao: pubComFilme } = await criacaoComFilme.json();
    assert.deepEqual(pubComFilme.filmeMencionado, {
      tmdbId: 157336,
      titulo: "Interestelar",
      poster: "https://image.tmdb.org/t/p/w500/interestelar.jpg",
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(erro => erro ? reject(erro) : resolve()));
    db.close();
  }
});
