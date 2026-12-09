import type { PrismaClient } from "@prisma/client";
import type {
  AtualizarPerfilInput,
  NovoUsuarioInput,
  UsuarioComCredenciais,
  UsuarioRepository,
} from "../../domain/repositorios.ts";
import { type PapelUsuario, Usuario } from "../../domain/usuario.ts";

const SELECT_USUARIO = {
  id: true,
  nome: true,
  email: true,
  papel: true,
  criadoEm: true,
  fotoPerfilAtualizadaEm: true,
} as const;

/** Repositório Prisma de usuários. */
export class PrismaUsuarioRepository implements UsuarioRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  private rowParaUsuario(row: {
    id: number;
    nome: string;
    email: string;
    papel: string;
    criadoEm: Date;
    fotoPerfilAtualizadaEm: Date | null;
  }): Usuario {
    return new Usuario({
      id: row.id,
      nome: row.nome,
      email: row.email,
      papel: Usuario.lerPapel(row.papel),
      criadoEm: row.criadoEm,
      fotoPerfilAtualizadaEm: row.fotoPerfilAtualizadaEm,
    });
  }

  async criar(dados: NovoUsuarioInput): Promise<Usuario> {
    const row = await this.prisma.usuario.create({
      data: {
        nome: dados.nome,
        email: dados.email,
        senhaHash: dados.senhaHash,
        papel: dados.papel,
        criadoEm: dados.criadoEm,
      },
      select: SELECT_USUARIO,
    });
    return this.rowParaUsuario(row);
  }

  async buscarPorEmail(email: string): Promise<UsuarioComCredenciais | null> {
    const row = await this.prisma.usuario.findUnique({
      where: { email },
      select: { ...SELECT_USUARIO, senhaHash: true },
    });
    if (!row) return null;
    return {
      usuario: this.rowParaUsuario(row),
      senhaHash: row.senhaHash,
    };
  }

  async buscarPorId(id: number): Promise<Usuario | null> {
    const row = await this.prisma.usuario.findUnique({
      where: { id },
      select: SELECT_USUARIO,
    });
    if (!row) return null;
    return this.rowParaUsuario(row);
  }

  async atualizarPapel(id: number, papel: PapelUsuario): Promise<Usuario> {
    const row = await this.prisma.usuario.update({
      where: { id },
      data: { papel },
      select: SELECT_USUARIO,
    });
    return this.rowParaUsuario(row);
  }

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

    const row = await this.prisma.usuario.update({
      where: { id },
      data,
      select: SELECT_USUARIO,
    });
    return this.rowParaUsuario(row);
  }

  async buscarFotoPerfil(id: number): Promise<Uint8Array | null> {
    const row = await this.prisma.usuario.findUnique({
      where: { id },
      select: { fotoPerfil: true },
    });
    return row?.fotoPerfil ?? null;
  }
}
