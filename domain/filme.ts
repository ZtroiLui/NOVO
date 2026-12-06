export interface TmdbMovie {
  id: number;
  title: string;
  poster_path: string | null;
}

export interface FilmeBusca {
  id: number;
  titulo: string;
  poster: string | null;
}

export interface FilmeDetalhesTmdb extends TmdbMovie {
  overview: string;
  release_date: string | null;
  director: string | null;
}
