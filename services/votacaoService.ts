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
  criarVotacao(token: string, nSelecionados?: number): VotacaoSemanal;
  encerrarIndicacoes(
    token: string,
    sorteador?: () => number,
  ): readonly TmdbMovie[];
  encerrarVotacao(token: string): TmdbMovie | undefined;
  indicarFilme(token: string, tmdbId: number): TmdbMovie;
  votar(token: string, filmeId: number, justificativa: string): void;
  listarIndicados(): readonly TmdbMovie[];
  listarSelecionados(): readonly TmdbMovie[];
  listarVotos(): readonly Voto[];
  listarHistorico(): VotacaoSemanal[];
  obterVotacaoAtual(): VotacaoSemanal | null;
}

/** Cria o serviço de votação semanal persistido no SQLite e integrado ao portfólio. */
export function criarVotacaoService(deps: VotacaoServiceDeps): VotacaoService {
  function exigirVotacaoExistente(): { votacao: VotacaoSemanal; id: number } {
    const votacao = deps.votacaoRepo.buscarAtual();
    if (votacao === null || votacao.id === null) {
      throw new Error("Votação não existe");
    }
    return { votacao, id: votacao.id };
  }

  return {
    criarVotacao(
      token: string,
      nSelecionados: number = MAX_SELECIONADOS_PADRAO,
    ): VotacaoSemanal {
      const usuario = deps.authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem criar votações");
      }
      return deps.votacaoRepo.criar(nSelecionados, new Date());
    },

    encerrarIndicacoes(
      token: string,
      sorteador?: () => number,
    ): readonly TmdbMovie[] {
      const usuario = deps.authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem encerrar indicações");
      }
      const { votacao, id } = exigirVotacaoExistente();
      const sorteados = votacao.encerrarIndicacoes(sorteador);
      deps.votacaoRepo.salvarSorteio(
        id,
        sorteados.map((f) => f.id),
      );
      return sorteados;
    },

    encerrarVotacao(token: string): TmdbMovie | undefined {
      const usuario = deps.authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem encerrar votações");
      }
      const { votacao, id } = exigirVotacaoExistente();
      const vencedor = votacao.encerrar();
      deps.votacaoRepo.encerrar(id);

      // Marca automaticamente o filme vencedor como EXIBIDO no portfólio
      if (vencedor) {
        const noPortfolio = deps.portfolioRepo.buscarPorTmdbId(vencedor.id);
        if (noPortfolio) {
          deps.portfolioRepo.atualizarStatus(
            vencedor.id,
            "EXIBIDO",
            new Date(),
          );
        }
      }

      return vencedor;
    },

    indicarFilme(token: string, tmdbId: number): TmdbMovie {
      const usuario = deps.authService.obterUsuarioAutenticado(token);
      const { votacao, id } = exigirVotacaoExistente();

      const filmeNoPortfolio = deps.portfolioRepo.buscarPorTmdbId(tmdbId);
      if (!filmeNoPortfolio || !filmePodeSerIndicado(filmeNoPortfolio)) {
        throw new Error(
          "Filme não está disponível no portfólio para indicação",
        );
      }

      const filme = filmePortfolioParaTmdbMovie(filmeNoPortfolio);
      const indicacao = gerarIndicacao(usuario, filme);
      votacao.indicarFilme(indicacao);
      deps.votacaoRepo.registrarIndicacao(id, indicacao);
      return filme;
    },

    votar(token: string, filmeId: number, justificativa: string): void {
      const usuario = deps.authService.obterUsuarioAutenticado(token);
      const { votacao, id } = exigirVotacaoExistente();
      const voto = gerarVoto(usuario, filmeId, justificativa, votacao);
      votacao.registrarVoto(voto);
      deps.votacaoRepo.registrarVoto(id, voto);
    },

    listarIndicados(): readonly TmdbMovie[] {
      const votacao = deps.votacaoRepo.buscarAtual();
      return votacao ? votacao.getIndicados() : [];
    },

    listarSelecionados(): readonly TmdbMovie[] {
      const votacao = deps.votacaoRepo.buscarAtual();
      return votacao ? votacao.getSelecionados() : [];
    },

    listarVotos(): readonly Voto[] {
      const votacao = deps.votacaoRepo.buscarAtual();
      return votacao ? votacao.getVotos() : [];
    },

    listarHistorico(): VotacaoSemanal[] {
      return deps.votacaoRepo.listarHistorico();
    },

    obterVotacaoAtual(): VotacaoSemanal | null {
      return deps.votacaoRepo.buscarAtual();
    },
  };
}
