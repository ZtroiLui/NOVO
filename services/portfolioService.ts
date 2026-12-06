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
  adicionarFilme(token: string, filme: FilmeDetalhesTmdb): FilmePortfolio;
  removerFilme(token: string, tmdbId: number): FilmePortfolio;
  reativarFilme(token: string, tmdbId: number): FilmePortfolio;
  listarDisponiveis(): FilmePortfolio[];
  listarTodos(filtroStatus?: StatusFilmePortfolio): FilmePortfolio[];
  buscarPorId(tmdbId: number): FilmePortfolio | null;
}

export function criarPortfolioService(
  deps: PortfolioServiceDeps,
): PortfolioService {
  function exigirOrganizador(token: string) {
    const usuario = deps.authService.obterUsuarioAutenticado(token);
    if (!podeGerenciarPortfolio(usuario)) {
      throw new Error("Apenas organizadores podem gerenciar o portfólio");
    }
    return usuario;
  }

  return {
    adicionarFilme(token: string, filme: FilmeDetalhesTmdb): FilmePortfolio {
      const organizador = exigirOrganizador(token);

      const existente = deps.portfolioRepo.buscarPorTmdbId(filme.id);
      if (existente) {
        if (existente.status === "REMOVIDO") {
          throw new Error(
            "Este filme já existe no portfólio como REMOVIDO. Use a opção de reativar",
          );
        }
        throw new Error("Este filme já está cadastrado no portfólio");
      }

      const agora = new Date();
      return deps.portfolioRepo.criar({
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

    removerFilme(token: string, tmdbId: number): FilmePortfolio {
      exigirOrganizador(token);
      const existente = deps.portfolioRepo.buscarPorTmdbId(tmdbId);
      if (!existente) {
        throw new Error("Filme não encontrado no portfólio");
      }
      return deps.portfolioRepo.atualizarStatus(tmdbId, "REMOVIDO", new Date());
    },

    reativarFilme(token: string, tmdbId: number): FilmePortfolio {
      exigirOrganizador(token);
      const existente = deps.portfolioRepo.buscarPorTmdbId(tmdbId);
      if (!existente) {
        throw new Error("Filme não encontrado no portfólio");
      }
      return deps.portfolioRepo.atualizarStatus(
        tmdbId,
        "DISPONIVEL",
        new Date(),
      );
    },

    listarDisponiveis(): FilmePortfolio[] {
      return deps.portfolioRepo.listar("DISPONIVEL");
    },

    listarTodos(filtroStatus?: StatusFilmePortfolio): FilmePortfolio[] {
      return deps.portfolioRepo.listar(filtroStatus);
    },

    buscarPorId(tmdbId: number): FilmePortfolio | null {
      return deps.portfolioRepo.buscarPorTmdbId(tmdbId);
    },
  };
}
