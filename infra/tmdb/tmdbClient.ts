import process from "node:process";
import type {
  FilmeBusca,
  FilmeDetalhesTmdb,
  TmdbMovie,
} from "../../domain/filme.ts";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";

interface TmdbSearchResponse {
  results: TmdbMovie[];
}

interface TmdbMovieDetailsResponse extends TmdbMovie {
  overview?: string;
  release_date?: string;
  credits?: {
    crew?: Array<{
      job?: string;
      name?: string;
    }>;
  };
}

function obterTmdbToken(): string {
  const token = process.env.TMDB_TOKEN;
  if (!token) {
    throw new Error("Defina TMDB_TOKEN nas variáveis de ambiente");
  }
  return token;
}

export async function buscarFilmes(nome: string): Promise<FilmeBusca[]> {
  const token = obterTmdbToken();
  const url = `${BASE_URL}/search/movie?query=${
    encodeURIComponent(nome)
  }&language=pt-BR`;

  const resposta = await fetch(url, {
    headers: {
      accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resposta.ok) {
    throw new Error(`Erro TMDB: ${resposta.status}`);
  }

  const dados = (await resposta.json()) as TmdbSearchResponse;

  return dados.results.map((f) => ({
    id: f.id,
    titulo: f.title,
    poster: f.poster_path ? `${IMAGE_URL}${f.poster_path}` : null,
  }));
}

export async function buscarFilmesId(id: number): Promise<TmdbMovie> {
  const token = obterTmdbToken();
  const url = `${BASE_URL}/movie/${id}?language=pt-BR`;

  const resposta = await fetch(url, {
    method: "GET",
    headers: {
      accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resposta.ok) {
    throw new Error(`Erro TMDB: ${resposta.status}`);
  }

  const dados = (await resposta.json()) as TmdbMovie;

  return {
    id: dados.id,
    title: dados.title,
    poster_path: dados.poster_path ? `${IMAGE_URL}${dados.poster_path}` : null,
  };
}

// Busca os detalhes completos do filme no TMDB, incluindo o diretor via credits
export async function buscarDetalhesFilmePorId(
  id: number,
): Promise<FilmeDetalhesTmdb> {
  const token = obterTmdbToken();
  const url =
    `${BASE_URL}/movie/${id}?language=pt-BR&append_to_response=credits`;

  const resposta = await fetch(url, {
    method: "GET",
    headers: {
      accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resposta.ok) {
    throw new Error(`Erro TMDB: ${resposta.status}`);
  }

  const dados = (await resposta.json()) as TmdbMovieDetailsResponse;
  const diretor = dados.credits?.crew?.find((p) => p.job === "Director")?.name ??
    null;

  return {
    id: dados.id,
    title: dados.title,
    poster_path: dados.poster_path ? `${IMAGE_URL}${dados.poster_path}` : null,
    overview: dados.overview?.trim() ?? "",
    release_date: dados.release_date?.trim() ? dados.release_date : null,
    director: diretor,
  };
}
