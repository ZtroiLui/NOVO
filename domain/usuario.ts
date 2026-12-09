import type { TmdbMovie } from "./filme.ts";
import {
  IndicacaoFilme,
  type VotacaoSemanal,
  Voto,
} from "./votacaoSemanal.ts";

export type PapelUsuario = "membro" | "organizador";

export interface UsuarioBase {
  readonly id: number;
  readonly nome: string;
  readonly email: string;
  readonly criadoEm: Date;
  readonly fotoPerfilAtualizadaEm?: Date | null;
}

export type Membro = UsuarioBase & { readonly papel: "membro" };
export type Organizador = UsuarioBase & { readonly papel: "organizador" };
export type Usuario = Membro | Organizador;

const EMAIL_INSTITUCIONAL_REGEX = /^[^\s@]+@unifesp\.br$/i;
const TAMANHO_MINIMO_SENHA = 6;
export const TAMANHO_MAXIMO_NOME = 80;
export const MAX_BYTES_FOTO_PERFIL = 120_000;

/** Normaliza e valida que o nome não é vazio e respeita o limite. */
export function validarNome(nome: string): string {
  const normalizado = nome.trim();
  if (normalizado.length === 0) {
    throw new Error("Nome é obrigatório");
  }
  if (normalizado.length > TAMANHO_MAXIMO_NOME) {
    throw new Error(
      `Nome deve ter no máximo ${TAMANHO_MAXIMO_NOME} caracteres`,
    );
  }
  return normalizado;
}

/** Normaliza para minúsculas e exige e-mail institucional @unifesp.br. */
export function validarEmailInstitucional(email: string): string {
  const normalizado = email.trim().toLowerCase();
  if (!EMAIL_INSTITUCIONAL_REGEX.test(normalizado)) {
    throw new Error("E-mail deve ser institucional (@unifesp.br)");
  }
  return normalizado;
}

/** Valida requisitos mínimos da senha em texto plano antes do hash. */
export function validarSenha(senha: string): void {
  if (senha.length < TAMANHO_MINIMO_SENHA) {
    throw new Error(
      `Senha deve ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres`,
    );
  }
}

export function criarMembro(dados: UsuarioBase): Membro {
  return { ...dados, papel: "membro" };
}

export function criarOrganizador(dados: UsuarioBase): Organizador {
  return { ...dados, papel: "organizador" };
}

export function criarUsuarioPorPapel(
  dados: UsuarioBase,
  papel: PapelUsuario,
): Usuario {
  return papel === "organizador"
    ? criarOrganizador(dados)
    : criarMembro(dados);
}

export function ehOrganizador(usuario: Usuario): usuario is Organizador {
  return usuario.papel === "organizador";
}

export function podeGerenciarVotacao(usuario: Usuario): boolean {
  return ehOrganizador(usuario);
}

export function podePromoverUsuarios(usuario: Usuario): boolean {
  return ehOrganizador(usuario);
}

export function podeGerenciarPortfolio(usuario: Usuario): boolean {
  return ehOrganizador(usuario);
}

/** Gera uma indicação de filme associada ao usuário. */
export function gerarIndicacao(
  usuario: Usuario,
  filme: TmdbMovie,
): IndicacaoFilme {
  return new IndicacaoFilme(usuario.id, filme);
}

/** Gera um voto validando que o filme pertence às opções sorteadas da votação. */
export function gerarVoto(
  usuario: Usuario,
  filmeId: number,
  justificativa: string,
  votacao: VotacaoSemanal,
): Voto {
  const filme = votacao.getFilmeSelecionado(filmeId);
  if (filme === undefined) {
    throw new Error("Filme não encontrado entre as opções sorteadas");
  }
  return new Voto(usuario.id, filme, justificativa);
}
