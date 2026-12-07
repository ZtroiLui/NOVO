import type { FilmeDetalhesTmdb } from "../domain/filme.ts";
import type {
  FilmePortfolio,
  StatusFilmePortfolio,
} from "../domain/portfolio.ts";
import type { PortfolioRepository } from "../domain/repositorios.ts";
import { podeGerenciarPortfolio } from "../domain/usuario.ts";
import type { AuthService } from "./authService.ts";

export interface PortfolioServiceDeps {
  readonly authService: AuthService;
  readonly portfolioRepo: PortfolioRepository;
}

export interface PortfolioService {
  adicionarFilme(
    token: string,
    filme: FilmeDetalhesTmdb,
  ): Promise<FilmePortfolio>;
  removerFilme(token: string, tmdbId: number): Promise<FilmePortfolio>;
  reativarFilme(token: string, tmdbId: number): Promise<FilmePortfolio>;
  listarDisponiveis(): Promise<FilmePortfolio[]>;
  listarTodos(filtroStatus?: StatusFilmePortfolio): Promise<FilmePortfolio[]>;
  buscarPorId(tmdbId: number): Promise<FilmePortfolio | null>;
}

export function criarPortfolioService(
  deps: PortfolioServiceDeps,
): PortfolioService {
  async function exigirOrganizador(token: string) {
    const usuario = await deps.authService.obterUsuarioAutenticado(token);
    if (!podeGerenciarPortfolio(usuario)) {
      throw new Error("Apenas organizadores podem gerenciar o portfólio");
    }
    return usuario;
  }

  return {
    async adicionarFilme(
      token: string,
      filme: FilmeDetalhesTmdb,
    ): Promise<FilmePortfolio> {
      const organizador = await exigirOrganizador(token);

      const existente = await deps.portfolioRepo.buscarPorTmdbId(filme.id);
      if (existente) {
        if (existente.status === "REMOVIDO") {
          throw new Error(
            "Este filme já existe no portfólio como REMOVIDO. Use a opção de reativar",
          );
        }
        throw new Error("Este filme já está cadastrado no portfólio");
      }

      const agora = new Date();
      return await deps.portfolioRepo.criar({
        tmdbId: filme.id,
        titulo: filme.title.trim(),
        poster: filme.poster_path,
        sinopse: filme.overview.trim(),
        dataLancamento: filme.release_date,
        diretor: filme.director,
        status: "DISPONIVEL",
        adicionadoPorId: organizador.id,
        adicionadoEm: agora,
        atualizadoEm: agora,
      });
    },

    async removerFilme(
      token: string,
      tmdbId: number,
    ): Promise<FilmePortfolio> {
      await exigirOrganizador(token);
      const existente = await deps.portfolioRepo.buscarPorTmdbId(tmdbId);
      if (!existente) {
        throw new Error("Filme não encontrado no portfólio");
      }
      return await deps.portfolioRepo.atualizarStatus(
        tmdbId,
        "REMOVIDO",
        new Date(),
      );
    },

    async reativarFilme(
      token: string,
      tmdbId: number,
    ): Promise<FilmePortfolio> {
      await exigirOrganizador(token);
      const existente = await deps.portfolioRepo.buscarPorTmdbId(tmdbId);
      if (!existente) {
        throw new Error("Filme não encontrado no portfólio");
      }
      return await deps.portfolioRepo.atualizarStatus(
        tmdbId,
        "DISPONIVEL",
        new Date(),
      );
    },

    async listarDisponiveis(): Promise<FilmePortfolio[]> {
      return await deps.portfolioRepo.listar("DISPONIVEL");
    },

    async listarTodos(
      filtroStatus?: StatusFilmePortfolio,
    ): Promise<FilmePortfolio[]> {
      return await deps.portfolioRepo.listar(filtroStatus);
    },

    async buscarPorId(tmdbId: number): Promise<FilmePortfolio | null> {
      return await deps.portfolioRepo.buscarPorTmdbId(tmdbId);
    },
  };
}
