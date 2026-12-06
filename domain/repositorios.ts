import type {
  FilmePortfolio,
  StatusFilmePortfolio,
} from "./portfolio.ts";
import type { Sessao } from "./sessao.ts";
import type { PapelUsuario, Usuario } from "./usuario.ts";
import type {
  IndicacaoFilme,
  VotacaoSemanal,
  Voto,
} from "./votacaoSemanal.ts";

export interface UsuarioComCredenciais {
  readonly usuario: Usuario;
  readonly senhaHash: string;
}

export interface NovoUsuarioInput {
  readonly nome: string;
  readonly email: string;
  readonly senhaHash: string;
  readonly papel: PapelUsuario;
  readonly criadoEm: Date;
}

export interface UsuarioRepository {
  criar(dados: NovoUsuarioInput): Usuario;
  buscarPorEmail(email: string): UsuarioComCredenciais | null;
  buscarPorId(id: number): Usuario | null;
  atualizarPapel(id: number, papel: PapelUsuario): Usuario;
}

export interface SessaoRepository {
  criar(sessao: Sessao): void;
  buscarPorToken(token: string): Sessao | null;
  revogarPorToken(token: string, revogadaEm: Date): void;
}

export interface NovoFilmePortfolioInput {
  readonly tmdbId: number;
  readonly titulo: string;
  readonly poster: string | null;
  readonly sinopse: string;
  readonly dataLancamento: string | null;
  readonly diretor: string | null;
  readonly status: StatusFilmePortfolio;
  readonly adicionadoPorId: number;
  readonly adicionadoEm: Date;
  readonly atualizadoEm: Date;
}

export interface PortfolioRepository {
  criar(dados: NovoFilmePortfolioInput): FilmePortfolio;
  buscarPorTmdbId(tmdbId: number): FilmePortfolio | null;
  listar(filtroStatus?: StatusFilmePortfolio): FilmePortfolio[];
  atualizarStatus(
    tmdbId: number,
    status: StatusFilmePortfolio,
    atualizadoEm: Date,
  ): FilmePortfolio;
}

export interface VotacaoRepository {
  criar(nSelecionados: number, criadaEm: Date): VotacaoSemanal;
  buscarAtual(): VotacaoSemanal | null;
  listarHistorico(): VotacaoSemanal[];
  registrarIndicacao(votacaoId: number, indicacao: IndicacaoFilme): void;
  salvarSorteio(votacaoId: number, idsSelecionados: readonly number[]): void;
  registrarVoto(votacaoId: number, voto: Voto): void;
  encerrar(votacaoId: number): void;
}
