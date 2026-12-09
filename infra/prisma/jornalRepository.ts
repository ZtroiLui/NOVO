import type { Prisma, PrismaClient } from "@prisma/client";
import {
  type FiltroJornal,
  type JornalRepository,
  type NovaPublicacaoJornal,
  PublicacaoJornal,
  type ResumoAtividadeJornal,
} from "../../domain/jornal.ts";
import { Usuario } from "../../domain/usuario.ts";

const include = {
  autor: {
    select: {
      id: true,
      nome: true,
      papel: true,
      fotoPerfilAtualizadaEm: true,
    },
  },
  _count: { select: { imagens: true, respostas: true } },
} satisfies Prisma.JornalPublicacaoInclude;

type Registro = Prisma.JornalPublicacaoGetPayload<{ include: typeof include }>;

/** Repositório Prisma do Jornal do Filmático. */
export class PrismaJornalRepository implements JornalRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  private converter(row: Registro): PublicacaoJornal {
    const { id, nome, papel, fotoPerfilAtualizadaEm } = row.autor;
    const papelValido = Usuario.lerPapel(papel);
    const filmeMencionado =
      row.filmeTmdbId !== null && row.filmeTitulo !== null
        ? {
          tmdbId: row.filmeTmdbId,
          titulo: row.filmeTitulo,
          poster: row.filmePoster,
        }
        : null;
    return new PublicacaoJornal({
      id: row.id,
      autor: { id, nome, papel: papelValido, fotoPerfilAtualizadaEm },
      texto: row.texto,
      paiId: row.paiId,
      criadaEm: row.criadaEm,
      quantidadeImagens: row._count.imagens,
      quantidadeRespostas: row._count.respostas,
      filmeMencionado,
    });
  }

  async criar(dados: NovaPublicacaoJornal): Promise<PublicacaoJornal> {
    return this.converter(
      await this.prisma.jornalPublicacao.create({
        data: {
          autorId: dados.autorId,
          texto: dados.texto,
          paiId: dados.paiId,
          criadaEm: dados.criadaEm,
          filmeTmdbId: dados.filmeMencionado?.tmdbId ?? null,
          filmeTitulo: dados.filmeMencionado?.titulo ?? null,
          filmePoster: dados.filmeMencionado?.poster ?? null,
          imagens: {
            create: dados.imagens.map((conteudo, ordem) => ({
              ordem,
              conteudo: new Uint8Array(conteudo),
            })),
          },
        },
        include,
      }),
    );
  }

  async buscar(id: number): Promise<PublicacaoJornal | null> {
    const row = await this.prisma.jornalPublicacao.findUnique({
      where: { id },
      include,
    });
    return row ? this.converter(row) : null;
  }

  async listar(filtro: FiltroJornal): Promise<PublicacaoJornal[]> {
    const rows = await this.prisma.jornalPublicacao.findMany({
      where: {
        autorId: filtro.autorId,
        paiId: filtro.paiId,
        id: filtro.antesId === undefined ? undefined : { lt: filtro.antesId },
      },
      orderBy: { id: "desc" },
      take: filtro.limite,
      include,
    });
    return rows.map((row) => this.converter(row));
  }

  async buscarImagem(
    publicacaoId: number,
    ordem: number,
  ): Promise<Uint8Array | null> {
    const row = await this.prisma.jornalImagem.findUnique({
      where: { publicacaoId_ordem: { publicacaoId, ordem } },
      select: { conteudo: true },
    });
    return row?.conteudo ?? null;
  }

  async obterResumoAtividadeUsuario(
    userId: number,
    filmeTmdbId: number,
  ): Promise<ResumoAtividadeJornal> {
    const [totalPublicacoes, mencoes] = await Promise.all([
      this.prisma.jornalPublicacao.count({ where: { autorId: userId } }),
      this.prisma.jornalPublicacao.count({
        where: { autorId: userId, filmeTmdbId },
      }),
    ]);
    return {
      totalPublicacoes,
      mencionouFilme: mencoes > 0,
    };
  }
}
