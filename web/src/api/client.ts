export type PapelUsuario = "membro" | "organizador";
export type StatusFilmePortfolio = "DISPONIVEL" | "EXIBIDO" | "REMOVIDO";
export type StatusVotacao = "INDICACAO" | "VOTACAO" | "ENCERRADA";

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  papel: PapelUsuario;
  criadoEm: string;
  fotoPerfilAtualizadaEm?: string | null;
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
  usuariosQueIndicaram: number[];
  selecionados: TmdbMovie[];
  votos: VotoDTO[];
  vencedor: TmdbMovie | null;
}

export interface AutorJornalDTO {
  id: number;
  nome: string;
  papel: PapelUsuario;
  fotoPerfilAtualizadaEm?: string | null;
}

export interface PerfilJornalDTO extends AutorJornalDTO {
  criadoEm: string;
}

export interface FilmeMencionadoJornalDTO {
  tmdbId: number;
  titulo: string;
  poster: string | null;
}

export interface PublicacaoJornalDTO {
  id: number;
  autor: AutorJornalDTO;
  texto: string;
  paiId: number | null;
  criadaEm: string;
  quantidadeImagens: number;
  quantidadeRespostas: number;
  filmeMencionado: FilmeMencionadoJornalDTO | null;
}

export interface PaginaJornalDTO {
  publicacoes: PublicacaoJornalDTO[];
  proximoCursor: number | null;
}

export interface DiscussaoJornalDTO extends PaginaJornalDTO {
  publicacao: PublicacaoJornalDTO;
}

export interface PerfilComJornalDTO extends PaginaJornalDTO {
  perfil: PerfilJornalDTO;
}

export interface NovaPublicacaoDTO {
  texto: string;
  imagens: string[];
  filmeMencionado?: FilmeMencionadoJornalDTO | null;
}

export interface FilmeTicketDTO {
  tmdbId: number;
  titulo: string;
  poster: string | null;
  diretor: string | null;
  dataLancamento: string | null;
}

export type SeloTicket =
  | "CURADOR"
  | "CRITICO"
  | "MARATONISTA"
  | "PROFETA"
  | "ESTREANTE"
  | "PLATEIA";

export interface TicketDTO {
  id: number;
  userId: number;
  votacaoId: number;
  filme: FilmeTicketDTO;
  codigoTicket: string;
  selo: SeloTicket;
  obtidoEm: string;
}

export interface SessaoPresencialDTO {
  votacaoId: number;
  filme: FilmeTicketDTO;
  codigoAcesso: string;
  ativa: boolean;
  criadaEm: string;
}

export interface ParticipanteTicketDTO {
  ticketId: number;
  userId: number;
  nome: string;
  codigoTicket: string;
  obtidoEm: string;
}

function queryJornal(antes?: number) {
  return antes === undefined ? "" : `?antes=${antes}`;
}

export function urlImagemJornal(id: number, ordem: number) {
  return `${API_BASE}/jornal/${id}/imagens/${ordem}`;
}

export function urlFotoPerfil(
  userId: number,
  atualizadaEm?: string | null,
): string | null {
  if (!atualizadaEm) return null;
  const versao = new Date(atualizadaEm).getTime();
  return `${API_BASE}/usuarios/${userId}/foto?v=${Number.isNaN(versao) ? "1" : versao}`;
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
  listarJornal(antes?: number) {
    return requisitar<PaginaJornalDTO>(`/jornal${queryJornal(antes)}`);
  },

  publicarNoJornal(dados: NovaPublicacaoDTO) {
    return requisitar<{ publicacao: PublicacaoJornalDTO }>("/jornal", {
      method: "POST", body: JSON.stringify(dados),
    });
  },

  obterDiscussaoJornal(id: number, antes?: number) {
    return requisitar<DiscussaoJornalDTO>(`/jornal/${id}${queryJornal(antes)}`);
  },

  responderNoJornal(id: number, dados: NovaPublicacaoDTO) {
    return requisitar<{ publicacao: PublicacaoJornalDTO }>(`/jornal/${id}/respostas`, {
      method: "POST", body: JSON.stringify(dados),
    });
  },

  obterPerfilJornal(id: number, antes?: number) {
    return requisitar<PerfilComJornalDTO>(`/jornal/perfis/${id}${queryJornal(antes)}`);
  },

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

  atualizarPerfil(dados: { nome?: string; fotoPerfil?: string | null }) {
    return requisitar<{ usuario: Usuario }>("/usuarios/perfil", {
      method: "PUT",
      body: JSON.stringify(dados),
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

  listarTicketsUsuario(userId: number) {
    return requisitar<{ tickets: TicketDTO[] }>(`/tickets/usuario/${userId}`);
  },

  resgatarTicket(codigo: string) {
    return requisitar<{ ticket: TicketDTO }>("/tickets/resgatar", {
      method: "POST",
      body: JSON.stringify({ codigo }),
    });
  },

  obterSessaoPresencial(votacaoId: number) {
    return requisitar<{
      sessao: SessaoPresencialDTO | null;
      participantes: ParticipanteTicketDTO[];
    }>(`/tickets/sessoes/${votacaoId}`);
  },

  abrirSessaoPresencial(votacaoId: number, codigo?: string) {
    return requisitar<{ sessao: SessaoPresencialDTO }>(
      `/tickets/sessoes/${votacaoId}`,
      {
        method: "POST",
        body: JSON.stringify(codigo ? { codigo } : {}),
      },
    );
  },

  alterarStatusSessaoPresencial(votacaoId: number, ativa: boolean) {
    return requisitar<{ sessao: SessaoPresencialDTO }>(
      `/tickets/sessoes/${votacaoId}/status`,
      {
        method: "PUT",
        body: JSON.stringify({ ativa }),
      },
    );
  },

  registrarPresencaSessao(votacaoId: number, email: string) {
    return requisitar<{ ticket: TicketDTO }>(
      `/tickets/sessoes/${votacaoId}/presencas`,
      {
        method: "POST",
        body: JSON.stringify({ email }),
      },
    );
  },
};
