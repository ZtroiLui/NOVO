import type { DatabaseSync, StatementSync } from "node:sqlite";
import type { SessaoRepository } from "../../domain/repositorios.ts";
import { Sessao } from "../../domain/sessao.ts";

/** Repositório SQLite de sessões. */
export class SqliteSessaoRepository implements SessaoRepository {
  private readonly stmtInserir: StatementSync;
  private readonly stmtBuscarPorToken: StatementSync;
  private readonly stmtRevogarPorToken: StatementSync;

  constructor(db: DatabaseSync) {
    this.stmtInserir = db.prepare(`
      INSERT INTO sessoes (token, user_id, criada_em, expira_em, revogada_em)
      VALUES (?, ?, ?, ?, ?)
    `);
    this.stmtBuscarPorToken = db.prepare(`
      SELECT token, user_id, criada_em, expira_em, revogada_em
      FROM sessoes
      WHERE token = ?
    `);
    this.stmtRevogarPorToken = db.prepare(`
      UPDATE sessoes
      SET revogada_em = ?
      WHERE token = ? AND revogada_em IS NULL
    `);
  }

  private parseSessaoRow(row: Record<string, unknown>): Sessao {
    if (
      typeof row.token !== "string" ||
      typeof row.user_id !== "number" ||
      typeof row.criada_em !== "string" ||
      typeof row.expira_em !== "string" ||
      (row.revogada_em !== null && typeof row.revogada_em !== "string")
    ) {
      throw new Error("Registro de sessão corrompido no banco");
    }

    return new Sessao({
      token: row.token,
      userId: row.user_id,
      criadaEm: new Date(row.criada_em),
      expiraEm: new Date(row.expira_em),
      revogadaEm: row.revogada_em !== null ? new Date(row.revogada_em) : null,
    });
  }

  async criar(sessao: Sessao): Promise<void> {
    this.stmtInserir.run(
      sessao.token,
      sessao.userId,
      sessao.criadaEm.toISOString(),
      sessao.expiraEm.toISOString(),
      sessao.revogadaEm ? sessao.revogadaEm.toISOString() : null,
    );
  }

  async buscarPorToken(token: string): Promise<Sessao | null> {
    const row = this.stmtBuscarPorToken.get(token);
    if (!row) {
      return null;
    }
    return this.parseSessaoRow(row);
  }

  async revogarPorToken(token: string, revogadaEm: Date): Promise<void> {
    this.stmtRevogarPorToken.run(revogadaEm.toISOString(), token);
  }
}
