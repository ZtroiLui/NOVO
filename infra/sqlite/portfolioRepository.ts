import type { DatabaseSync } from "node:sqlite";
import type {
  FilmePortfolio,
  StatusFilmePortfolio,
} from "../../domain/portfolio.ts";
import type {
  NovoFilmePortfolioInput,
  PortfolioRepository,
} from "../../domain/repositorios.ts";

function lerStatus(valor: unknown): StatusFilmePortfolio {
  if (valor === "DISPONIVEL" || valor === "EXIBIDO" || valor === "REMOVIDO") {
    return valor;
  }
  throw new Error(`Status de filme inválido no banco: ${String(valor)}`);
}

function rowParaFilmePortfolio(row: Record<string, unknown>): FilmePortfolio {
  if (
    typeof row.tmdb_id !== "number" ||
    typeof row.titulo !== "string" ||
    (row.poster !== null && typeof row.poster !== "string") ||
    typeof row.sinopse !== "string" ||
    (row.data_lancamento !== null && typeof row.data_lancamento !== "string") ||
    (row.diretor !== null && typeof row.diretor !== "string") ||
    typeof row.adicionado_por_id !== "number" ||
    typeof row.adicionado_em !== "string" ||
    typeof row.atualizado_em !== "string"
  ) {
    throw new Error("Registro de filme do portfólio corrompido no banco");
  }

  return {
    tmdbId: row.tmdb_id,
    titulo: row.titulo,
    poster: row.poster,
    sinopse: row.sinopse,
    dataLancamento: row.data_lancamento,
    diretor: row.diretor,
    status: lerStatus(row.status),
    adicionadoPorId: row.adicionado_por_id,
    adicionadoEm: new Date(row.adicionado_em),
    atualizadoEm: new Date(row.atualizado_em),
  };
}

export function criarPortfolioRepository(db: DatabaseSync): PortfolioRepository {
  const stmtInserir = db.prepare(`
    INSERT INTO portfolio_filmes (
      tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
      status, adicionado_por_id, adicionado_em, atualizado_em
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
              status, adicionado_por_id, adicionado_em, atualizado_em
  `);

  const stmtBuscarPorId = db.prepare(`
    SELECT tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
           status, adicionado_por_id, adicionado_em, atualizado_em
    FROM portfolio_filmes
    WHERE tmdb_id = ?
  `);

  const stmtListarTodos = db.prepare(`
    SELECT tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
           status, adicionado_por_id, adicionado_em, atualizado_em
    FROM portfolio_filmes
    ORDER BY adicionado_em DESC, tmdb_id ASC
  `);

  const stmtListarPorStatus = db.prepare(`
    SELECT tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
           status, adicionado_por_id, adicionado_em, atualizado_em
    FROM portfolio_filmes
    WHERE status = ?
    ORDER BY adicionado_em DESC, tmdb_id ASC
  `);

  const stmtAtualizarStatus = db.prepare(`
    UPDATE portfolio_filmes
    SET status = ?, atualizado_em = ?
    WHERE tmdb_id = ?
    RETURNING tmdb_id, titulo, poster, sinopse, data_lancamento, diretor,
              status, adicionado_por_id, adicionado_em, atualizado_em
  `);

  return {
    async criar(dados: NovoFilmePortfolioInput): Promise<FilmePortfolio> {
      const row = stmtInserir.get(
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
      return rowParaFilmePortfolio(row);
    },

    async buscarPorTmdbId(tmdbId: number): Promise<FilmePortfolio | null> {
      const row = stmtBuscarPorId.get(tmdbId);
      if (!row) {
        return null;
      }
      return rowParaFilmePortfolio(row);
    },

    async listar(filtroStatus?: StatusFilmePortfolio): Promise<FilmePortfolio[]> {
      const rows = filtroStatus
        ? stmtListarPorStatus.all(filtroStatus)
        : stmtListarTodos.all();
      return rows.map((row) => rowParaFilmePortfolio(row));
    },

    async atualizarStatus(
      tmdbId: number,
      status: StatusFilmePortfolio,
      atualizadoEm: Date,
    ): Promise<FilmePortfolio> {
      const row = stmtAtualizarStatus.get(
        status,
        atualizadoEm.toISOString(),
        tmdbId,
      );
      if (!row) {
        throw new Error("Filme não encontrado no portfólio");
      }
      return rowParaFilmePortfolio(row);
    },
  };
}
