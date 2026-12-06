import type { DatabaseSync } from "node:sqlite";
import type { SessaoRepository } from "../../domain/repositorios.ts";
import type { Sessao } from "../../domain/sessao.ts";

function parseSessaoRow(row: Record<string, unknown>): Sessao {
  if (
    typeof row.token !== "string" ||
    typeof row.user_id !== "number" ||
    typeof row.criada_em !== "string" ||
    typeof row.expira_em !== "string" ||
    (row.revogada_em !== null && typeof row.revogada_em !== "string")
  ) {
    throw new Error("Registro de sessão corrompido no banco");
  }

  return {
    token: row.token,
    userId: row.user_id,
    criadaEm: new Date(row.criada_em),
    expiraEm: new Date(row.expira_em),
    revogadaEm: row.revogada_em !== null ? new Date(row.revogada_em) : null,
  };
}

/** Cria o repositório SQLite de sessões usando composição. */
export function criarSessaoRepository(db: DatabaseSync): SessaoRepository {
  const stmtInserir = db.prepare(`
    INSERT INTO sessoes (token, user_id, criada_em, expira_em, revogada_em)
    VALUES (?, ?, ?, ?, ?)
  `);

  const stmtBuscarPorToken = db.prepare(`
    SELECT token, user_id, criada_em, expira_em, revogada_em
    FROM sessoes
    WHERE token = ?
  `);

  const stmtRevogarPorToken = db.prepare(`
    UPDATE sessoes
    SET revogada_em = ?
    WHERE token = ? AND revogada_em IS NULL
  `);

  return {
    async criar(sessao: Sessao): Promise<void> {
      stmtInserir.run(
        sessao.token,
        sessao.userId,
        sessao.criadaEm.toISOString(),
        sessao.expiraEm.toISOString(),
        sessao.revogadaEm ? sessao.revogadaEm.toISOString() : null,
      );
    },

    async buscarPorToken(token: string): Promise<Sessao | null> {
      const row = stmtBuscarPorToken.get(token);
      if (!row) {
        return null;
      }
      return parseSessaoRow(row);
    },

    async revogarPorToken(token: string, revogadaEm: Date): Promise<void> {
      stmtRevogarPorToken.run(revogadaEm.toISOString(), token);
    },
  };
}
