import type { TmdbMovie } from "./filme.ts";
import type { VotacaoSemanal } from "./votacaoSemanal.ts";

export type SeloTicket =
  | "CURADOR"
  | "CRITICO"
  | "MARATONISTA"
  | "PROFETA"
  | "ESTREANTE"
  | "PLATEIA";

export interface ContextoSeloTicket {
  readonly indicouVencedor: boolean;
  readonly votouNoVencedor: boolean;
  readonly totalTicketsAnteriores: number;
  readonly mencionouFilmeNoJornal: boolean;
  readonly totalPublicacoesJornal: number;
}

export interface FilmeTicket {
  readonly tmdbId: number;
  readonly titulo: string;
  readonly poster: string | null;
  readonly diretor: string | null;
  readonly dataLancamento: string | null;
}

export interface DadosTicket {
  readonly id: number;
  readonly userId: number;
  readonly votacaoId: number;
  readonly filme: FilmeTicket;
  readonly codigoTicket: string;
  readonly selo: SeloTicket;
  readonly obtidoEm: Date;
}

export class Ticket {
  public readonly id: number;
  public readonly userId: number;
  public readonly votacaoId: number;
  public readonly filme: FilmeTicket;
  public readonly codigoTicket: string;
  public readonly selo: SeloTicket;
  public readonly obtidoEm: Date;

  constructor(dados: DadosTicket) {
    this.id = dados.id;
    this.userId = dados.userId;
    this.votacaoId = dados.votacaoId;
    this.filme = dados.filme;
    this.codigoTicket = dados.codigoTicket;
    this.selo = dados.selo;
    this.obtidoEm = dados.obtidoEm;
  }

  /** Define o selo do ticket seguindo a ordem de prioridade do cineclube. */
  static calcularSelo(ctx: ContextoSeloTicket): SeloTicket {
    if (ctx.indicouVencedor) return "CURADOR";
    if (ctx.mencionouFilmeNoJornal || ctx.totalPublicacoesJornal >= 3) {
      return "CRITICO";
    }
    if (ctx.totalTicketsAnteriores >= 2) return "MARATONISTA";
    if (ctx.votouNoVencedor) return "PROFETA";
    if (ctx.totalTicketsAnteriores === 0) return "ESTREANTE";
    return "PLATEIA";
  }

  static lerSelo(valor: unknown): SeloTicket {
    if (
      valor === "CURADOR" ||
      valor === "CRITICO" ||
      valor === "MARATONISTA" ||
      valor === "PROFETA" ||
      valor === "ESTREANTE" ||
      valor === "PLATEIA"
    ) {
      return valor;
    }
    return "PLATEIA";
  }
}

const CODIGO_ACESSO_REGEX = /^[A-Z0-9-]{4,24}$/;

export interface DadosSessaoPresencial {
  readonly votacaoId: number;
  readonly filme: FilmeTicket;
  readonly codigoAcesso: string;
  readonly ativa: boolean;
  readonly criadaEm: Date;
}

export class SessaoPresencial {
  public readonly votacaoId: number;
  public readonly filme: FilmeTicket;
  public readonly codigoAcesso: string;
  public readonly ativa: boolean;
  public readonly criadaEm: Date;

  constructor(dados: DadosSessaoPresencial) {
    this.votacaoId = dados.votacaoId;
    this.filme = dados.filme;
    this.codigoAcesso = dados.codigoAcesso;
    this.ativa = dados.ativa;
    this.criadaEm = dados.criadaEm;
  }

  /** Normaliza e valida um código de presença de sessão presencial. */
  static validarCodigoAcesso(valor: string): string {
    const normalizado = valor.trim().toUpperCase();
    if (!CODIGO_ACESSO_REGEX.test(normalizado)) {
      throw new Error(
        "Código da sessão deve ter entre 4 e 24 caracteres (letras, números ou hífen)",
      );
    }
    return normalizado;
  }

  /** Garante que a votação está encerrada e possui um filme vencedor. */
  static exigirVotacaoComVencedor(votacao: VotacaoSemanal | null): {
    votacaoId: number;
    vencedor: TmdbMovie;
  } {
    if (!votacao || votacao.id === null) {
      throw new Error("Votação não encontrada");
    }
    if (votacao.getStatus() !== "ENCERRADA") {
      throw new Error(
        "A sessão presencial só pode ocorrer após o encerramento da votação",
      );
    }
    const vencedor = votacao.filmeVencedor();
    if (!vencedor) {
      throw new Error("Esta votação foi encerrada sem filme vencedor");
    }
    return { votacaoId: votacao.id, vencedor };
  }
}

export interface ParticipanteTicket {
  readonly ticketId: number;
  readonly userId: number;
  readonly nome: string;
  readonly codigoTicket: string;
  readonly obtidoEm: Date;
}

export interface NovoTicketInput {
  readonly userId: number;
  readonly votacaoId: number;
  readonly tmdbId: number;
  readonly codigoTicket: string;
  readonly selo: SeloTicket;
  readonly obtidoEm: Date;
}

export interface NovaSessaoPresencialInput {
  readonly votacaoId: number;
  readonly tmdbId: number;
  readonly codigoAcesso: string;
  readonly ativa: boolean;
  readonly criadaEm: Date;
}

export interface TicketRepository {
  emitirTicket(dados: NovoTicketInput): Promise<Ticket>;
  buscarTicketDoUsuarioNaVotacao(
    userId: number,
    votacaoId: number,
  ): Promise<Ticket | null>;
  listarTicketsPorUsuario(userId: number): Promise<Ticket[]>;
  listarParticipantesDaVotacao(
    votacaoId: number,
  ): Promise<ParticipanteTicket[]>;
  salvarSessaoPresencial(
    dados: NovaSessaoPresencialInput,
  ): Promise<SessaoPresencial>;
  buscarSessaoPorVotacao(votacaoId: number): Promise<SessaoPresencial | null>;
  buscarSessaoPorCodigo(codigoAcesso: string): Promise<SessaoPresencial | null>;
  atualizarStatusSessao(
    votacaoId: number,
    ativa: boolean,
  ): Promise<SessaoPresencial>;
}
