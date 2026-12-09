import type { DatabaseSync } from "node:sqlite";
import type {
  AtualizarPerfilInput,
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
  foto_perfil_atualizada_em: string | null;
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
    foto_perfil_atualizada_em: typeof row.foto_perfil_atualizada_em === "string"
      ? row.foto_perfil_atualizada_em
      : null,
  };
}

function rowParaUsuario(row: UsuarioRow): Usuario {
  return criarUsuarioPorPapel(
    {
      id: row.id,
      nome: row.nome,
      email: row.email,
      criadoEm: new Date(row.criado_em),
      fotoPerfilAtualizadaEm: row.foto_perfil_atualizada_em
        ? new Date(row.foto_perfil_atualizada_em)
        : null,
    },
    row.papel,
  );
}

const COLUNAS_USUARIO =
  "id, nome, email, senha_hash, papel, criado_em, foto_perfil_atualizada_em";

/** Cria o repositório SQLite de usuários usando composição. */
export function criarUsuarioRepository(db: DatabaseSync): UsuarioRepository {
  const stmtInserir = db.prepare(`
    INSERT INTO usuarios (nome, email, senha_hash, papel, criado_em)
    VALUES (?, ?, ?, ?, ?)
    RETURNING ${COLUNAS_USUARIO}
  `);

  const stmtBuscarPorEmail = db.prepare(`
    SELECT ${COLUNAS_USUARIO}
    FROM usuarios
    WHERE email = ?
  `);

  const stmtBuscarPorId = db.prepare(`
    SELECT ${COLUNAS_USUARIO}
    FROM usuarios
    WHERE id = ?
  `);

  const stmtAtualizarPapel = db.prepare(`
    UPDATE usuarios
    SET papel = ?
    WHERE id = ?
    RETURNING ${COLUNAS_USUARIO}
  `);

  const stmtBuscarFoto = db.prepare(`
    SELECT foto_perfil
    FROM usuarios
    WHERE id = ?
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
        const atual = stmtBuscarPorId.get(id);
        if (!atual) {
          throw new Error("Usuário não encontrado");
        }
        return rowParaUsuario(parseUsuarioRow(atual));
      }

      valores.push(id);
      const row = db.prepare(`
        UPDATE usuarios
        SET ${campos.join(", ")}
        WHERE id = ?
        RETURNING ${COLUNAS_USUARIO}
      `).get(...valores);

      if (!row) {
        throw new Error("Usuário não encontrado");
      }
      return rowParaUsuario(parseUsuarioRow(row));
    },

    async buscarFotoPerfil(id: number): Promise<Uint8Array | null> {
      const row = stmtBuscarFoto.get(id);
      return row?.foto_perfil instanceof Uint8Array ? row.foto_perfil : null;
    },
  };
}
