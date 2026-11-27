import type { Sessao } from "./sessao.ts";
import type { PapelUsuario, Usuario } from "./usuario.ts";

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
