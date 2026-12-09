import { abrirBancoSqlite } from "../infra/sqlite/database.ts";
import { criarJornalRepository } from "../infra/sqlite/jornalRepository.ts";
import { criarPortfolioRepository } from "../infra/sqlite/portfolioRepository.ts";
import { criarSessaoRepository } from "../infra/sqlite/sessaoRepository.ts";
import { criarTicketRepository } from "../infra/sqlite/ticketRepository.ts";
import { criarUsuarioRepository } from "../infra/sqlite/usuarioRepository.ts";
import { criarVotacaoRepository } from "../infra/sqlite/votacaoRepository.ts";
import { criarAuthService } from "../services/authService.ts";
import { criarJornalService } from "../services/jornalService.ts";
import { criarPortfolioService } from "../services/portfolioService.ts";
import { criarTicketService } from "../services/ticketService.ts";
import { criarVotacaoService } from "../services/votacaoService.ts";
import { criarApp } from "./_app.ts";

async function iniciarServidor(): Promise<void> {
  const porta = Number(Deno.env.get("PORT") ?? "3000");
  const dbPath = Deno.env.get("DB_PATH") ?? "data/filmatico.db";
  const db = abrirBancoSqlite(dbPath);

  const usuarioRepo = criarUsuarioRepository(db);
  const sessaoRepo = criarSessaoRepository(db);
  const portfolioRepo = criarPortfolioRepository(db);
  const votacaoRepo = criarVotacaoRepository(db);
  const jornalRepo = criarJornalRepository(db);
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
  const jornalService = criarJornalService({
    authService,
    usuarioRepo,
    jornalRepo,
  });
  const ticketService = criarTicketService({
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
