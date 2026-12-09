import process from "node:process";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../infra/prisma/client.ts";
import { criarPrismaJornalRepository } from "../infra/prisma/jornalRepository.ts";
import { criarPrismaPortfolioRepository } from "../infra/prisma/portfolioRepository.ts";
import { criarPrismaSessaoRepository } from "../infra/prisma/sessaoRepository.ts";
import { criarPrismaTicketRepository } from "../infra/prisma/ticketRepository.ts";
import { criarPrismaUsuarioRepository } from "../infra/prisma/usuarioRepository.ts";
import { criarPrismaVotacaoRepository } from "../infra/prisma/votacaoRepository.ts";
import { criarAuthService } from "../services/authService.ts";
import { criarJornalService } from "../services/jornalService.ts";
import { criarPortfolioService } from "../services/portfolioService.ts";
import { criarTicketService } from "../services/ticketService.ts";
import { criarVotacaoService } from "../services/votacaoService.ts";
import { criarApp } from "./_app.ts";

const usuarioRepo = criarPrismaUsuarioRepository(prisma);
const sessaoRepo = criarPrismaSessaoRepository(prisma);
const portfolioRepo = criarPrismaPortfolioRepository(prisma);
const votacaoRepo = criarPrismaVotacaoRepository(prisma);
const jornalRepo = criarPrismaJornalRepository(prisma);
const ticketRepo = criarPrismaTicketRepository(prisma);

const authService = criarAuthService({ usuarioRepo, sessaoRepo });
const portfolioService = criarPortfolioService({ authService, portfolioRepo });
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

let adminInicialPromise: Promise<void> | null = null;

function garantirAdminUmaVez(): Promise<void> {
  if (adminInicialPromise) return adminInicialPromise;

  const email = process.env.ADMIN_EMAIL;
  const senha = process.env.ADMIN_SENHA;
  const nome = process.env.ADMIN_NOME ?? "Organizador Inicial";

  if (!email || !senha) {
    adminInicialPromise = Promise.resolve();
    return adminInicialPromise;
  }

  adminInicialPromise = authService
    .garantirOrganizadorInicial({ nome, email, senha })
    .then(() => undefined)
    .catch((erro) => {
      adminInicialPromise = null;
      throw erro;
    });

  return adminInicialPromise;
}

const rootApp = express();

// Garante a criação do organizador inicial no primeiro acesso (cold start)
rootApp.use(async (_req: Request, _res: Response, next: NextFunction) => {
  try {
    await garantirAdminUmaVez();
    next();
  } catch (erro) {
    next(erro);
  }
});

rootApp.use(
  criarApp({
    authService,
    portfolioService,
    votacaoService,
    jornalService,
    ticketService,
    usuarioRepo,
  }),
);

export default rootApp;
