const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";


const TMDB_TOKEN = Deno.env.get("TMDB_TOKEN");
if (!TMDB_TOKEN) {
  throw new Error("Defina TMDB_TOKEN no arquivo .env");
}

interface TmdbMovie {
  id: number;
  title: string;
  poster_path: string | null;
}

interface TmdbSearchResponse {
  results: TmdbMovie[];
}

async function buscarFilmes(nome: string) {
  const url = `${BASE_URL}/search/movie?query=${encodeURIComponent(nome)}&language=pt-BR`;

  const resposta = await fetch(url, {
    headers: {
      accept: "application/json",
      Authorization: `Bearer ${TMDB_TOKEN}`,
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

// O nome do filme vem do terminal: deno run ... main.ts "Interestelar"
const nome = Deno.args[0] ?? "Matrix";
const filmes = await buscarFilmes(nome);

for (const f of filmes) {
  console.log(`${f.titulo} → ${f.poster ?? "sem poster"}`);
}