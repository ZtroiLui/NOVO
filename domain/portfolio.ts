import type { TmdbMovie } from "./filme.ts";

export type StatusFilmePortfolio = "DISPONIVEL" | "EXIBIDO" | "REMOVIDO";

export interface FilmePortfolio {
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

export function filmePodeSerIndicado(filme: FilmePortfolio): boolean {
  return filme.status === "DISPONIVEL";
}

export function filmePortfolioParaTmdbMovie(filme: FilmePortfolio): TmdbMovie {
  return {
    id: filme.tmdbId,
    title: filme.titulo,
    poster_path: filme.poster,
  };
}
