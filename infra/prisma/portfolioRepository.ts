import type { PrismaClient } from "@prisma/client";
import {
  FilmePortfolio,
  type StatusFilmePortfolio,
} from "../../domain/portfolio.ts";
import type {
  NovoFilmePortfolioInput,
  PortfolioRepository,
} from "../../domain/repositorios.ts";

/** Repositório Prisma do portfólio de filmes. */
export class PrismaPortfolioRepository implements PortfolioRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  private rowParaFilmePortfolio(row: {
    tmdbId: number;
    titulo: string;
    poster: string | null;
    sinopse: string;
    dataLancamento: string | null;
    diretor: string | null;
    status: string;
    adicionadoPorId: number;
    adicionadoEm: Date;
    atualizadoEm: Date;
  }): FilmePortfolio {
    return new FilmePortfolio({
      tmdbId: row.tmdbId,
      titulo: row.titulo,
      poster: row.poster,
      sinopse: row.sinopse,
      dataLancamento: row.dataLancamento,
      diretor: row.diretor,
      status: FilmePortfolio.lerStatus(row.status),
      adicionadoPorId: row.adicionadoPorId,
      adicionadoEm: row.adicionadoEm,
      atualizadoEm: row.atualizadoEm,
    });
  }

  async criar(dados: NovoFilmePortfolioInput): Promise<FilmePortfolio> {
    const row = await this.prisma.portfolioFilme.create({
      data: {
        tmdbId: dados.tmdbId,
        titulo: dados.titulo,
        poster: dados.poster,
        sinopse: dados.sinopse,
        dataLancamento: dados.dataLancamento,
        diretor: dados.diretor,
        status: dados.status,
        adicionadoPorId: dados.adicionadoPorId,
        adicionadoEm: dados.adicionadoEm,
        atualizadoEm: dados.atualizadoEm,
      },
    });
    return this.rowParaFilmePortfolio(row);
  }

  async buscarPorTmdbId(tmdbId: number): Promise<FilmePortfolio | null> {
    const row = await this.prisma.portfolioFilme.findUnique({
      where: { tmdbId },
    });
    if (!row) return null;
    return this.rowParaFilmePortfolio(row);
  }

  async listar(filtroStatus?: StatusFilmePortfolio): Promise<FilmePortfolio[]> {
    const rows = await this.prisma.portfolioFilme.findMany({
      where: filtroStatus ? { status: filtroStatus } : undefined,
      orderBy: [{ adicionadoEm: "desc" }, { tmdbId: "asc" }],
    });
    return rows.map((row) => this.rowParaFilmePortfolio(row));
  }

  async atualizarStatus(
    tmdbId: number,
    status: StatusFilmePortfolio,
    atualizadoEm: Date,
  ): Promise<FilmePortfolio> {
    const row = await this.prisma.portfolioFilme.update({
      where: { tmdbId },
      data: { status, atualizadoEm },
    });
    return this.rowParaFilmePortfolio(row);
  }
}
