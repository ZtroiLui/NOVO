import type { TmdbMovie } from "./filme.ts";
import {
  IndicacaoFilme,
  type VotacaoSemanal,
  Voto,
} from "./votacaoSemanal.ts";

export type PapelUsuario = "membro" | "organizador";

export interface DadosUsuario {
  readonly id: number;
  readonly nome: string;
  readonly email: string;
  readonly papel: PapelUsuario;
  readonly criadoEm: Date;
  readonly fotoPerfilAtualizadaEm?: Date | null;
}

const EMAIL_INSTITUCIONAL_REGEX = /^[^\s@]+@unifesp\.br$/i;
const TAMANHO_MINIMO_SENHA = 6;
export const TAMANHO_MAXIMO_NOME = 80;
export const MAX_BYTES_FOTO_PERFIL = 120_000;

export class Usuario {
  public readonly id: number;
  public readonly nome: string;
  public readonly email: string;
  public readonly papel: PapelUsuario;
  public readonly criadoEm: Date;
  public readonly fotoPerfilAtualizadaEm: Date | null;

  constructor(dados: DadosUsuario) {
    this.id = dados.id;
    this.nome = dados.nome;
    this.email = dados.email;
    this.papel = dados.papel;
    this.criadoEm = dados.criadoEm;
    this.fotoPerfilAtualizadaEm = dados.fotoPerfilAtualizadaEm ?? null;
  }

  /** Normaliza e valida que o nome não é vazio e respeita o limite. */
  static validarNome(nome: string): string {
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
  static validarEmailInstitucional(email: string): string {
    const normalizado = email.trim().toLowerCase();
    if (!EMAIL_INSTITUCIONAL_REGEX.test(normalizado)) {
      throw new Error("E-mail deve ser institucional (@unifesp.br)");
    }
    return normalizado;
  }

  /** Valida requisitos mínimos da senha em texto plano antes do hash. */
  static validarSenha(senha: string): void {
    if (senha.length < TAMANHO_MINIMO_SENHA) {
      throw new Error(
        `Senha deve ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres`,
      );
    }
  }

  /** Valida e converte um valor bruto para PapelUsuario. */
  static lerPapel(valor: unknown): PapelUsuario {
    if (valor === "membro" || valor === "organizador") {
      return valor;
    }
    throw new Error(`Papel de usuário inválido no banco: ${String(valor)}`);
  }

  ehOrganizador(): boolean {
    return this.papel === "organizador";
  }

  podeGerenciarVotacao(): boolean {
    return this.ehOrganizador();
  }

  podePromoverUsuarios(): boolean {
    return this.ehOrganizador();
  }

  podeGerenciarPortfolio(): boolean {
    return this.ehOrganizador();
  }

  podeGerenciarSessoesPresenciais(): boolean {
    return this.ehOrganizador();
  }

  /** Gera uma indicação de filme associada ao usuário. */
  gerarIndicacao(filme: TmdbMovie): IndicacaoFilme {
    return new IndicacaoFilme(this.id, filme);
  }

  /** Gera um voto validando que o filme pertence às opções sorteadas da votação. */
  gerarVoto(
    filmeId: number,
    justificativa: string,
    votacao: VotacaoSemanal,
  ): Voto {
    const filme = votacao.getFilmeSelecionado(filmeId);
    if (filme === undefined) {
      throw new Error("Filme não encontrado entre as opções sorteadas");
    }
    return new Voto(this.id, filme, justificativa);
  }
}
