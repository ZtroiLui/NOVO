import type { PrismaClient } from "@prisma/client";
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

function lerPapel(valor: string): PapelUsuario {
  if (valor === "membro" || valor === "organizador") {
    return valor;
  }
  throw new Error(`Papel de usuário inválido no banco: ${valor}`);
}

const SELECT_USUARIO = {
  id: true,
  nome: true,
  email: true,
  papel: true,
  criadoEm: true,
  fotoPerfilAtualizadaEm: true,
} as const;

export function criarPrismaUsuarioRepository(
  prisma: PrismaClient,
): UsuarioRepository {
  return {
    async criar(dados: NovoUsuarioInput): Promise<Usuario> {
      const row = await prisma.usuario.create({
        data: {
          nome: dados.nome,
          email: dados.email,
          senhaHash: dados.senhaHash,
          papel: dados.papel,
          criadoEm: dados.criadoEm,
        },
        select: SELECT_USUARIO,
      });
      return criarUsuarioPorPapel(
        {
          id: row.id,
          nome: row.nome,
          email: row.email,
          criadoEm: row.criadoEm,
          fotoPerfilAtualizadaEm: row.fotoPerfilAtualizadaEm,
        },
        lerPapel(row.papel),
      );
    },

    async buscarPorEmail(email: string): Promise<UsuarioComCredenciais | null> {
      const row = await prisma.usuario.findUnique({
        where: { email },
        select: { ...SELECT_USUARIO, senhaHash: true },
      });
      if (!row) return null;
      return {
        usuario: criarUsuarioPorPapel(
          {
            id: row.id,
            nome: row.nome,
            email: row.email,
            criadoEm: row.criadoEm,
            fotoPerfilAtualizadaEm: row.fotoPerfilAtualizadaEm,
          },
          lerPapel(row.papel),
        ),
        senhaHash: row.senhaHash,
      };
    },

    async buscarPorId(id: number): Promise<Usuario | null> {
      const row = await prisma.usuario.findUnique({
        where: { id },
        select: SELECT_USUARIO,
      });
      if (!row) return null;
      return criarUsuarioPorPapel(
        {
          id: row.id,
          nome: row.nome,
          email: row.email,
          criadoEm: row.criadoEm,
          fotoPerfilAtualizadaEm: row.fotoPerfilAtualizadaEm,
        },
        lerPapel(row.papel),
      );
    },

    async atualizarPapel(id: number, papel: PapelUsuario): Promise<Usuario> {
      const row = await prisma.usuario.update({
        where: { id },
        data: { papel },
        select: SELECT_USUARIO,
      });
      return criarUsuarioPorPapel(
        {
          id: row.id,
          nome: row.nome,
          email: row.email,
          criadoEm: row.criadoEm,
          fotoPerfilAtualizadaEm: row.fotoPerfilAtualizadaEm,
        },
        lerPapel(row.papel),
      );
    },

    async atualizarPerfil(
      id: number,
      dados: AtualizarPerfilInput,
    ): Promise<Usuario> {
      const data: {
        nome?: string;
        fotoPerfil?: Uint8Array | null;
        fotoPerfilAtualizadaEm?: Date | null;
      } = {};
      if (dados.nome !== undefined) {
        data.nome = dados.nome;
      }
      if (dados.fotoPerfil !== undefined) {
        data.fotoPerfil = dados.fotoPerfil
          ? new Uint8Array(dados.fotoPerfil)
          : null;
        data.fotoPerfilAtualizadaEm = dados.fotoPerfilAtualizadaEm ?? null;
      }

      const row = await prisma.usuario.update({
        where: { id },
        data,
        select: SELECT_USUARIO,
      });
      return criarUsuarioPorPapel(
        {
          id: row.id,
          nome: row.nome,
          email: row.email,
          criadoEm: row.criadoEm,
          fotoPerfilAtualizadaEm: row.fotoPerfilAtualizadaEm,
        },
        lerPapel(row.papel),
      );
    },

    async buscarFotoPerfil(id: number): Promise<Uint8Array | null> {
      const row = await prisma.usuario.findUnique({
        where: { id },
        select: { fotoPerfil: true },
      });
      return row?.fotoPerfil ?? null;
    },
  };
}
