import type { Prisma, PrismaClient } from "@prisma/client";
import {
  lerSeloTicket,
  type NovaSessaoPresencialInput,
  type NovoTicketInput,
  type ParticipanteTicket,
  type SessaoPresencial,
  type Ticket,
  type TicketRepository,
} from "../../domain/ticket.ts";

const includeFilme = {
  filme: {
    select: {
      tmdbId: true,
      titulo: true,
      poster: true,
      diretor: true,
      dataLancamento: true,
    },
  },
} satisfies Prisma.TicketInclude;

type TicketRow = Prisma.TicketGetPayload<{ include: typeof includeFilme }>;
type SessaoRow = Prisma.SessaoPresencialGetPayload<{
  include: typeof includeFilme;
}>;

function converterTicket(row: TicketRow): Ticket {
  return {
    id: row.id,
    userId: row.userId,
    votacaoId: row.votacaoId,
    filme: row.filme,
    codigoTicket: row.codigoTicket,
    selo: lerSeloTicket(row.selo),
    obtidoEm: row.obtidoEm,
  };
}

function converterSessao(row: SessaoRow): SessaoPresencial {
  return {
    votacaoId: row.votacaoId,
    filme: row.filme,
    codigoAcesso: row.codigoAcesso,
    ativa: row.ativa,
    criadaEm: row.criadaEm,
  };
}

export function criarPrismaTicketRepository(
  prisma: PrismaClient,
): TicketRepository {
  return {
    async emitirTicket(dados: NovoTicketInput): Promise<Ticket> {
      const row = await prisma.ticket.create({
        data: {
          userId: dados.userId,
          votacaoId: dados.votacaoId,
          tmdbId: dados.tmdbId,
          codigoTicket: dados.codigoTicket,
          selo: dados.selo,
          obtidoEm: dados.obtidoEm,
        },
        include: includeFilme,
      });
      return converterTicket(row);
    },

    async buscarTicketDoUsuarioNaVotacao(
      userId: number,
      votacaoId: number,
    ): Promise<Ticket | null> {
      const row = await prisma.ticket.findUnique({
        where: { votacaoId_userId: { votacaoId, userId } },
        include: includeFilme,
      });
      return row ? converterTicket(row) : null;
    },

    async listarTicketsPorUsuario(userId: number): Promise<Ticket[]> {
      const rows = await prisma.ticket.findMany({
        where: { userId },
        orderBy: { id: "desc" },
        include: includeFilme,
      });
      return rows.map(converterTicket);
    },

    async listarParticipantesDaVotacao(
      votacaoId: number,
    ): Promise<ParticipanteTicket[]> {
      const rows = await prisma.ticket.findMany({
        where: { votacaoId },
        orderBy: { id: "desc" },
        include: { usuario: { select: { nome: true } } },
      });
      return rows.map((row) => ({
        ticketId: row.id,
        userId: row.userId,
        nome: row.usuario.nome,
        codigoTicket: row.codigoTicket,
        obtidoEm: row.obtidoEm,
      }));
    },

    async salvarSessaoPresencial(
      dados: NovaSessaoPresencialInput,
    ): Promise<SessaoPresencial> {
      const row = await prisma.sessaoPresencial.upsert({
        where: { votacaoId: dados.votacaoId },
        create: {
          votacaoId: dados.votacaoId,
          tmdbId: dados.tmdbId,
          codigoAcesso: dados.codigoAcesso,
          ativa: dados.ativa,
          criadaEm: dados.criadaEm,
        },
        update: {
          tmdbId: dados.tmdbId,
          codigoAcesso: dados.codigoAcesso,
          ativa: dados.ativa,
        },
        include: includeFilme,
      });
      return converterSessao(row);
    },

    async buscarSessaoPorVotacao(
      votacaoId: number,
    ): Promise<SessaoPresencial | null> {
      const row = await prisma.sessaoPresencial.findUnique({
        where: { votacaoId },
        include: includeFilme,
      });
      return row ? converterSessao(row) : null;
    },

    async buscarSessaoPorCodigo(
      codigoAcesso: string,
    ): Promise<SessaoPresencial | null> {
      const row = await prisma.sessaoPresencial.findUnique({
        where: { codigoAcesso },
        include: includeFilme,
      });
      return row ? converterSessao(row) : null;
    },

    async atualizarStatusSessao(
      votacaoId: number,
      ativa: boolean,
    ): Promise<SessaoPresencial> {
      const row = await prisma.sessaoPresencial.update({
        where: { votacaoId },
        data: { ativa },
        include: includeFilme,
      });
      return converterSessao(row);
    },
  };
}
