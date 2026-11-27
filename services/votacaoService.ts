import type { TmdbMovie } from "../domain/filme.ts";
import { gerarVoto, podeGerenciarVotacao } from "../domain/usuario.ts";
import { VotacaoSemanal } from "../domain/votacaoSemanal.ts";
import type { AuthService } from "./authService.ts";

export interface VotacaoService {
  criarVotacao(token: string): VotacaoSemanal;
  encerrarVotacao(token: string): TmdbMovie | undefined;
  indicarFilme(token: string, filme: TmdbMovie): void;
  votar(token: string, filmeId: number): void;
  listarIndicados(): readonly TmdbMovie[];
  obterVotacaoAtual(): VotacaoSemanal | null;
}

/** Cria o serviço de votação semanal (em memória) com controle de papéis. */
export function criarVotacaoService(authService: AuthService): VotacaoService {
  let nVotacaoFeitas = 0;
  let votacaoAtual: VotacaoSemanal | null = null;

  function exigirVotacaoAberta(): VotacaoSemanal {
    if (votacaoAtual === null) {
      throw new Error("Votação não existe");
    }
    if (!votacaoAtual.estaAberta()) {
      throw new Error("Votação encerrada");
    }
    return votacaoAtual;
  }

  return {
    criarVotacao(token: string): VotacaoSemanal {
      const usuario = authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem criar votações");
      }
      nVotacaoFeitas++;
      votacaoAtual = new VotacaoSemanal(nVotacaoFeitas);
      return votacaoAtual;
    },

    encerrarVotacao(token: string): TmdbMovie | undefined {
      const usuario = authService.obterUsuarioAutenticado(token);
      if (!podeGerenciarVotacao(usuario)) {
        throw new Error("Apenas organizadores podem encerrar votações");
      }
      const votacao = exigirVotacaoAberta();
      return votacao.encerrar();
    },

    indicarFilme(token: string, filme: TmdbMovie): void {
      authService.obterUsuarioAutenticado(token);
      const votacao = exigirVotacaoAberta();
      votacao.adicionarIndicados(filme);
    },

    votar(token: string, filmeId: number): void {
      const usuario = authService.obterUsuarioAutenticado(token);
      const votacao = exigirVotacaoAberta();
      const voto = gerarVoto(usuario, filmeId, votacao);
      votacao.registrarVoto(voto);
    },

    listarIndicados(): readonly TmdbMovie[] {
      if (votacaoAtual === null) {
        return [];
      }
      return votacaoAtual.getIndicados();
    },

    obterVotacaoAtual(): VotacaoSemanal | null {
      return votacaoAtual;
    },
  };
}
