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

export interface AtualizarPerfilInput {
  readonly nome?: string;
  readonly fotoPerfil?: Uint8Array | null;
  readonly fotoPerfilAtualizadaEm?: Date | null;
}

export interface UsuarioRepository {
  criar(dados: NovoUsuarioInput): Promise<Usuario>;
  buscarPorEmail(email: string): Promise<UsuarioComCredenciais | null>;
  buscarPorId(id: number): Promise<Usuario | null>;
  atualizarPapel(id: number, papel: PapelUsuario): Promise<Usuario>;
  atualizarPerfil(id: number, dados: AtualizarPerfilInput): Promise<Usuario>;
  buscarFotoPerfil(id: number): Promise<Uint8Array | null>;
}

export interface SessaoRepository {
  criar(sessao: Sessao): Promise<void>;
  buscarPorToken(token: string): Promise<Sessao | null>;
  revogarPorToken(token: string, revogadaEm: Date): Promise<void>;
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
  criar(dados: NovoFilmePortfolioInput): Promise<FilmePortfolio>;
  buscarPorTmdbId(tmdbId: number): Promise<FilmePortfolio | null>;
  listar(filtroStatus?: StatusFilmePortfolio): Promise<FilmePortfolio[]>;
  atualizarStatus(
    tmdbId: number,
    status: StatusFilmePortfolio,
    atualizadoEm: Date,
  ): Promise<FilmePortfolio>;
}

export interface VotacaoRepository {
  criar(nSelecionados: number, criadaEm: Date): Promise<VotacaoSemanal>;
  buscarAtual(): Promise<VotacaoSemanal | null>;
  buscarPorId(votacaoId: number): Promise<VotacaoSemanal | null>;
  listarHistorico(): Promise<VotacaoSemanal[]>;
  registrarIndicacao(votacaoId: number, indicacao: IndicacaoFilme): Promise<void>;
  salvarSorteio(
    votacaoId: number,
    idsSelecionados: readonly number[],
  ): Promise<void>;
  registrarVoto(votacaoId: number, voto: Voto): Promise<void>;
  encerrar(votacaoId: number): Promise<void>;
}
