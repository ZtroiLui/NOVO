import type { Prisma, PrismaClient } from "@prisma/client";
import {
  type NovaSessaoPresencialInput,
  type NovoTicketInput,
  type ParticipanteTicket,
  SessaoPresencial,
  Ticket,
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

/** Repositório Prisma de tickets e sessões presenciais. */
export class PrismaTicketRepository implements TicketRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  private converterTicket(row: TicketRow): Ticket {
    return new Ticket({
      id: row.id,
      userId: row.userId,
      votacaoId: row.votacaoId,
      filme: row.filme,
      codigoTicket: row.codigoTicket,
      selo: Ticket.lerSelo(row.selo),
      obtidoEm: row.obtidoEm,
    });
  }

  private converterSessao(row: SessaoRow): SessaoPresencial {
    return new SessaoPresencial({
      votacaoId: row.votacaoId,
      filme: row.filme,
      codigoAcesso: row.codigoAcesso,
      ativa: row.ativa,
      criadaEm: row.criadaEm,
    });
  }

  async emitirTicket(dados: NovoTicketInput): Promise<Ticket> {
    const row = await this.prisma.ticket.create({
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
    return this.converterTicket(row);
  }

  async buscarTicketDoUsuarioNaVotacao(
    userId: number,
    votacaoId: number,
  ): Promise<Ticket | null> {
    const row = await this.prisma.ticket.findUnique({
      where: { votacaoId_userId: { votacaoId, userId } },
      include: includeFilme,
    });
    return row ? this.converterTicket(row) : null;
  }

  async listarTicketsPorUsuario(userId: number): Promise<Ticket[]> {
    const rows = await this.prisma.ticket.findMany({
      where: { userId },
      orderBy: { id: "desc" },
      include: includeFilme,
    });
    return rows.map((row) => this.converterTicket(row));
  }

  async listarParticipantesDaVotacao(
    votacaoId: number,
  ): Promise<ParticipanteTicket[]> {
    const rows = await this.prisma.ticket.findMany({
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
  }

  async salvarSessaoPresencial(
    dados: NovaSessaoPresencialInput,
  ): Promise<SessaoPresencial> {
    const row = await this.prisma.sessaoPresencial.upsert({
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
    return this.converterSessao(row);
  }

  async buscarSessaoPorVotacao(
    votacaoId: number,
  ): Promise<SessaoPresencial | null> {
    const row = await this.prisma.sessaoPresencial.findUnique({
      where: { votacaoId },
      include: includeFilme,
    });
    return row ? this.converterSessao(row) : null;
  }

  async buscarSessaoPorCodigo(
    codigoAcesso: string,
  ): Promise<SessaoPresencial | null> {
    const row = await this.prisma.sessaoPresencial.findUnique({
      where: { codigoAcesso },
      include: includeFilme,
    });
    return row ? this.converterSessao(row) : null;
  }

  async atualizarStatusSessao(
    votacaoId: number,
    ativa: boolean,
  ): Promise<SessaoPresencial> {
    const row = await this.prisma.sessaoPresencial.update({
      where: { votacaoId },
      data: { ativa },
      include: includeFilme,
    });
    return this.converterSessao(row);
  }
}
