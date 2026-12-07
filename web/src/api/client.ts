export type PapelUsuario = "membro" | "organizador";
export type StatusFilmePortfolio = "DISPONIVEL" | "EXIBIDO" | "REMOVIDO";
export type StatusVotacao = "INDICACAO" | "VOTACAO" | "ENCERRADA";

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  papel: PapelUsuario;
  criadoEm: string;
}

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

export interface FilmePortfolio {
  tmdbId: number;
  titulo: string;
  poster: string | null;
  sinopse: string;
  dataLancamento: string | null;
  diretor: string | null;
  status: StatusFilmePortfolio;
  adicionadoPorId: number;
  adicionadoEm: string;
  atualizadoEm: string;
}

export interface VotoDTO {
  userId: number;
  usuarioNome: string;
  filme: TmdbMovie;
  justificativa: string;
}

export interface VotacaoDTO {
  id: number;
  status: StatusVotacao;
  nSelecionados: number;
  aberta: boolean;
  indicados: TmdbMovie[];
  selecionados: TmdbMovie[];
  votos: VotoDTO[];
  vencedor: TmdbMovie | null;
}

const API_BASE = import.meta.env.VITE_API_URL ?? "/api";
const TOKEN_STORAGE_KEY = "filmatico_token";

export function lerTokenSalvo(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function salvarToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function requisitar<T>(
  caminho: string,
  opcoes: RequestInit = {},
): Promise<T> {
  const token = lerTokenSalvo();
  const headers = new Headers(opcoes.headers);
  if (opcoes.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const resposta = await fetch(`${API_BASE}${caminho}`, {
    ...opcoes,
    headers,
  });

  const dados = (await resposta.json().catch(() => ({}))) as {
    erro?: string;
  } & T;

  if (!resposta.ok) {
    throw new Error(dados.erro ?? `Erro HTTP ${resposta.status}`);
  }

  return dados;
}

export const api = {
  cadastrar(nome: string, email: string, senha: string) {
    return requisitar<{ usuario: Usuario }>("/auth/cadastro", {
      method: "POST",
      body: JSON.stringify({ nome, email, senha }),
    });
  },

  login(email: string, senha: string) {
    return requisitar<{ token: string; usuario: Usuario }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, senha }),
    });
  },

  logout() {
    return requisitar<{ mensagem: string }>("/auth/logout", {
      method: "POST",
    });
  },

  obterMe() {
    return requisitar<{ usuario: Usuario }>("/auth/me");
  },

  promoverUsuario(email: string) {
    return requisitar<{ usuario: Usuario }>("/usuarios/promover", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },

  buscarNoTmdb(query: string) {
    return requisitar<{ filmes: FilmeBusca[] }>(
      `/tmdb/buscar?q=${encodeURIComponent(query)}`,
    );
  },

  listarPortfolio(status: StatusFilmePortfolio | "TODOS" = "DISPONIVEL") {
    return requisitar<{ filmes: FilmePortfolio[] }>(
      `/portfolio?status=${status}`,
    );
  },

  adicionarAoPortfolio(tmdbId: number) {
    return requisitar<{ filme: FilmePortfolio }>("/portfolio", {
      method: "POST",
      body: JSON.stringify({ tmdbId }),
    });
  },

  removerDoPortfolio(tmdbId: number) {
    return requisitar<{ filme: FilmePortfolio }>(`/portfolio/${tmdbId}`, {
      method: "DELETE",
    });
  },

  reativarNoPortfolio(tmdbId: number) {
    return requisitar<{ filme: FilmePortfolio }>(
      `/portfolio/${tmdbId}/reativar`,
      { method: "POST" },
    );
  },

  obterVotacaoAtual() {
    return requisitar<{ votacao: VotacaoDTO | null }>("/votacao/atual");
  },

  listarHistoricoVotacoes() {
    return requisitar<{ votacoes: VotacaoDTO[] }>("/votacao/historico");
  },

  criarVotacao(nSelecionados?: number) {
    return requisitar<{ votacao: VotacaoDTO }>("/votacao", {
      method: "POST",
      body: JSON.stringify(
        nSelecionados !== undefined ? { nSelecionados } : {},
      ),
    });
  },

  indicarFilme(tmdbId: number) {
    return requisitar<{ filme: TmdbMovie; votacao: VotacaoDTO | null }>(
      "/votacao/indicacoes",
      {
        method: "POST",
        body: JSON.stringify({ tmdbId }),
      },
    );
  },

  sortearOpcoes() {
    return requisitar<{
      selecionados: TmdbMovie[];
      votacao: VotacaoDTO | null;
    }>("/votacao/sortear", {
      method: "POST",
    });
  },

  votar(filmeId: number, justificativa: string) {
    return requisitar<{ votacao: VotacaoDTO | null }>("/votacao/votos", {
      method: "POST",
      body: JSON.stringify({ filmeId, justificativa }),
    });
  },

  encerrarVotacao() {
    return requisitar<{
      vencedor: TmdbMovie | null;
      votacao: VotacaoDTO | null;
    }>("/votacao/encerrar", {
      method: "POST",
    });
  },
};
