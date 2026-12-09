import type { PapelUsuario } from "./usuario.ts";

export const MAX_TEXTO_JORNAL = 1000;
export const MAX_IMAGENS_JORNAL = 3;
export const MAX_BYTES_IMAGEM = 250_000;
export const MAX_TITULO_FILME_JORNAL = 200;
export const TAMANHO_PAGINA_JORNAL = 20;
const PREFIXO_POSTER_TMDB = "https://image.tmdb.org/";

export interface FilmeMencionadoJornal {
  readonly tmdbId: number;
  readonly titulo: string;
  readonly poster: string | null;
}

export interface AutorJornal {
  readonly id: number;
  readonly nome: string;
  readonly papel: PapelUsuario;
  readonly fotoPerfilAtualizadaEm?: Date | null;
}

export interface PerfilJornal extends AutorJornal {
  readonly criadoEm: Date;
}

export interface DadosPublicacaoJornal {
  readonly id: number;
  readonly autor: AutorJornal;
  readonly texto: string;
  readonly paiId: number | null;
  readonly criadaEm: Date;
  readonly quantidadeImagens: number;
  readonly quantidadeRespostas: number;
  readonly filmeMencionado: FilmeMencionadoJornal | null;
}

export class PublicacaoJornal {
  public readonly id: number;
  public readonly autor: AutorJornal;
  public readonly texto: string;
  public readonly paiId: number | null;
  public readonly criadaEm: Date;
  public readonly quantidadeImagens: number;
  public readonly quantidadeRespostas: number;
  public readonly filmeMencionado: FilmeMencionadoJornal | null;

  constructor(dados: DadosPublicacaoJornal) {
    this.id = dados.id;
    this.autor = dados.autor;
    this.texto = dados.texto;
    this.paiId = dados.paiId;
    this.criadaEm = dados.criadaEm;
    this.quantidadeImagens = dados.quantidadeImagens;
    this.quantidadeRespostas = dados.quantidadeRespostas;
    this.filmeMencionado = dados.filmeMencionado;
  }

  static validarTexto(valor: unknown): string {
    if (typeof valor !== "string") {
      throw new Error("Informe o texto da publicação.");
    }
    const texto = valor.trim();
    if (Array.from(texto).length > MAX_TEXTO_JORNAL) {
      throw new Error(`O texto deve ter até ${MAX_TEXTO_JORNAL} caracteres.`);
    }
    return texto;
  }

  /** Valida os dados básicos do filme mencionado vindo da API do TMDB. */
  static validarFilmeMencionado(valor: unknown): FilmeMencionadoJornal | null {
    if (valor === undefined || valor === null) return null;
    if (typeof valor !== "object" || Array.isArray(valor)) {
      throw new Error("Filme mencionado inválido.");
    }

    const dados = valor as Record<string, unknown>;
    const tmdbId = Number(dados.tmdbId);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0 || tmdbId > 2147483647) {
      throw new Error("Identificador do filme mencionado inválido.");
    }

    if (typeof dados.titulo !== "string") {
      throw new Error("Título do filme mencionado é obrigatório.");
    }
    const titulo = dados.titulo.trim();
    if (!titulo || Array.from(titulo).length > MAX_TITULO_FILME_JORNAL) {
      throw new Error(
        `O título do filme mencionado deve ter entre 1 e ${MAX_TITULO_FILME_JORNAL} caracteres.`,
      );
    }

    let poster: string | null = null;
    if (dados.poster !== undefined && dados.poster !== null) {
      if (
        typeof dados.poster !== "string" ||
        !dados.poster.startsWith(PREFIXO_POSTER_TMDB)
      ) {
        throw new Error("URL de pôster do filme mencionado inválida.");
      }
      poster = dados.poster;
    }

    return { tmdbId, titulo, poster };
  }
}

export interface NovaPublicacaoJornal {
  readonly autorId: number;
  readonly texto: string;
  readonly paiId: number | null;
  readonly criadaEm: Date;
  readonly imagens: readonly Uint8Array[];
  readonly filmeMencionado: FilmeMencionadoJornal | null;
}

export interface FiltroJornal {
  readonly autorId?: number;
  readonly paiId?: number | null;
  readonly antesId?: number;
  readonly limite: number;
}

export interface ResumoAtividadeJornal {
  readonly totalPublicacoes: number;
  readonly mencionouFilme: boolean;
}

export interface JornalRepository {
  criar(dados: NovaPublicacaoJornal): Promise<PublicacaoJornal>;
  buscar(id: number): Promise<PublicacaoJornal | null>;
  listar(filtro: FiltroJornal): Promise<PublicacaoJornal[]>;
  buscarImagem(publicacaoId: number, ordem: number): Promise<Uint8Array | null>;
  obterResumoAtividadeUsuario(
    userId: number,
    filmeTmdbId: number,
  ): Promise<ResumoAtividadeJornal>;
}
