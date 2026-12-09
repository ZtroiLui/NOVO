import process from "node:process";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../infra/prisma/client.ts";
import { PrismaJornalRepository } from "../infra/prisma/jornalRepository.ts";
import { PrismaPortfolioRepository } from "../infra/prisma/portfolioRepository.ts";
import { PrismaSessaoRepository } from "../infra/prisma/sessaoRepository.ts";
import { PrismaTicketRepository } from "../infra/prisma/ticketRepository.ts";
import { PrismaUsuarioRepository } from "../infra/prisma/usuarioRepository.ts";
import { PrismaVotacaoRepository } from "../infra/prisma/votacaoRepository.ts";
import { AuthService } from "../services/authService.ts";
import { JornalService } from "../services/jornalService.ts";
import { PortfolioService } from "../services/portfolioService.ts";
import { TicketService } from "../services/ticketService.ts";
import { VotacaoService } from "../services/votacaoService.ts";
import { criarApp } from "./_app.ts";

const usuarioRepo = new PrismaUsuarioRepository(prisma);
const sessaoRepo = new PrismaSessaoRepository(prisma);
const portfolioRepo = new PrismaPortfolioRepository(prisma);
const votacaoRepo = new PrismaVotacaoRepository(prisma);
const jornalRepo = new PrismaJornalRepository(prisma);
const ticketRepo = new PrismaTicketRepository(prisma);

const authService = new AuthService({ usuarioRepo, sessaoRepo });
const portfolioService = new PortfolioService({ authService, portfolioRepo });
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
