import type { DatabaseSync, StatementSync } from "node:sqlite";
import type {
  AtualizarPerfilInput,
  NovoUsuarioInput,
  UsuarioComCredenciais,
  UsuarioRepository,
} from "../../domain/repositorios.ts";
import { type PapelUsuario, Usuario } from "../../domain/usuario.ts";

interface UsuarioRow {
  id: number;
  nome: string;
  email: string;
  senha_hash: string;
  papel: PapelUsuario;
  criado_em: string;
  foto_perfil_atualizada_em: string | null;
}

const COLUNAS_USUARIO =
  "id, nome, email, senha_hash, papel, criado_em, foto_perfil_atualizada_em";

/** Repositório SQLite de usuários. */
export class SqliteUsuarioRepository implements UsuarioRepository {
  private readonly db: DatabaseSync;
  private readonly stmtInserir: StatementSync;
  private readonly stmtBuscarPorEmail: StatementSync;
  private readonly stmtBuscarPorId: StatementSync;
  private readonly stmtAtualizarPapel: StatementSync;
  private readonly stmtBuscarFoto: StatementSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    this.stmtInserir = db.prepare(`
      INSERT INTO usuarios (nome, email, senha_hash, papel, criado_em)
      VALUES (?, ?, ?, ?, ?)
      RETURNING ${COLUNAS_USUARIO}
    `);
    this.stmtBuscarPorEmail = db.prepare(`
      SELECT ${COLUNAS_USUARIO}
      FROM usuarios
      WHERE email = ?
    `);
    this.stmtBuscarPorId = db.prepare(`
      SELECT ${COLUNAS_USUARIO}
      FROM usuarios
      WHERE id = ?
    `);
    this.stmtAtualizarPapel = db.prepare(`
      UPDATE usuarios
      SET papel = ?
      WHERE id = ?
      RETURNING ${COLUNAS_USUARIO}
    `);
    this.stmtBuscarFoto = db.prepare(`
      SELECT foto_perfil
      FROM usuarios
      WHERE id = ?
    `);
  }

  private parseUsuarioRow(row: Record<string, unknown>): UsuarioRow {
    if (
      typeof row.id !== "number" ||
      typeof row.nome !== "string" ||
      typeof row.email !== "string" ||
      typeof row.senha_hash !== "string" ||
      typeof row.criado_em !== "string"
    ) {
      throw new Error("Registro de usuário corrompido no banco");
    }
    return {
      id: row.id,
      nome: row.nome,
      email: row.email,
      senha_hash: row.senha_hash,
      papel: Usuario.lerPapel(row.papel),
      criado_em: row.criado_em,
      foto_perfil_atualizada_em:
        typeof row.foto_perfil_atualizada_em === "string"
          ? row.foto_perfil_atualizada_em
          : null,
    };
  }

  private rowParaUsuario(row: UsuarioRow): Usuario {
    return new Usuario({
      id: row.id,
      nome: row.nome,
      email: row.email,
      papel: row.papel,
      criadoEm: new Date(row.criado_em),
      fotoPerfilAtualizadaEm: row.foto_perfil_atualizada_em
        ? new Date(row.foto_perfil_atualizada_em)
        : null,
    });
  }

  async criar(dados: NovoUsuarioInput): Promise<Usuario> {
    const row = this.stmtInserir.get(
      dados.nome,
      dados.email,
      dados.senhaHash,
      dados.papel,
      dados.criadoEm.toISOString(),
    );
    if (!row) {
      throw new Error("Falha ao inserir usuário no banco");
    }
    return this.rowParaUsuario(this.parseUsuarioRow(row));
  }

  async buscarPorEmail(email: string): Promise<UsuarioComCredenciais | null> {
    const row = this.stmtBuscarPorEmail.get(email);
    if (!row) {
      return null;
    }
    const parsed = this.parseUsuarioRow(row);
    return {
      usuario: this.rowParaUsuario(parsed),
      senhaHash: parsed.senha_hash,
    };
  }

  async buscarPorId(id: number): Promise<Usuario | null> {
    const row = this.stmtBuscarPorId.get(id);
    if (!row) {
      return null;
    }
    return this.rowParaUsuario(this.parseUsuarioRow(row));
  }

  async atualizarPapel(id: number, papel: PapelUsuario): Promise<Usuario> {
    const row = this.stmtAtualizarPapel.get(papel, id);
    if (!row) {
      throw new Error("Usuário não encontrado para atualização de papel");
    }
    return this.rowParaUsuario(this.parseUsuarioRow(row));
  }

  async atualizarPerfil(
    id: number,
    dados: AtualizarPerfilInput,
  ): Promise<Usuario> {
    const campos: string[] = [];
    const valores: (string | Uint8Array | null | number)[] = [];

    if (dados.nome !== undefined) {
      campos.push("nome = ?");
      valores.push(dados.nome);
    }
    if (dados.fotoPerfil !== undefined) {
      campos.push("foto_perfil = ?");
      valores.push(dados.fotoPerfil);
      campos.push("foto_perfil_atualizada_em = ?");
      valores.push(
        dados.fotoPerfilAtualizadaEm
          ? dados.fotoPerfilAtualizadaEm.toISOString()
          : null,
      );
    }

    if (campos.length === 0) {
      const atual = this.stmtBuscarPorId.get(id);
      if (!atual) {
        throw new Error("Usuário não encontrado");
      }
      return this.rowParaUsuario(this.parseUsuarioRow(atual));
    }

    valores.push(id);
    const row = this.db.prepare(`
      UPDATE usuarios
      SET ${campos.join(", ")}
      WHERE id = ?
      RETURNING ${COLUNAS_USUARIO}
    `).get(...valores);

    if (!row) {
      throw new Error("Usuário não encontrado");
    }
    return this.rowParaUsuario(this.parseUsuarioRow(row));
  }

  async buscarFotoPerfil(id: number): Promise<Uint8Array | null> {
    const row = this.stmtBuscarFoto.get(id);
    return row?.foto_perfil instanceof Uint8Array ? row.foto_perfil : null;
  }
}
