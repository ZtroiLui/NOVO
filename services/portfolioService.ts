import type { FilmeDetalhesTmdb } from "../domain/filme.ts";
import type {
  FilmePortfolio,
  StatusFilmePortfolio,
} from "../domain/portfolio.ts";
import type { PortfolioRepository } from "../domain/repositorios.ts";
import type { Usuario } from "../domain/usuario.ts";
import type { AuthService } from "./authService.ts";

export interface PortfolioServiceDeps {
  readonly authService: AuthService;
  readonly portfolioRepo: PortfolioRepository;
}

/** Serviço de gestão do portfólio de filmes do cineclube. */
export class PortfolioService {
  private readonly authService: AuthService;
  private readonly portfolioRepo: PortfolioRepository;

  constructor(deps: PortfolioServiceDeps) {
    this.authService = deps.authService;
    this.portfolioRepo = deps.portfolioRepo;
  }

  private async exigirOrganizador(token: string): Promise<Usuario> {
    const usuario = await this.authService.obterUsuarioAutenticado(token);
    if (!usuario.podeGerenciarPortfolio()) {
      throw new Error("Apenas organizadores podem gerenciar o portfólio");
    }
    return usuario;
  }

  async adicionarFilme(
    token: string,
    filme: FilmeDetalhesTmdb,
  ): Promise<FilmePortfolio> {
    const organizador = await this.exigirOrganizador(token);

    const existente = await this.portfolioRepo.buscarPorTmdbId(filme.id);
    if (existente) {
      if (existente.status === "REMOVIDO") {
        throw new Error(
          "Este filme já existe no portfólio como REMOVIDO. Use a opção de reativar",
        );
      }
      throw new Error("Este filme já está cadastrado no portfólio");
    }

    const agora = new Date();
    return await this.portfolioRepo.criar({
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
  }

  async removerFilme(
    token: string,
    tmdbId: number,
  ): Promise<FilmePortfolio> {
    await this.exigirOrganizador(token);
    const existente = await this.portfolioRepo.buscarPorTmdbId(tmdbId);
    if (!existente) {
      throw new Error("Filme não encontrado no portfólio");
    }
    return await this.portfolioRepo.atualizarStatus(
      tmdbId,
      "REMOVIDO",
      new Date(),
    );
  }

  async reativarFilme(
    token: string,
    tmdbId: number,
  ): Promise<FilmePortfolio> {
    await this.exigirOrganizador(token);
    const existente = await this.portfolioRepo.buscarPorTmdbId(tmdbId);
    if (!existente) {
      throw new Error("Filme não encontrado no portfólio");
    }
    return await this.portfolioRepo.atualizarStatus(
      tmdbId,
      "DISPONIVEL",
      new Date(),
    );
  }

  async listarDisponiveis(): Promise<FilmePortfolio[]> {
    return await this.portfolioRepo.listar("DISPONIVEL");
  }

  async listarTodos(
    filtroStatus?: StatusFilmePortfolio,
  ): Promise<FilmePortfolio[]> {
    return await this.portfolioRepo.listar(filtroStatus);
  }

  async buscarPorId(tmdbId: number): Promise<FilmePortfolio | null> {
    return await this.portfolioRepo.buscarPorTmdbId(tmdbId);
  }
}
