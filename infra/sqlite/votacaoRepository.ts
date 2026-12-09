import type { DatabaseSync, StatementSync } from "node:sqlite";
import type { TmdbMovie } from "../../domain/filme.ts";
import type { VotacaoRepository } from "../../domain/repositorios.ts";
import {
  IndicacaoFilme,
  type StatusVotacao,
  VotacaoSemanal,
  Voto,
} from "../../domain/votacaoSemanal.ts";

/** Repositório SQLite de votações semanais. */
export class SqliteVotacaoRepository implements VotacaoRepository {
  private readonly db: DatabaseSync;
  private readonly stmtCriarVotacao: StatementSync;
  private readonly stmtBuscarAtual: StatementSync;
  private readonly stmtBuscarPorId: StatementSync;
  private readonly stmtListarTodas: StatementSync;
  private readonly stmtBuscarIndicacoes: StatementSync;
  private readonly stmtBuscarVotos: StatementSync;
  private readonly stmtInserirIndicacao: StatementSync;
  private readonly stmtMarcarSelecionado: StatementSync;
  private readonly stmtAtualizarStatus: StatementSync;
  private readonly stmtInserirVoto: StatementSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    this.stmtCriarVotacao = db.prepare(`
      INSERT INTO votacoes (status, n_selecionados, criada_em)
      VALUES ('INDICACAO', ?, ?)
      RETURNING id, status, n_selecionados, criada_em
    `);
    this.stmtBuscarAtual = db.prepare(`
      SELECT id, status, n_selecionados, criada_em
      FROM votacoes
      ORDER BY id DESC
      LIMIT 1
    `);
    this.stmtBuscarPorId = db.prepare(`
      SELECT id, status, n_selecionados, criada_em
      FROM votacoes
      WHERE id = ?
    `);
    this.stmtListarTodas = db.prepare(`
      SELECT id, status, n_selecionados, criada_em
      FROM votacoes
      ORDER BY id DESC
    `);
    this.stmtBuscarIndicacoes = db.prepare(`
      SELECT i.user_id, i.tmdb_id, i.selecionado, p.titulo, p.poster
      FROM votacao_indicacoes i
      JOIN portfolio_filmes p ON p.tmdb_id = i.tmdb_id
      WHERE i.votacao_id = ?
      ORDER BY i.rowid ASC
    `);
    this.stmtBuscarVotos = db.prepare(`
      SELECT v.user_id, v.tmdb_id, v.justificativa, p.titulo, p.poster
      FROM votacao_votos v
      JOIN portfolio_filmes p ON p.tmdb_id = v.tmdb_id
      WHERE v.votacao_id = ?
      ORDER BY v.rowid ASC
    `);
    this.stmtInserirIndicacao = db.prepare(`
      INSERT INTO votacao_indicacoes (votacao_id, user_id, tmdb_id, selecionado)
      VALUES (?, ?, ?, 0)
    `);
    this.stmtMarcarSelecionado = db.prepare(`
      UPDATE votacao_indicacoes
      SET selecionado = 1
      WHERE votacao_id = ? AND tmdb_id = ?
    `);
    this.stmtAtualizarStatus = db.prepare(`
      UPDATE votacoes
      SET status = ?
      WHERE id = ?
    `);
    this.stmtInserirVoto = db.prepare(`
      INSERT INTO votacao_votos (votacao_id, user_id, tmdb_id, justificativa)
      VALUES (?, ?, ?, ?)
    `);
  }

  private lerStatusVotacao(valor: unknown): StatusVotacao {
    if (valor === "INDICACAO" || valor === "VOTACAO" || valor === "ENCERRADA") {
      return valor;
    }
    throw new Error(`Status de votação inválido no banco: ${String(valor)}`);
  }

  private lerFilmeDaLinha(row: Record<string, unknown>): TmdbMovie {
    if (
      typeof row.tmdb_id !== "number" ||
      typeof row.titulo !== "string" ||
      (row.poster !== null && typeof row.poster !== "string")
    ) {
      throw new Error("Dados do filme corrompidos na votação");
    }
    return {
      id: row.tmdb_id,
      title: row.titulo,
      poster_path: row.poster,
    };
  }

  private montarVotacao(row: Record<string, unknown>): VotacaoSemanal {
    if (typeof row.id !== "number" || typeof row.n_selecionados !== "number") {
      throw new Error("Registro de votação corrompido no banco");
    }

    const votacaoId = row.id;
    const status = this.lerStatusVotacao(row.status);
    const votacao = new VotacaoSemanal(votacaoId, row.n_selecionados);

    const indicados: IndicacaoFilme[] = [];
    const selecionados: TmdbMovie[] = [];

    for (const linha of this.stmtBuscarIndicacoes.all(votacaoId)) {
      if (typeof linha.user_id !== "number") {
        throw new Error("Registro de indicação corrompido no banco");
      }
      const filme = this.lerFilmeDaLinha(linha);
      indicados.push(new IndicacaoFilme(linha.user_id, filme));
      if (linha.selecionado === 1) {
        selecionados.push(filme);
      }
    }

    const votos: Voto[] = [];
    for (const linha of this.stmtBuscarVotos.all(votacaoId)) {
      if (
        typeof linha.user_id !== "number" ||
        typeof linha.justificativa !== "string"
      ) {
        throw new Error("Registro de voto corrompido no banco");
      }
      const filme = this.lerFilmeDaLinha(linha);
      votos.push(new Voto(linha.user_id, filme, linha.justificativa));
    }

    votacao.restaurarEstado(status, indicados, selecionados, votos);
    return votacao;
  }

  async criar(nSelecionados: number, criadaEm: Date): Promise<VotacaoSemanal> {
    const row = this.stmtCriarVotacao.get(
      nSelecionados,
      criadaEm.toISOString(),
    );
    if (!row || typeof row.id !== "number") {
      throw new Error("Falha ao criar votação no banco");
    }
    return new VotacaoSemanal(row.id, nSelecionados);
  }

  async buscarAtual(): Promise<VotacaoSemanal | null> {
    const row = this.stmtBuscarAtual.get();
    if (!row) {
      return null;
    }
    return this.montarVotacao(row);
  }

  async buscarPorId(votacaoId: number): Promise<VotacaoSemanal | null> {
    const row = this.stmtBuscarPorId.get(votacaoId);
    if (!row) {
      return null;
    }
    return this.montarVotacao(row);
  }

  async listarHistorico(): Promise<VotacaoSemanal[]> {
    return this.stmtListarTodas.all().map((row) => this.montarVotacao(row));
  }

  async registrarIndicacao(
    votacaoId: number,
    indicacao: IndicacaoFilme,
  ): Promise<void> {
    this.stmtInserirIndicacao.run(
      votacaoId,
      indicacao.userId,
      indicacao.filme.id,
    );
  }

  async salvarSorteio(
    votacaoId: number,
    idsSelecionados: readonly number[],
  ): Promise<void> {
    this.db.exec("BEGIN");
    try {
      for (const tmdbId of idsSelecionados) {
        this.stmtMarcarSelecionado.run(votacaoId, tmdbId);
      }
      this.stmtAtualizarStatus.run("VOTACAO", votacaoId);
      this.db.exec("COMMIT");
    } catch (erro) {
      this.db.exec("ROLLBACK");
      throw erro;
    }
  }

  async registrarVoto(votacaoId: number, voto: Voto): Promise<void> {
    this.stmtInserirVoto.run(
      votacaoId,
      voto.userId,
      voto.filme.id,
      voto.justificativa,
    );
  }

  async encerrar(votacaoId: number): Promise<void> {
    this.stmtAtualizarStatus.run("ENCERRADA", votacaoId);
  }
}
