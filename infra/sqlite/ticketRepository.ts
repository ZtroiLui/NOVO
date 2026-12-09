import type { DatabaseSync, StatementSync } from "node:sqlite";
import {
  type FilmeTicket,
  type NovaSessaoPresencialInput,
  type NovoTicketInput,
  type ParticipanteTicket,
  SessaoPresencial,
  Ticket,
  type TicketRepository,
} from "../../domain/ticket.ts";

const SELECT_TICKET = `
  SELECT t.id, t.user_id, t.votacao_id, t.tmdb_id, t.codigo_ticket, t.selo, t.obtido_em,
         p.titulo, p.poster, p.diretor, p.data_lancamento
  FROM tickets t
  JOIN portfolio_filmes p ON p.tmdb_id = t.tmdb_id
`;

const SELECT_SESSAO = `
  SELECT s.votacao_id, s.tmdb_id, s.codigo_acesso, s.ativa, s.criada_em,
         p.titulo, p.poster, p.diretor, p.data_lancamento
  FROM sessoes_presenciais s
  JOIN portfolio_filmes p ON p.tmdb_id = s.tmdb_id
`;

/** Repositório SQLite de tickets e sessões presenciais. */
export class SqliteTicketRepository implements TicketRepository {
  private readonly stmtInserirTicket: StatementSync;
  private readonly stmtBuscarTicketPorId: StatementSync;
  private readonly stmtBuscarTicketUsuarioVotacao: StatementSync;
  private readonly stmtListarPorUsuario: StatementSync;
  private readonly stmtListarParticipantes: StatementSync;
  private readonly stmtSalvarSessao: StatementSync;
  private readonly stmtBuscarSessaoPorVotacao: StatementSync;
  private readonly stmtBuscarSessaoPorCodigo: StatementSync;
  private readonly stmtAtualizarStatusSessao: StatementSync;

  constructor(db: DatabaseSync) {
    this.stmtInserirTicket = db.prepare(`
      INSERT INTO tickets (user_id, votacao_id, tmdb_id, codigo_ticket, selo, obtido_em)
      VALUES (?, ?, ?, ?, ?, ?)
      RETURNING id
    `);
    this.stmtBuscarTicketPorId = db.prepare(`${SELECT_TICKET} WHERE t.id = ?`);
    this.stmtBuscarTicketUsuarioVotacao = db.prepare(
      `${SELECT_TICKET} WHERE t.user_id = ? AND t.votacao_id = ?`,
    );
    this.stmtListarPorUsuario = db.prepare(
      `${SELECT_TICKET} WHERE t.user_id = ? ORDER BY t.id DESC`,
    );
    this.stmtListarParticipantes = db.prepare(`
      SELECT t.id AS ticket_id, t.user_id, u.nome, t.codigo_ticket, t.obtido_em
      FROM tickets t
      JOIN usuarios u ON u.id = t.user_id
      WHERE t.votacao_id = ?
      ORDER BY t.id DESC
    `);
    this.stmtSalvarSessao = db.prepare(`
      INSERT INTO sessoes_presenciais (votacao_id, tmdb_id, codigo_acesso, ativa, criada_em)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(votacao_id) DO UPDATE SET
        tmdb_id = excluded.tmdb_id,
        codigo_acesso = excluded.codigo_acesso,
        ativa = excluded.ativa
    `);
    this.stmtBuscarSessaoPorVotacao = db.prepare(
      `${SELECT_SESSAO} WHERE s.votacao_id = ?`,
    );
    this.stmtBuscarSessaoPorCodigo = db.prepare(
      `${SELECT_SESSAO} WHERE s.codigo_acesso = ?`,
    );
    this.stmtAtualizarStatusSessao = db.prepare(`
      UPDATE sessoes_presenciais
      SET ativa = ?
      WHERE votacao_id = ?
    `);
  }

  private lerFilmeTicket(row: Record<string, unknown>): FilmeTicket {
    if (
      typeof row.tmdb_id !== "number" ||
      typeof row.titulo !== "string" ||
      (row.poster !== null && typeof row.poster !== "string") ||
      (row.diretor !== null && typeof row.diretor !== "string") ||
      (row.data_lancamento !== null && typeof row.data_lancamento !== "string")
    ) {
      throw new Error("Dados do filme corrompidos no ticket");
    }
    return {
      tmdbId: row.tmdb_id,
      titulo: row.titulo,
      poster: row.poster,
      diretor: row.diretor,
      dataLancamento: row.data_lancamento,
    };
  }

  private rowParaTicket(row: Record<string, unknown>): Ticket {
    if (
      typeof row.id !== "number" ||
      typeof row.user_id !== "number" ||
      typeof row.votacao_id !== "number" ||
      typeof row.codigo_ticket !== "string" ||
      typeof row.obtido_em !== "string"
    ) {
      throw new Error("Registro de ticket corrompido no banco");
    }
    return new Ticket({
      id: row.id,
      userId: row.user_id,
      votacaoId: row.votacao_id,
      filme: this.lerFilmeTicket(row),
      codigoTicket: row.codigo_ticket,
      selo: Ticket.lerSelo(row.selo),
      obtidoEm: new Date(row.obtido_em),
    });
  }

  private rowParaSessao(row: Record<string, unknown>): SessaoPresencial {
    if (
      typeof row.votacao_id !== "number" ||
      typeof row.codigo_acesso !== "string" ||
      typeof row.ativa !== "number" ||
      typeof row.criada_em !== "string"
    ) {
      throw new Error("Registro de sessão presencial corrompido no banco");
    }
    return new SessaoPresencial({
      votacaoId: row.votacao_id,
      filme: this.lerFilmeTicket(row),
      codigoAcesso: row.codigo_acesso,
      ativa: row.ativa === 1,
      criadaEm: new Date(row.criada_em),
    });
  }

  private rowParaParticipante(
    row: Record<string, unknown>,
  ): ParticipanteTicket {
    if (
      typeof row.ticket_id !== "number" ||
      typeof row.user_id !== "number" ||
      typeof row.nome !== "string" ||
      typeof row.codigo_ticket !== "string" ||
      typeof row.obtido_em !== "string"
    ) {
      throw new Error("Registro de participante corrompido no banco");
    }
    return {
      ticketId: row.ticket_id,
      userId: row.user_id,
      nome: row.nome,
      codigoTicket: row.codigo_ticket,
      obtidoEm: new Date(row.obtido_em),
    };
  }

  async emitirTicket(dados: NovoTicketInput): Promise<Ticket> {
    const inserido = this.stmtInserirTicket.get(
      dados.userId,
      dados.votacaoId,
      dados.tmdbId,
      dados.codigoTicket,
      dados.selo,
      dados.obtidoEm.toISOString(),
    );
    if (!inserido || typeof inserido.id !== "number") {
      throw new Error("Falha ao emitir ticket no banco");
    }
    const row = this.stmtBuscarTicketPorId.get(inserido.id);
    if (!row) {
      throw new Error("Falha ao recuperar ticket emitido");
    }
    return this.rowParaTicket(row);
  }

  async buscarTicketDoUsuarioNaVotacao(
    userId: number,
    votacaoId: number,
  ): Promise<Ticket | null> {
    const row = this.stmtBuscarTicketUsuarioVotacao.get(userId, votacaoId);
    return row ? this.rowParaTicket(row) : null;
  }

  async listarTicketsPorUsuario(userId: number): Promise<Ticket[]> {
    return this.stmtListarPorUsuario
      .all(userId)
      .map((row) => this.rowParaTicket(row));
  }

  async listarParticipantesDaVotacao(
    votacaoId: number,
  ): Promise<ParticipanteTicket[]> {
    return this.stmtListarParticipantes
      .all(votacaoId)
      .map((row) => this.rowParaParticipante(row));
  }

  async salvarSessaoPresencial(
    dados: NovaSessaoPresencialInput,
  ): Promise<SessaoPresencial> {
    this.stmtSalvarSessao.run(
      dados.votacaoId,
      dados.tmdbId,
      dados.codigoAcesso,
      dados.ativa ? 1 : 0,
      dados.criadaEm.toISOString(),
    );
    const row = this.stmtBuscarSessaoPorVotacao.get(dados.votacaoId);
    if (!row) {
      throw new Error("Falha ao salvar sessão presencial");
    }
    return this.rowParaSessao(row);
  }

  async buscarSessaoPorVotacao(
    votacaoId: number,
  ): Promise<SessaoPresencial | null> {
    const row = this.stmtBuscarSessaoPorVotacao.get(votacaoId);
    return row ? this.rowParaSessao(row) : null;
  }

  async buscarSessaoPorCodigo(
    codigoAcesso: string,
  ): Promise<SessaoPresencial | null> {
    const row = this.stmtBuscarSessaoPorCodigo.get(codigoAcesso);
    return row ? this.rowParaSessao(row) : null;
  }

  async atualizarStatusSessao(
    votacaoId: number,
    ativa: boolean,
  ): Promise<SessaoPresencial> {
    this.stmtAtualizarStatusSessao.run(ativa ? 1 : 0, votacaoId);
    const row = this.stmtBuscarSessaoPorVotacao.get(votacaoId);
    if (!row) {
      throw new Error("Sessão presencial não encontrada");
    }
    return this.rowParaSessao(row);
  }
}
