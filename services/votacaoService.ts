import type { TmdbMovie } from "../domain/filme.ts";
import {
  filmePodeSerIndicado,
  filmePortfolioParaTmdbMovie,
} from "../domain/portfolio.ts";
import type { PortfolioRepository } from "../domain/repositorios.ts";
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
  obterVotacaoAtual(): VotacaoSemanal | null;
}

/** Cria o serviço de votação semanal (em memória) integrado ao portfólio de filmes. */
export function criarVotacaoService(
  authService: AuthService,
  portfolioRepo: PortfolioRepository,
): VotacaoService {
  let nVotacaoFeitas = 0;
  let votacaoAtual: VotacaoSemanal | null = null;

  function exigirVotacaoExistente(): VotacaoSemanal {
    if (votacaoAtual === null) {
      throw new Error("Votação não existe");
    }
    return votacaoAtual;
  }

  return {
    criarVotacao(
      token: string,
      nSelecionados: number = MAX_SELECIONADOS_PADRAO,
    ): VotacaoSemanal {
      const usuario = authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem criar votações");
      }
      nVotacaoFeitas++;
      votacaoAtual = new VotacaoSemanal(nVotacaoFeitas, nSelecionados);
      return votacaoAtual;
    },

    encerrarIndicacoes(
      token: string,
      sorteador?: () => number,
    ): readonly TmdbMovie[] {
      const usuario = authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem encerrar indicações");
      }
      const votacao = exigirVotacaoExistente();
      return votacao.encerrarIndicacoes(sorteador);
    },

    encerrarVotacao(token: string): TmdbMovie | undefined {
      const usuario = authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem encerrar votações");
      }
      const votacao = exigirVotacaoExistente();
      const vencedor = votacao.encerrar();

      // Marca automaticamente o filme vencedor como EXIBIDO no portfólio
      if (vencedor) {
        const noPortfolio = portfolioRepo.buscarPorTmdbId(vencedor.id);
        if (noPortfolio) {
          portfolioRepo.atualizarStatus(vencedor.id, "EXIBIDO", new Date());
        }
      }

      return vencedor;
    },

    indicarFilme(token: string, tmdbId: number): TmdbMovie {
      const usuario = authService.obterUsuarioAutenticado(token);
      const votacao = exigirVotacaoExistente();

      const filmeNoPortfolio = portfolioRepo.buscarPorTmdbId(tmdbId);
      if (!filmeNoPortfolio || !filmePodeSerIndicado(filmeNoPortfolio)) {
        throw new Error(
          "Filme não está disponível no portfólio para indicação",
        );
      }

      const filme = filmePortfolioParaTmdbMovie(filmeNoPortfolio);
      const indicacao = gerarIndicacao(usuario, filme);
      votacao.indicarFilme(indicacao);
      return filme;
    },

    votar(token: string, filmeId: number, justificativa: string): void {
      const usuario = authService.obterUsuarioAutenticado(token);
      const votacao = exigirVotacaoExistente();
      const voto = gerarVoto(usuario, filmeId, justificativa, votacao);
      votacao.registrarVoto(voto);
    },

    listarIndicados(): readonly TmdbMovie[] {
      if (votacaoAtual === null) {
        return [];
      }
      return votacaoAtual.getIndicados();
    },

    listarSelecionados(): readonly TmdbMovie[] {
      if (votacaoAtual === null) {
        return [];
      }
      return votacaoAtual.getSelecionados();
    },

    listarVotos(): readonly Voto[] {
      if (votacaoAtual === null) {
        return [];
      }
      return votacaoAtual.getVotos();
    },

    obterVotacaoAtual(): VotacaoSemanal | null {
      return votacaoAtual;
    },
  };
}
