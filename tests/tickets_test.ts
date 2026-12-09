import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { criarApp } from "../api/_app.ts";
import { abrirBancoSqlite } from "../infra/sqlite/database.ts";
import { criarPortfolioRepository } from "../infra/sqlite/portfolioRepository.ts";
import { criarSessaoRepository } from "../infra/sqlite/sessaoRepository.ts";
import { criarTicketRepository } from "../infra/sqlite/ticketRepository.ts";
import { criarUsuarioRepository } from "../infra/sqlite/usuarioRepository.ts";
import { criarVotacaoRepository } from "../infra/sqlite/votacaoRepository.ts";
import { criarAuthService } from "../services/authService.ts";
import { criarPortfolioService } from "../services/portfolioService.ts";
import { criarTicketService } from "../services/ticketService.ts";
import { criarVotacaoService } from "../services/votacaoService.ts";

function prepararServicos(db: ReturnType<typeof abrirBancoSqlite>) {
  const usuarioRepo = criarUsuarioRepository(db);
  const sessaoRepo = criarSessaoRepository(db);
  const portfolioRepo = criarPortfolioRepository(db);
  const votacaoRepo = criarVotacaoRepository(db);
  const ticketRepo = criarTicketRepository(db);

  const authService = criarAuthService({ usuarioRepo, sessaoRepo });
  const portfolioService = criarPortfolioService({
    authService,
    portfolioRepo,
  });
  const votacaoService = criarVotacaoService({
    authService,
    portfolioRepo,
    votacaoRepo,
  });
  const ticketService = criarTicketService({
    authService,
    usuarioRepo,
    votacaoRepo,
    ticketRepo,
  });

  return { authService, portfolioService, votacaoService, ticketService };
}

async function prepararVotacaoEncerradaComVencedor(
  db: ReturnType<typeof abrirBancoSqlite>,
) {
  const { authService, portfolioService, votacaoService, ticketService } =
    prepararServicos(db);

  await authService.garantirOrganizadorInicial({
    nome: "Organizador",
    email: "org@unifesp.br",
    senha: "senha123",
  });
  const ana = await authService.cadastrarMembro({
    nome: "Ana",
    email: "ana@unifesp.br",
    senha: "senha123",
  });
  const bruno = await authService.cadastrarMembro({
    nome: "Bruno",
    email: "bruno@unifesp.br",
    senha: "senha123",
  });

  const { token: tokenOrg } = await authService.login({
    email: "org@unifesp.br",
    senha: "senha123",
  });
  const { token: tokenAna } = await authService.login({
    email: ana.email,
    senha: "senha123",
  });
  const { token: tokenBruno } = await authService.login({
    email: bruno.email,
    senha: "senha123",
  });

  await portfolioService.adicionarFilme(tokenOrg, {
    id: 598,
    title: "Cidade de Deus",
    poster_path: "https://image.tmdb.org/t/p/w500/cidade.jpg",
    overview: "Clássico nacional.",
    release_date: "2002-08-30",
    director: "Fernando Meirelles",
  });

  const votacao = await votacaoService.criarVotacao(tokenOrg, 3);
  assert.ok(votacao.id !== null);
  await votacaoService.indicarFilme(tokenAna, 598);

  return {
    authService,
    votacaoService,
    ticketService,
    votacaoId: votacao.id,
    tokenOrg,
    tokenAna,
    tokenBruno,
    ana,
    bruno,
  };
}

Deno.test("Tickets: geração após votação encerrada, resgate, presença manual e persistência", async () => {
  const arquivo = Deno.makeTempFileSync({ suffix: ".db" });
  let db = abrirBancoSqlite(arquivo);

  try {
    const ctx = await prepararVotacaoEncerradaComVencedor(db);

    // Não permite abrir sessão presencial antes de encerrar a votação
    await assert.rejects(
      ctx.ticketService.abrirSessaoPresencial(ctx.tokenOrg, ctx.votacaoId),
      { status: 409 },
    );

    await ctx.votacaoService.encerrarIndicacoes(ctx.tokenOrg, () => 0);

    // Cria outra votação sem votos e encerra -> sem vencedor não gera sessão
    await ctx.votacaoService.votar(ctx.tokenAna, 598, "Obra-prima!");
    const vencedor = await ctx.votacaoService.encerrarVotacao(ctx.tokenOrg);
    assert.equal(vencedor?.id, 598);

    // Membro não pode abrir sessão presencial nem registrar presença
    await assert.rejects(
      ctx.ticketService.abrirSessaoPresencial(ctx.tokenAna, ctx.votacaoId),
      { status: 403 },
    );
    await assert.rejects(
      ctx.ticketService.registrarPresenca(
        ctx.tokenAna,
        ctx.votacaoId,
        ctx.bruno.email,
      ),
      { status: 403 },
    );

    // Organizador abre check-in presencial com código personalizado
    const sessao = await ctx.ticketService.abrirSessaoPresencial(
      ctx.tokenOrg,
      ctx.votacaoId,
      "cine-598",
    );
    assert.equal(sessao.codigoAcesso, "CINE-598");
    assert.equal(sessao.ativa, true);

    // Ana participa e resgata o ticket pelo código (case-insensitive)
    const ticketAna = await ctx.ticketService.resgatarTicketPorCodigo(
      ctx.tokenAna,
      " cine-598 ",
    );
    assert.equal(ticketAna.userId, ctx.ana.id);
    assert.equal(ticketAna.votacaoId, ctx.votacaoId);
    assert.equal(ticketAna.filme.tmdbId, 598);
    assert.equal(ticketAna.filme.titulo, "Cidade de Deus");
    assert.equal(ticketAna.filme.diretor, "Fernando Meirelles");

    // Não pode resgatar duas vezes na mesma sessão
    await assert.rejects(
      ctx.ticketService.resgatarTicketPorCodigo(ctx.tokenAna, "CINE-598"),
      { status: 409 },
    );

    // Fecha o check-in por código -> Bruno não consegue mais por código
    await ctx.ticketService.alterarStatusSessao(
      ctx.tokenOrg,
      ctx.votacaoId,
      false,
    );
    await assert.rejects(
      ctx.ticketService.resgatarTicketPorCodigo(ctx.tokenBruno, "CINE-598"),
      { status: 409 },
    );

    // Mas organizador ainda pode registrar presença manualmente para Bruno
    const ticketBruno = await ctx.ticketService.registrarPresenca(
      ctx.tokenOrg,
      ctx.votacaoId,
      ctx.bruno.email,
    );
    assert.equal(ticketBruno.userId, ctx.bruno.id);

    // Reabre o banco para garantir persistência real no SQLite
    db.close();
    db = abrirBancoSqlite(arquivo);
    const { ticketService: ticketServiceReaberto } = prepararServicos(db);

    const ticketsAna = await ticketServiceReaberto.listarTicketsDoUsuario(
      ctx.ana.id,
    );
    assert.equal(ticketsAna.length, 1);
    assert.equal(ticketsAna[0].codigoTicket, ticketAna.codigoTicket);
    assert.equal(ticketsAna[0].filme.titulo, "Cidade de Deus");

    const detalhes = await ticketServiceReaberto.obterDetalhesSessaoOrganizador(
      ctx.tokenOrg,
      ctx.votacaoId,
    );
    assert.equal(detalhes.sessao?.ativa, false);
    assert.equal(detalhes.participantes.length, 2);
  } finally {
    db.close();
    for (const sufixo of ["", "-wal", "-shm"]) {
      try {
        Deno.removeSync(`${arquivo}${sufixo}`);
      } catch {
        /* arquivo pode não existir */
      }
    }
  }
});

Deno.test("API Tickets: endpoints de resgate, presença e listagem no perfil", async () => {
  const db = abrirBancoSqlite(":memory:");
  const usuarioRepo = criarUsuarioRepository(db);
  const sessaoRepo = criarSessaoRepository(db);
  const portfolioRepo = criarPortfolioRepository(db);
  const votacaoRepo = criarVotacaoRepository(db);
  const ticketRepo = criarTicketRepository(db);

  const authService = criarAuthService({ usuarioRepo, sessaoRepo });
  const portfolioService = criarPortfolioService({
    authService,
    portfolioRepo,
  });
  const votacaoService = criarVotacaoService({
    authService,
    portfolioRepo,
    votacaoRepo,
  });
  const ticketService = criarTicketService({
    authService,
    usuarioRepo,
    votacaoRepo,
    ticketRepo,
  });

  await authService.garantirOrganizadorInicial({
    nome: "Organizador",
    email: "org@unifesp.br",
    senha: "senha123",
  });
  const membro = await authService.cadastrarMembro({
    nome: "Clara",
    email: "clara@unifesp.br",
    senha: "senha123",
  });
  const { token: tokenOrg } = await authService.login({
    email: "org@unifesp.br",
    senha: "senha123",
  });
  const { token: tokenClara } = await authService.login({
    email: membro.email,
    senha: "senha123",
  });

  await portfolioService.adicionarFilme(tokenOrg, {
    id: 27205,
    title: "A Origem",
    poster_path: null,
    overview: "Sonhos dentro de sonhos.",
    release_date: "2010-07-16",
    director: "Christopher Nolan",
  });
  const votacao = await votacaoService.criarVotacao(tokenOrg, 3);
  assert.ok(votacao.id !== null);
  await votacaoService.indicarFilme(tokenClara, 27205);
  await votacaoService.encerrarIndicacoes(tokenOrg, () => 0);
  await votacaoService.votar(tokenClara, 27205, "Imperdível no telão!");
  await votacaoService.encerrarVotacao(tokenOrg);

  const app = criarApp({
    authService,
    portfolioService,
    votacaoService,
    ticketService,
    usuarioRepo,
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;

  try {
    // Sem sessão -> 401
    const resSemAuth = await fetch(`${base}/tickets/resgatar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codigo: "CINE-1-ABCD" }),
    });
    assert.equal(resSemAuth.status, 401);

    // Membro tentando abrir sessão -> 403
    const resMembroSessao = await fetch(
      `${base}/tickets/sessoes/${votacao.id}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenClara}`,
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(resMembroSessao.status, 403);

    // Organizador abre sessão -> 201
    const resAbrir = await fetch(`${base}/tickets/sessoes/${votacao.id}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenOrg}`,
      },
      body: JSON.stringify({ codigo: "ORIGEM2026" }),
    });
    assert.equal(resAbrir.status, 201);

    // Clara resgata o ticket -> 201
    const resResgate = await fetch(`${base}/tickets/resgatar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenClara}`,
      },
      body: JSON.stringify({ codigo: "ORIGEM2026" }),
    });
    assert.equal(resResgate.status, 201);
    const { ticket } = await resResgate.json();
    assert.equal(ticket.filme.titulo, "A Origem");
    assert.equal(ticket.votacaoId, votacao.id);

    // Listagem pública dos tickets na página do usuário
    const resLista = await fetch(`${base}/tickets/usuario/${membro.id}`);
    assert.equal(resLista.status, 200);
    const { tickets } = await resLista.json();
    assert.equal(tickets.length, 1);
    assert.equal(tickets[0].codigoTicket, ticket.codigoTicket);
    assert.equal("email" in tickets[0], false);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((erro) => (erro ? reject(erro) : resolve()))
    );
    db.close();
  }
});
