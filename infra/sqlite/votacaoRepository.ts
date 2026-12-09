import type { DatabaseSync } from "node:sqlite";
import type { TmdbMovie } from "../../domain/filme.ts";
import type { VotacaoRepository } from "../../domain/repositorios.ts";
import {
  IndicacaoFilme,
  type StatusVotacao,
  VotacaoSemanal,
  Voto,
} from "../../domain/votacaoSemanal.ts";

function lerStatusVotacao(valor: unknown): StatusVotacao {
  if (valor === "INDICACAO" || valor === "VOTACAO" || valor === "ENCERRADA") {
    return valor;
  }
  throw new Error(`Status de votação inválido no banco: ${String(valor)}`);
}

function lerFilmeDaLinha(row: Record<string, unknown>): TmdbMovie {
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

export function criarVotacaoRepository(db: DatabaseSync): VotacaoRepository {
  const stmtCriarVotacao = db.prepare(`
    INSERT INTO votacoes (status, n_selecionados, criada_em)
    VALUES ('INDICACAO', ?, ?)
    RETURNING id, status, n_selecionados, criada_em
  `);

  const stmtBuscarAtual = db.prepare(`
    SELECT id, status, n_selecionados, criada_em
    FROM votacoes
    ORDER BY id DESC
    LIMIT 1
  `);

  const stmtBuscarPorId = db.prepare(`
    SELECT id, status, n_selecionados, criada_em
    FROM votacoes
    WHERE id = ?
  `);

  const stmtListarTodas = db.prepare(`
    SELECT id, status, n_selecionados, criada_em
    FROM votacoes
    ORDER BY id DESC
  `);

  const stmtBuscarIndicacoes = db.prepare(`
    SELECT i.user_id, i.tmdb_id, i.selecionado, p.titulo, p.poster
    FROM votacao_indicacoes i
    JOIN portfolio_filmes p ON p.tmdb_id = i.tmdb_id
    WHERE i.votacao_id = ?
    ORDER BY i.rowid ASC
  `);

  const stmtBuscarVotos = db.prepare(`
    SELECT v.user_id, v.tmdb_id, v.justificativa, p.titulo, p.poster
    FROM votacao_votos v
    JOIN portfolio_filmes p ON p.tmdb_id = v.tmdb_id
    WHERE v.votacao_id = ?
    ORDER BY v.rowid ASC
  `);

  const stmtInserirIndicacao = db.prepare(`
    INSERT INTO votacao_indicacoes (votacao_id, user_id, tmdb_id, selecionado)
    VALUES (?, ?, ?, 0)
  `);

  const stmtMarcarSelecionado = db.prepare(`
    UPDATE votacao_indicacoes
    SET selecionado = 1
    WHERE votacao_id = ? AND tmdb_id = ?
  `);

  const stmtAtualizarStatus = db.prepare(`
    UPDATE votacoes
    SET status = ?
    WHERE id = ?
  `);

  const stmtInserirVoto = db.prepare(`
    INSERT INTO votacao_votos (votacao_id, user_id, tmdb_id, justificativa)
    VALUES (?, ?, ?, ?)
  `);

  function montarVotacao(row: Record<string, unknown>): VotacaoSemanal {
    if (typeof row.id !== "number" || typeof row.n_selecionados !== "number") {
      throw new Error("Registro de votação corrompido no banco");
    }

    const votacaoId = row.id;
    const status = lerStatusVotacao(row.status);
    const votacao = new VotacaoSemanal(votacaoId, row.n_selecionados);

    const indicados: IndicacaoFilme[] = [];
    const selecionados: TmdbMovie[] = [];

    for (const linha of stmtBuscarIndicacoes.all(votacaoId)) {
      if (typeof linha.user_id !== "number") {
        throw new Error("Registro de indicação corrompido no banco");
      }
      const filme = lerFilmeDaLinha(linha);
      indicados.push(new IndicacaoFilme(linha.user_id, filme));
      if (linha.selecionado === 1) {
        selecionados.push(filme);
      }
    }

    const votos: Voto[] = [];
    for (const linha of stmtBuscarVotos.all(votacaoId)) {
      if (
        typeof linha.user_id !== "number" ||
        typeof linha.justificativa !== "string"
      ) {
        throw new Error("Registro de voto corrompido no banco");
      }
      const filme = lerFilmeDaLinha(linha);
      votos.push(new Voto(linha.user_id, filme, linha.justificativa));
    }

    votacao.restaurarEstado(status, indicados, selecionados, votos);
    return votacao;
  }

  return {
    async criar(nSelecionados: number, criadaEm: Date): Promise<VotacaoSemanal> {
      const row = stmtCriarVotacao.get(nSelecionados, criadaEm.toISOString());
      if (!row || typeof row.id !== "number") {
        throw new Error("Falha ao criar votação no banco");
      }
      return new VotacaoSemanal(row.id, nSelecionados);
    },

    async buscarAtual(): Promise<VotacaoSemanal | null> {
      const row = stmtBuscarAtual.get();
      if (!row) {
        return null;
      }
      return montarVotacao(row);
    },

    async buscarPorId(votacaoId: number): Promise<VotacaoSemanal | null> {
      const row = stmtBuscarPorId.get(votacaoId);
      if (!row) {
        return null;
      }
      return montarVotacao(row);
    },

    async listarHistorico(): Promise<VotacaoSemanal[]> {
      return stmtListarTodas.all().map((row) => montarVotacao(row));
    },

    async registrarIndicacao(
      votacaoId: number,
      indicacao: IndicacaoFilme,
    ): Promise<void> {
      stmtInserirIndicacao.run(
        votacaoId,
        indicacao.userId,
        indicacao.filme.id,
      );
    },

    async salvarSorteio(
      votacaoId: number,
      idsSelecionados: readonly number[],
    ): Promise<void> {
      db.exec("BEGIN");
      try {
        for (const tmdbId of idsSelecionados) {
          stmtMarcarSelecionado.run(votacaoId, tmdbId);
        }
        stmtAtualizarStatus.run("VOTACAO", votacaoId);
        db.exec("COMMIT");
      } catch (erro) {
        db.exec("ROLLBACK");
        throw erro;
      }
    },

    async registrarVoto(votacaoId: number, voto: Voto): Promise<void> {
      stmtInserirVoto.run(
        votacaoId,
        voto.userId,
        voto.filme.id,
        voto.justificativa,
      );
    },

    async encerrar(votacaoId: number): Promise<void> {
      stmtAtualizarStatus.run("ENCERRADA", votacaoId);
    },
  };
}
