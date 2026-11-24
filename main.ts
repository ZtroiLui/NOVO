import { Usuario } from "./domain/usuario.ts";
import { VotacaoSemanal } from "./domain/votacaoSemanal.ts";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";

const TMDB_TOKEN = Deno.env.get("TMDB_TOKEN");
if (!TMDB_TOKEN) {
  throw new Error("Defina TMDB_TOKEN no arquivo .env");
}

export interface TmdbMovie {
  id: number;
  title: string;
  poster_path: string | null;
}

export interface TmdbSearchResponse {
  results: TmdbMovie[];
}

export async function buscarFilmes(nome: string) {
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

export async function buscarFilmesId(id: number) {
  const url = `${BASE_URL}/movie/${id}?language=pt-BR`;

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

  const dados = (await resposta.json()) as TmdbMovie;

  return {
    id: dados.id,
    title: dados.title,
    poster_path: dados.poster_path ? `${IMAGE_URL}${dados.poster_path}` : null,
  };
}
let run = 1;
let nVotacaoFeitas = 0;
const user = new Usuario();
let votacaoAtual: VotacaoSemanal | null = null;
while (run == 1) {
  console.log("Opcoes =========");
  console.log(" 1. Buscar um filme");
  console.log(" 2. Indicar filme");
  console.log(" 3. Votar em um filme");
  console.log(" 4. Criar uma votacao");
  console.log(" 5. Encerrar a votacao");
  console.log(" 6. Logar Usuario");
  console.log(" 7. Sair Usuario");
  console.log(" 8. listar filmes indicados");
  const key = Number(prompt("Selecione: "));
  switch (key) {
    case 1:
      {
        let nome = prompt("Qual nome do filme?");
        if (nome != null) {
          const resultado = await buscarFilmes(nome);
          for (const f of resultado) {
            console.log(`${f.id}: ${f.titulo} → ${f.poster ?? "sem poster"}`);
          }
        }
      }
      break;
    case 2:
      {
        if (votacaoAtual == null) {
          throw new Error("Votação nao existe");
        }
        if (!votacaoAtual.estaAberta()) {
          throw new Error("Votação encerrada");
        }
        const id = Number(prompt("Qual id do filme voce deseja indicar?"));
        if (id != null) {
          const resultado: TmdbMovie = await buscarFilmesId(id);
          votacaoAtual.adicionarIndicados(resultado)
        }
      }
      break;
      case 3: {
        votacaoAtual?.listarIndicados()
        const idFilmeEscolhido = Number(prompt("Em qual filme deseja votar? (Id) "))
        if(votacaoAtual === null){
          throw new Error("Votacao nao existe");
          
        }
        const voto = user.gerarVoto(idFilmeEscolhido, votacaoAtual)
        votacaoAtual.registrarVoto(voto)
      }
        break;
    case 4:
      {
        nVotacaoFeitas++;
        votacaoAtual = new VotacaoSemanal(nVotacaoFeitas);
      }
      break;
    case 5:
      {
        votacaoAtual?.encerrar()
      }
      break;
    case 6:
      {
        const userId = Number(prompt("Qual seu userId? "));
        user.logar(userId);
      }
      break;
    case 7:
      {
        user.sair();
      }
      break;
    case 8:
      {
        votacaoAtual?.listarIndicados()
      }
      break;
    default:
      break;
  }
  run = Number(prompt("Continuar? (1 - Sim, 0 - Nao)"));
}
