import { abrirBancoSqlite } from "../infra/sqlite/database.ts";
import { SqliteJornalRepository } from "../infra/sqlite/jornalRepository.ts";
import { SqlitePortfolioRepository } from "../infra/sqlite/portfolioRepository.ts";
import { SqliteSessaoRepository } from "../infra/sqlite/sessaoRepository.ts";
import { SqliteTicketRepository } from "../infra/sqlite/ticketRepository.ts";
import { SqliteUsuarioRepository } from "../infra/sqlite/usuarioRepository.ts";
import { SqliteVotacaoRepository } from "../infra/sqlite/votacaoRepository.ts";
import { AuthService } from "../services/authService.ts";
import { JornalService } from "../services/jornalService.ts";
import { PortfolioService } from "../services/portfolioService.ts";
import { TicketService } from "../services/ticketService.ts";
import { VotacaoService } from "../services/votacaoService.ts";
import { criarApp } from "./_app.ts";

async function iniciarServidor(): Promise<void> {
  const porta = Number(Deno.env.get("PORT") ?? "3000");
  const dbPath = Deno.env.get("DB_PATH") ?? "data/filmatico.db";
  const db = abrirBancoSqlite(dbPath);

  const usuarioRepo = new SqliteUsuarioRepository(db);
  const sessaoRepo = new SqliteSessaoRepository(db);
  const portfolioRepo = new SqlitePortfolioRepository(db);
  const votacaoRepo = new SqliteVotacaoRepository(db);
  const jornalRepo = new SqliteJornalRepository(db);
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
  const jornalService = new JornalService({
    authService,
    usuarioRepo,
    jornalRepo,
  });
  const ticketService = new TicketService({
    authService,
    usuarioRepo,
    votacaoRepo,
    ticketRepo,
    jornalRepo,
  });

  const adminEmail = Deno.env.get("ADMIN_EMAIL");
  const adminSenha = Deno.env.get("ADMIN_SENHA");
  const adminNome = Deno.env.get("ADMIN_NOME") ?? "Organizador Inicial";
  if (adminEmail && adminSenha) {
    await authService.garantirOrganizadorInicial({
      nome: adminNome,
      email: adminEmail,
      senha: adminSenha,
    });
  }

  const app = criarApp({
    authService,
    portfolioService,
    votacaoService,
    jornalService,
    ticketService,
    usuarioRepo,
  });

  const server = app.listen(porta, () => {
    console.log(`Filmático REST API rodando em http://localhost:${porta}/api`);
  });

  const encerrar = () => {
    server.close(() => {
      db.close();
      Deno.exit(0);
    });
  };

  Deno.addSignalListener("SIGINT", encerrar);
}

if (import.meta.main) {
  await iniciarServidor();
}
