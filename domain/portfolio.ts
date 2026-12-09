import type { TmdbMovie } from "./filme.ts";

export type StatusFilmePortfolio = "DISPONIVEL" | "EXIBIDO" | "REMOVIDO";

export interface DadosFilmePortfolio {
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

export class FilmePortfolio {
  public readonly tmdbId: number;
  public readonly titulo: string;
  public readonly poster: string | null;
  public readonly sinopse: string;
  public readonly dataLancamento: string | null;
  public readonly diretor: string | null;
  public readonly status: StatusFilmePortfolio;
  public readonly adicionadoPorId: number;
  public readonly adicionadoEm: Date;
  public readonly atualizadoEm: Date;

  constructor(dados: DadosFilmePortfolio) {
    this.tmdbId = dados.tmdbId;
    this.titulo = dados.titulo;
    this.poster = dados.poster;
    this.sinopse = dados.sinopse;
    this.dataLancamento = dados.dataLancamento;
    this.diretor = dados.diretor;
    this.status = dados.status;
    this.adicionadoPorId = dados.adicionadoPorId;
    this.adicionadoEm = dados.adicionadoEm;
    this.atualizadoEm = dados.atualizadoEm;
  }

  static lerStatus(valor: unknown): StatusFilmePortfolio {
    if (valor === "DISPONIVEL" || valor === "EXIBIDO" || valor === "REMOVIDO") {
      return valor;
    }
    throw new Error(`Status de filme inválido no banco: ${String(valor)}`);
  }

  podeSerIndicado(): boolean {
    return this.status === "DISPONIVEL";
  }

  paraTmdbMovie(): TmdbMovie {
    return {
      id: this.tmdbId,
      title: this.titulo,
      poster_path: this.poster,
    };
  }
}
