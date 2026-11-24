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

async function buscarFilmesId(id: string) {
  const url = `${BASE_URL}/${id}&language=pt-BR`;

  const resposta = await fetch(url, {
    method: "GET",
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
let run = 1
while (run == 1) {
  console.log("Opcoes =========")
  console.log(" 1. Buscar um filme")
  console.log(" 2. Indicar filme")
  console.log(" 3. Votar em um filme")
  console.log(" 4. Logar Usuario")
  console.log(" 5. Sair Usuario")
  let key = Number(prompt("Selecione: "))
  switch (key) {
    case 1:
      let nome = prompt("Qual nome do filme?")
      if (nome != null){
        const resultado = await buscarFilmes(nome)
        for (const f of resultado) {
          console.log(`${f.titulo} → ${f.poster ?? "sem poster"}`);
        }
      } 
      break;
    case 4:
      let userId = Number(prompt("Qual seu userId? "))
      break;
    default:

      break;
  }
  run = Number(prompt("Continuar? (1 - Sim, 0 - Nao)"))
}

