import type { DatabaseSync } from "node:sqlite";
import type {
  NovoUsuarioInput,
  UsuarioComCredenciais,
  UsuarioRepository,
} from "../../domain/repositorios.ts";
import {
  criarUsuarioPorPapel,
  type PapelUsuario,
  type Usuario,
} from "../../domain/usuario.ts";

interface UsuarioRow {
  id: number;
  nome: string;
  email: string;
  senha_hash: string;
  papel: PapelUsuario;
  criado_em: string;
}

function lerPapel(valor: unknown): PapelUsuario {
  if (valor === "membro" || valor === "organizador") {
    return valor;
  }
  throw new Error(`Papel de usuário inválido no banco: ${String(valor)}`);
}

function parseUsuarioRow(row: Record<string, unknown>): UsuarioRow {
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
    papel: lerPapel(row.papel),
    criado_em: row.criado_em,
  };
}

function rowParaUsuario(row: UsuarioRow): Usuario {
  return criarUsuarioPorPapel(
    {
      id: row.id,
      nome: row.nome,
      email: row.email,
      criadoEm: new Date(row.criado_em),
    },
    row.papel,
  );
}

/** Cria o repositório SQLite de usuários usando composição. */
export function criarUsuarioRepository(db: DatabaseSync): UsuarioRepository {
  const stmtInserir = db.prepare(`
    INSERT INTO usuarios (nome, email, senha_hash, papel, criado_em)
    VALUES (?, ?, ?, ?, ?)
    RETURNING id, nome, email, senha_hash, papel, criado_em
  `);

  const stmtBuscarPorEmail = db.prepare(`
    SELECT id, nome, email, senha_hash, papel, criado_em
    FROM usuarios
    WHERE email = ?
  `);

  const stmtBuscarPorId = db.prepare(`
    SELECT id, nome, email, senha_hash, papel, criado_em
    FROM usuarios
    WHERE id = ?
  `);

  const stmtAtualizarPapel = db.prepare(`
    UPDATE usuarios
    SET papel = ?
    WHERE id = ?
    RETURNING id, nome, email, senha_hash, papel, criado_em
  `);

  return {
    async criar(dados: NovoUsuarioInput): Promise<Usuario> {
      const row = stmtInserir.get(
        dados.nome,
        dados.email,
        dados.senhaHash,
        dados.papel,
        dados.criadoEm.toISOString(),
      );
      if (!row) {
        throw new Error("Falha ao inserir usuário no banco");
      }
      return rowParaUsuario(parseUsuarioRow(row));
    },

    async buscarPorEmail(email: string): Promise<UsuarioComCredenciais | null> {
      const row = stmtBuscarPorEmail.get(email);
      if (!row) {
        return null;
      }
      const parsed = parseUsuarioRow(row);
      return {
        usuario: rowParaUsuario(parsed),
        senhaHash: parsed.senha_hash,
      };
    },

    async buscarPorId(id: number): Promise<Usuario | null> {
      const row = stmtBuscarPorId.get(id);
      if (!row) {
        return null;
      }
      return rowParaUsuario(parseUsuarioRow(row));
    },

    async atualizarPapel(id: number, papel: PapelUsuario): Promise<Usuario> {
      const row = stmtAtualizarPapel.get(papel, id);
      if (!row) {
        throw new Error("Usuário não encontrado para atualização de papel");
      }
      return rowParaUsuario(parseUsuarioRow(row));
    },
  };
}
