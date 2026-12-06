import type { PrismaClient } from "@prisma/client";
import type {
  FilmePortfolio,
  StatusFilmePortfolio,
} from "../../domain/portfolio.ts";
import type {
  NovoFilmePortfolioInput,
  PortfolioRepository,
} from "../../domain/repositorios.ts";

function lerStatus(valor: string): StatusFilmePortfolio {
  if (valor === "DISPONIVEL" || valor === "EXIBIDO" || valor === "REMOVIDO") {
    return valor;
  }
  throw new Error(`Status de filme inválido no banco: ${valor}`);
}

export function criarPrismaPortfolioRepository(
  prisma: PrismaClient,
): PortfolioRepository {
  return {
    async criar(dados: NovoFilmePortfolioInput): Promise<FilmePortfolio> {
      const row = await prisma.portfolioFilme.create({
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
      return {
        ...row,
        status: lerStatus(row.status),
      };
    },

    async buscarPorTmdbId(tmdbId: number): Promise<FilmePortfolio | null> {
      const row = await prisma.portfolioFilme.findUnique({ where: { tmdbId } });
      if (!row) return null;
      return {
        ...row,
        status: lerStatus(row.status),
      };
    },

    async listar(filtroStatus?: StatusFilmePortfolio): Promise<FilmePortfolio[]> {
      const rows = await prisma.portfolioFilme.findMany({
        where: filtroStatus ? { status: filtroStatus } : undefined,
        orderBy: [{ adicionadoEm: "desc" }, { tmdbId: "asc" }],
      });
      return rows.map((row) => ({
        ...row,
        status: lerStatus(row.status),
      }));
    },

    async atualizarStatus(
      tmdbId: number,
      status: StatusFilmePortfolio,
      atualizadoEm: Date,
    ): Promise<FilmePortfolio> {
      const row = await prisma.portfolioFilme.update({
        where: { tmdbId },
        data: { status, atualizadoEm },
      });
      return {
        ...row,
        status: lerStatus(row.status),
      };
    },
  };
}
