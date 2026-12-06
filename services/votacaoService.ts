import type { TmdbMovie } from "../domain/filme.ts";
import {
  filmePodeSerIndicado,
  filmePortfolioParaTmdbMovie,
} from "../domain/portfolio.ts";
import type {
  PortfolioRepository,
  VotacaoRepository,
} from "../domain/repositorios.ts";
import {
  gerarIndicacao,
  gerarVoto,
  podeGerenciarVotacao,
} from "../domain/usuario.ts";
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

export interface VotacaoService {
  criarVotacao(token: string, nSelecionados?: number): Promise<VotacaoSemanal>;
  encerrarIndicacoes(
    token: string,
    sorteador?: () => number,
  ): Promise<readonly TmdbMovie[]>;
  encerrarVotacao(token: string): Promise<TmdbMovie | undefined>;
  indicarFilme(token: string, tmdbId: number): Promise<TmdbMovie>;
  votar(token: string, filmeId: number, justificativa: string): Promise<void>;
  listarIndicados(): Promise<readonly TmdbMovie[]>;
  listarSelecionados(): Promise<readonly TmdbMovie[]>;
  listarVotos(): Promise<readonly Voto[]>;
  listarHistorico(): Promise<VotacaoSemanal[]>;
  obterVotacaoAtual(): Promise<VotacaoSemanal | null>;
}

/** Cria o serviço de votação semanal persistido e integrado ao portfólio. */
export function criarVotacaoService(deps: VotacaoServiceDeps): VotacaoService {
  async function exigirVotacaoExistente(): Promise<{
    votacao: VotacaoSemanal;
    id: number;
  }> {
    const votacao = await deps.votacaoRepo.buscarAtual();
    if (votacao === null || votacao.id === null) {
      throw new Error("Votação não existe");
    }
    return { votacao, id: votacao.id };
  }

  return {
    async criarVotacao(
      token: string,
      nSelecionados: number = MAX_SELECIONADOS_PADRAO,
    ): Promise<VotacaoSemanal> {
      const usuario = await deps.authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem criar votações");
      }
      return await deps.votacaoRepo.criar(nSelecionados, new Date());
    },

    async encerrarIndicacoes(
      token: string,
      sorteador?: () => number,
    ): Promise<readonly TmdbMovie[]> {
      const usuario = await deps.authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem encerrar indicações");
      }
      const { votacao, id } = await exigirVotacaoExistente();
      const sorteados = votacao.encerrarIndicacoes(sorteador);
      await deps.votacaoRepo.salvarSorteio(
        id,
        sorteados.map((f) => f.id),
      );
      return sorteados;
    },

    async encerrarVotacao(token: string): Promise<TmdbMovie | undefined> {
      const usuario = await deps.authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem encerrar votações");
      }
      const { votacao, id } = await exigirVotacaoExistente();
      const vencedor = votacao.encerrar();
      await deps.votacaoRepo.encerrar(id);

      // Marca automaticamente o filme vencedor como EXIBIDO no portfólio
      if (vencedor) {
        const noPortfolio = await deps.portfolioRepo.buscarPorTmdbId(
          vencedor.id,
        );
        if (noPortfolio) {
          await deps.portfolioRepo.atualizarStatus(
            vencedor.id,
            "EXIBIDO",
            new Date(),
          );
        }
      }

      return vencedor;
    },

    async indicarFilme(token: string, tmdbId: number): Promise<TmdbMovie> {
      const usuario = await deps.authService.obterUsuarioAutenticado(token);
      const { votacao, id } = await exigirVotacaoExistente();

      const filmeNoPortfolio = await deps.portfolioRepo.buscarPorTmdbId(tmdbId);
      if (!filmeNoPortfolio || !filmePodeSerIndicado(filmeNoPortfolio)) {
        throw new Error(
          "Filme não está disponível no portfólio para indicação",
        );
      }

      const filme = filmePortfolioParaTmdbMovie(filmeNoPortfolio);
      const indicacao = gerarIndicacao(usuario, filme);
      votacao.indicarFilme(indicacao);
      await deps.votacaoRepo.registrarIndicacao(id, indicacao);
      return filme;
    },

    async votar(
      token: string,
      filmeId: number,
      justificativa: string,
    ): Promise<void> {
      const usuario = await deps.authService.obterUsuarioAutenticado(token);
      const { votacao, id } = await exigirVotacaoExistente();
      const voto = gerarVoto(usuario, filmeId, justificativa, votacao);
      votacao.registrarVoto(voto);
      await deps.votacaoRepo.registrarVoto(id, voto);
    },

    async listarIndicados(): Promise<readonly TmdbMovie[]> {
      const votacao = await deps.votacaoRepo.buscarAtual();
      return votacao ? votacao.getIndicados() : [];
    },

    async listarSelecionados(): Promise<readonly TmdbMovie[]> {
      const votacao = await deps.votacaoRepo.buscarAtual();
      return votacao ? votacao.getSelecionados() : [];
    },

    async listarVotos(): Promise<readonly Voto[]> {
      const votacao = await deps.votacaoRepo.buscarAtual();
      return votacao ? votacao.getVotos() : [];
    },

    async listarHistorico(): Promise<VotacaoSemanal[]> {
      return await deps.votacaoRepo.listarHistorico();
    },

    async obterVotacaoAtual(): Promise<VotacaoSemanal | null> {
      return await deps.votacaoRepo.buscarAtual();
    },
  };
}
