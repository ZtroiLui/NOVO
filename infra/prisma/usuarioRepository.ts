import type { PrismaClient } from "@prisma/client";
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

function lerPapel(valor: string): PapelUsuario {
  if (valor === "membro" || valor === "organizador") {
    return valor;
  }
  throw new Error(`Papel de usuário inválido no banco: ${valor}`);
}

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
      });
      return criarUsuarioPorPapel(
        {
          id: row.id,
          nome: row.nome,
          email: row.email,
          criadoEm: row.criadoEm,
        },
        lerPapel(row.papel),
      );
    },

    async buscarPorEmail(email: string): Promise<UsuarioComCredenciais | null> {
      const row = await prisma.usuario.findUnique({ where: { email } });
      if (!row) return null;
      return {
        usuario: criarUsuarioPorPapel(
          {
            id: row.id,
            nome: row.nome,
            email: row.email,
            criadoEm: row.criadoEm,
          },
          lerPapel(row.papel),
        ),
        senhaHash: row.senhaHash,
      };
    },

    async buscarPorId(id: number): Promise<Usuario | null> {
      const row = await prisma.usuario.findUnique({ where: { id } });
      if (!row) return null;
      return criarUsuarioPorPapel(
        {
          id: row.id,
          nome: row.nome,
          email: row.email,
          criadoEm: row.criadoEm,
        },
        lerPapel(row.papel),
      );
    },

    async atualizarPapel(id: number, papel: PapelUsuario): Promise<Usuario> {
      const row = await prisma.usuario.update({
        where: { id },
        data: { papel },
      });
      return criarUsuarioPorPapel(
        {
          id: row.id,
          nome: row.nome,
          email: row.email,
          criadoEm: row.criadoEm,
        },
        lerPapel(row.papel),
      );
    },
  };
}
