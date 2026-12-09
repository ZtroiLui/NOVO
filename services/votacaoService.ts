import type { TmdbMovie } from "../domain/filme.ts";
import type {
  PortfolioRepository,
  VotacaoRepository,
} from "../domain/repositorios.ts";
import {
  MAX_SELECIONADOS_PADRAO,
  VotacaoSemanal,
  type Voto,
} from "../domain/votacaoSemanal.ts";
import type { AuthService } from "./authService.ts";

export interface VotacaoServiceDeps {
  readonly authService: AuthService;
  readonly portfolioRepo: PortfolioRepository;
  readonly votacaoRepo: VotacaoRepository;
}

/** Serviço de votação semanal persistido e integrado ao portfólio. */
export class VotacaoService {
  private readonly authService: AuthService;
  private readonly portfolioRepo: PortfolioRepository;
  private readonly votacaoRepo: VotacaoRepository;

  constructor(deps: VotacaoServiceDeps) {
    this.authService = deps.authService;
    this.portfolioRepo = deps.portfolioRepo;
    this.votacaoRepo = deps.votacaoRepo;
  }

  private async exigirVotacaoExistente(): Promise<{
    votacao: VotacaoSemanal;
    id: number;
  }> {
    const votacao = await this.votacaoRepo.buscarAtual();
    if (votacao === null || votacao.id === null) {
      throw new Error("Votação não existe");
    }
    return { votacao, id: votacao.id };
  }

  async criarVotacao(
    token: string,
    nSelecionados: number = MAX_SELECIONADOS_PADRAO,
  ): Promise<VotacaoSemanal> {
    const usuario = await this.authService.obterUsuarioAutenticado(token);
    if (!usuario.podeGerenciarVotacao()) {
      throw new Error("Apenas organizadores podem criar votações");
    }
    return await this.votacaoRepo.criar(nSelecionados, new Date());
  }

  async encerrarIndicacoes(
    token: string,
    sorteador?: () => number,
  ): Promise<readonly TmdbMovie[]> {
    const usuario = await this.authService.obterUsuarioAutenticado(token);
    if (!usuario.podeGerenciarVotacao()) {
      throw new Error("Apenas organizadores podem encerrar indicações");
    }
    const { votacao, id } = await this.exigirVotacaoExistente();
    const sorteados = votacao.encerrarIndicacoes(sorteador);
    await this.votacaoRepo.salvarSorteio(
      id,
      sorteados.map((f) => f.id),
    );
    return sorteados;
  }

  async encerrarVotacao(token: string): Promise<TmdbMovie | undefined> {
    const usuario = await this.authService.obterUsuarioAutenticado(token);
    if (!usuario.podeGerenciarVotacao()) {
      throw new Error("Apenas organizadores podem encerrar votações");
    }
    const { votacao, id } = await this.exigirVotacaoExistente();
    const vencedor = votacao.encerrar();
    await this.votacaoRepo.encerrar(id);

    // Marca automaticamente o filme vencedor como EXIBIDO no portfólio
    if (vencedor) {
      const noPortfolio = await this.portfolioRepo.buscarPorTmdbId(
        vencedor.id,
      );
      if (noPortfolio) {
        await this.portfolioRepo.atualizarStatus(
          vencedor.id,
          "EXIBIDO",
          new Date(),
        );
      }
    }

    return vencedor;
  }

  async indicarFilme(token: string, tmdbId: number): Promise<TmdbMovie> {
    const usuario = await this.authService.obterUsuarioAutenticado(token);
    const { votacao, id } = await this.exigirVotacaoExistente();

    const filmeNoPortfolio = await this.portfolioRepo.buscarPorTmdbId(tmdbId);
    if (!filmeNoPortfolio || !filmeNoPortfolio.podeSerIndicado()) {
      throw new Error(
        "Filme não está disponível no portfólio para indicação",
      );
    }

    const filme = filmeNoPortfolio.paraTmdbMovie();
    const indicacao = usuario.gerarIndicacao(filme);
    votacao.indicarFilme(indicacao);
    await this.votacaoRepo.registrarIndicacao(id, indicacao);
    return filme;
  }

  async votar(
    token: string,
    filmeId: number,
    justificativa: string,
  ): Promise<void> {
    const usuario = await this.authService.obterUsuarioAutenticado(token);
    const { votacao, id } = await this.exigirVotacaoExistente();
    const voto = usuario.gerarVoto(filmeId, justificativa, votacao);
    votacao.registrarVoto(voto);
    await this.votacaoRepo.registrarVoto(id, voto);
  }

  async listarIndicados(): Promise<readonly TmdbMovie[]> {
    const votacao = await this.votacaoRepo.buscarAtual();
    return votacao ? votacao.getIndicados() : [];
  }

  async listarSelecionados(): Promise<readonly TmdbMovie[]> {
    const votacao = await this.votacaoRepo.buscarAtual();
    return votacao ? votacao.getSelecionados() : [];
  }

  async listarVotos(): Promise<readonly Voto[]> {
    const votacao = await this.votacaoRepo.buscarAtual();
    return votacao ? votacao.getVotos() : [];
  }

  async listarHistorico(): Promise<VotacaoSemanal[]> {
    return await this.votacaoRepo.listarHistorico();
  }

  async obterVotacaoAtual(): Promise<VotacaoSemanal | null> {
    return await this.votacaoRepo.buscarAtual();
  }
}
