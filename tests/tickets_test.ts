import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { criarApp } from "../api/_app.ts";
import { Ticket } from "../domain/ticket.ts";
import { abrirBancoSqlite } from "../infra/sqlite/database.ts";
import { SqliteJornalRepository } from "../infra/sqlite/jornalRepository.ts";
import { SqlitePortfolioRepository } from "../infra/sqlite/portfolioRepository.ts";
import { SqliteSessaoRepository } from "../infra/sqlite/sessaoRepository.ts";
import { SqliteTicketRepository } from "../infra/sqlite/ticketRepository.ts";
import { SqliteUsuarioRepository } from "../infra/sqlite/usuarioRepository.ts";
import { SqliteVotacaoRepository } from "../infra/sqlite/votacaoRepository.ts";
import { AuthService } from "../services/authService.ts";
import { PortfolioService } from "../services/portfolioService.ts";
import { TicketService } from "../services/ticketService.ts";
import { VotacaoService } from "../services/votacaoService.ts";

function prepararServicos(db: ReturnType<typeof abrirBancoSqlite>) {
  const usuarioRepo = new SqliteUsuarioRepository(db);
  const sessaoRepo = new SqliteSessaoRepository(db);
  const portfolioRepo = new SqlitePortfolioRepository(db);
  const votacaoRepo = new SqliteVotacaoRepository(db);
  const ticketRepo = new SqliteTicketRepository(db);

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
  const ticketService = new TicketService({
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
  const usuarioRepo = new SqliteUsuarioRepository(db);
  const sessaoRepo = new SqliteSessaoRepository(db);
  const portfolioRepo = new SqlitePortfolioRepository(db);
  const votacaoRepo = new SqliteVotacaoRepository(db);
  const ticketRepo = new SqliteTicketRepository(db);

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
  const ticketService = new TicketService({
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
    assert.equal(ticket.selo, "CURADOR");

    // Listagem pública dos tickets na página do usuário
    const resLista = await fetch(`${base}/tickets/usuario/${membro.id}`);
    assert.equal(resLista.status, 200);
    const { tickets } = await resLista.json();
    assert.equal(tickets.length, 1);
    assert.equal(tickets[0].codigoTicket, ticket.codigoTicket);
    assert.equal(tickets[0].selo, "CURADOR");
    assert.equal("email" in tickets[0], false);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((erro) => (erro ? reject(erro) : resolve()))
    );
    db.close();
  }
});

Deno.test("Selos de Ticket: regra pura de prioridade e integração com Jornal", async () => {
  // 1. Valida todos os 6 selos e a prioridade na função pura do domínio
  assert.equal(
    Ticket.calcularSelo({
      indicouVencedor: true,
      votouNoVencedor: true,
      totalTicketsAnteriores: 5,
      mencionouFilmeNoJornal: true,
      totalPublicacoesJornal: 10,
    }),
    "CURADOR",
  );
  assert.equal(
    Ticket.calcularSelo({
      indicouVencedor: false,
      votouNoVencedor: true,
      totalTicketsAnteriores: 5,
      mencionouFilmeNoJornal: true,
      totalPublicacoesJornal: 1,
    }),
    "CRITICO",
  );
  assert.equal(
    Ticket.calcularSelo({
      indicouVencedor: false,
      votouNoVencedor: false,
      totalTicketsAnteriores: 2,
      mencionouFilmeNoJornal: false,
      totalPublicacoesJornal: 0,
    }),
    "MARATONISTA",
  );
  assert.equal(
    Ticket.calcularSelo({
      indicouVencedor: false,
      votouNoVencedor: true,
      totalTicketsAnteriores: 1,
      mencionouFilmeNoJornal: false,
      totalPublicacoesJornal: 0,
    }),
    "PROFETA",
  );
  assert.equal(
    Ticket.calcularSelo({
      indicouVencedor: false,
      votouNoVencedor: false,
      totalTicketsAnteriores: 0,
      mencionouFilmeNoJornal: false,
      totalPublicacoesJornal: 0,
    }),
    "ESTREANTE",
  );
  assert.equal(
    Ticket.calcularSelo({
      indicouVencedor: false,
      votouNoVencedor: false,
      totalTicketsAnteriores: 1,
      mencionouFilmeNoJornal: false,
      totalPublicacoesJornal: 0,
    }),
    "PLATEIA",
  );

  // 2. Integração real com Jornal: usuário que mencionou o filme recebe selo CRITICO
  const db = abrirBancoSqlite(":memory:");
  try {
    const usuarioRepo = new SqliteUsuarioRepository(db);
    const sessaoRepo = new SqliteSessaoRepository(db);
    const portfolioRepo = new SqlitePortfolioRepository(db);
    const votacaoRepo = new SqliteVotacaoRepository(db);
    const ticketRepo = new SqliteTicketRepository(db);
    const jornalRepo = new SqliteJornalRepository(db);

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
    const ticketService = new TicketService({
      authService,
      usuarioRepo,
      votacaoRepo,
      ticketRepo,
      jornalRepo,
    });

    await authService.garantirOrganizadorInicial({
      nome: "Organizador",
      email: "org@unifesp.br",
      senha: "senha123",
    });
    const critico = await authService.cadastrarMembro({
      nome: "Lucas Crítico",
      email: "lucas@unifesp.br",
      senha: "senha123",
    });
    const estreante = await authService.cadastrarMembro({
      nome: "Sofia Estreante",
      email: "sofia@unifesp.br",
      senha: "senha123",
    });

    const { token: tokenOrg } = await authService.login({
      email: "org@unifesp.br",
      senha: "senha123",
    });
    const { token: tokenLucas } = await authService.login({
      email: critico.email,
      senha: "senha123",
    });
    const { token: tokenSofia } = await authService.login({
      email: estreante.email,
      senha: "senha123",
    });

    await portfolioService.adicionarFilme(tokenOrg, {
      id: 157336,
      title: "Interestelar",
      poster_path: null,
      overview: "Ficção científica.",
      release_date: "2014-11-05",
      director: "Christopher Nolan",
    });

    const votacao = await votacaoService.criarVotacao(tokenOrg, 3);
    assert.ok(votacao.id !== null);
    await votacaoService.indicarFilme(tokenOrg, 157336);
    await votacaoService.encerrarIndicacoes(tokenOrg, () => 0);
    await votacaoService.votar(tokenOrg, 157336, "Clássico moderno.");
    await votacaoService.encerrarVotacao(tokenOrg);

    // Lucas menciona o filme no Jornal antes de resgatar o ticket
    await jornalRepo.criar({
      autorId: critico.id,
      texto: "Análise de Interestelar!",
      paiId: null,
      criadaEm: new Date(),
      imagens: [],
      filmeMencionado: {
        tmdbId: 157336,
        titulo: "Interestelar",
        poster: null,
      },
    });

    await ticketService.abrirSessaoPresencial(tokenOrg, votacao.id, "INTER26");

    const ticketLucas = await ticketService.resgatarTicketPorCodigo(
      tokenLucas,
      "INTER26",
    );
    assert.equal(ticketLucas.selo, "CRITICO");

    const ticketSofia = await ticketService.resgatarTicketPorCodigo(
      tokenSofia,
      "INTER26",
    );
    assert.equal(ticketSofia.selo, "ESTREANTE");
  } finally {
    db.close();
  }
});
