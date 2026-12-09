import type { DatabaseSync, StatementSync } from "node:sqlite";
import {
  FilmePortfolio,
  type StatusFilmePortfolio,
} from "../../domain/portfolio.ts";
import type {
  NovoFilmePortfolioInput,
  PortfolioRepository,
} from "../../domain/repositorios.ts";

/** Repositório SQLite do portfólio de filmes. */
export class SqlitePortfolioRepository implements PortfolioRepository {
  private readonly stmtInserir: StatementSync;
  private readonly stmtBuscarPorId: StatementSync;
  private readonly stmtListarTodos: StatementSync;
  private readonly stmtListarPorStatus: StatementSync;
  private readonly stmtAtualizarStatus: StatementSync;

  constructor(db: DatabaseSync) {
    this.stmtInserir = db.prepare(`
      INSERT INTO portfolio_filmes (
        tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
        status, adicionado_por_id, adicionado_em, atualizado_em
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
                status, adicionado_por_id, adicionado_em, atualizado_em
    `);
    this.stmtBuscarPorId = db.prepare(`
      SELECT tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
             status, adicionado_por_id, adicionado_em, atualizado_em
      FROM portfolio_filmes
      WHERE tmdb_id = ?
    `);
    this.stmtListarTodos = db.prepare(`
      SELECT tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
             status, adicionado_por_id, adicionado_em, atualizado_em
      FROM portfolio_filmes
      ORDER BY adicionado_em DESC, tmdb_id ASC
    `);
    this.stmtListarPorStatus = db.prepare(`
      SELECT tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
             status, adicionado_por_id, adicionado_em, atualizado_em
      FROM portfolio_filmes
      WHERE status = ?
      ORDER BY adicionado_em DESC, tmdb_id ASC
    `);
    this.stmtAtualizarStatus = db.prepare(`
      UPDATE portfolio_filmes
      SET status = ?, atualizado_em = ?
      WHERE tmdb_id = ?
      RETURNING tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
                status, adicionado_por_id, adicionado_em, atualizado_em
    `);
  }

  private rowParaFilmePortfolio(
    row: Record<string, unknown>,
  ): FilmePortfolio {
    if (
      typeof row.tmdb_id !== "number" ||
      typeof row.titulo !== "string" ||
      (row.poster !== null && typeof row.poster !== "string") ||
      typeof row.sinopse !== "string" ||
      (row.data_lancamento !== null &&
        typeof row.data_lancamento !== "string") ||
      (row.diretor !== null && typeof row.diretor !== "string") ||
      typeof row.adicionado_por_id !== "number" ||
      typeof row.adicionado_em !== "string" ||
      typeof row.atualizado_em !== "string"
    ) {
      throw new Error("Registro de filme do portfólio corrompido no banco");
    }

    return new FilmePortfolio({
      tmdbId: row.tmdb_id,
      titulo: row.titulo,
      poster: row.poster,
      sinopse: row.sinopse,
      dataLancamento: row.data_lancamento,
      diretor: row.diretor,
      status: FilmePortfolio.lerStatus(row.status),
      adicionadoPorId: row.adicionado_por_id,
      adicionadoEm: new Date(row.adicionado_em),
      atualizadoEm: new Date(row.atualizado_em),
    });
  }

  async criar(dados: NovoFilmePortfolioInput): Promise<FilmePortfolio> {
    const row = this.stmtInserir.get(
      dados.tmdbId,
      dados.titulo,
      dados.poster,
      dados.sinopse,
      dados.dataLancamento,
      dados.diretor,
      dados.status,
      dados.adicionadoPorId,
      dados.adicionadoEm.toISOString(),
      dados.atualizadoEm.toISOString(),
    );
    if (!row) {
      throw new Error("Falha ao inserir filme no portfólio");
    }
    return this.rowParaFilmePortfolio(row);
  }

  async buscarPorTmdbId(tmdbId: number): Promise<FilmePortfolio | null> {
    const row = this.stmtBuscarPorId.get(tmdbId);
    if (!row) {
      return null;
    }
    return this.rowParaFilmePortfolio(row);
  }

  async listar(filtroStatus?: StatusFilmePortfolio): Promise<FilmePortfolio[]> {
    const rows = filtroStatus
      ? this.stmtListarPorStatus.all(filtroStatus)
      : this.stmtListarTodos.all();
    return rows.map((row) => this.rowParaFilmePortfolio(row));
  }

  async atualizarStatus(
    tmdbId: number,
    status: StatusFilmePortfolio,
    atualizadoEm: Date,
  ): Promise<FilmePortfolio> {
    const row = this.stmtAtualizarStatus.get(
      status,
      atualizadoEm.toISOString(),
      tmdbId,
    );
    if (!row) {
      throw new Error("Filme não encontrado no portfólio");
    }
    return this.rowParaFilmePortfolio(row);
  }
}
