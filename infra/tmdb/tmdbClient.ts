import type { FilmeBusca, TmdbMovie } from "../../domain/filme.ts";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";

interface TmdbSearchResponse {
  results: TmdbMovie[];
}

function obterTmdbToken(): string {
  const token = Deno.env.get("TMDB_TOKEN");
  if (!token) {
    throw new Error("Defina TMDB_TOKEN no arquivo .env");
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
