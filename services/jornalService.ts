import {
  type FilmeMencionadoJornal,
  type FiltroJornal,
  type JornalRepository,
  MAX_BYTES_IMAGEM,
  MAX_IMAGENS_JORNAL,
  type PerfilJornal,
  type PublicacaoJornal,
  TAMANHO_PAGINA_JORNAL,
  validarFilmeMencionadoJornal,
  validarTextoJornal,
} from "../domain/jornal.ts";
import type { UsuarioRepository } from "../domain/repositorios.ts";
import type { AuthService } from "./authService.ts";

const PREFIXO_JPEG_DATA_URL = "data:image/jpeg;base64,";
const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

export class ErroJornal extends Error {
  readonly status: number;

  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.name = "ErroJornal";
    this.status = status;
  }
}

export interface EntradaPublicacaoJornal {
  readonly texto?: unknown;
  readonly imagens?: unknown;
  readonly filmeMencionado?: unknown;
}

export interface PaginaJornal {
  readonly publicacoes: PublicacaoJornal[];
  readonly proximoCursor: number | null;
}

export interface DiscussaoJornal extends PaginaJornal {
  readonly publicacao: PublicacaoJornal;
}

export interface PerfilComJornal extends PaginaJornal {
  readonly perfil: PerfilJornal;
}

export interface JornalServiceDeps {
  readonly authService: AuthService;
  readonly usuarioRepo: UsuarioRepository;
  readonly jornalRepo: JornalRepository;
}

export interface JornalService {
  publicar(
    token: string,
    entrada: EntradaPublicacaoJornal,
    paiId?: number,
  ): Promise<PublicacaoJornal>;
  listarJornal(antes?: number): Promise<PaginaJornal>;
  obterDiscussao(id: number, antes?: number): Promise<DiscussaoJornal>;
  obterPerfil(id: number, antes?: number): Promise<PerfilComJornal>;
  obterImagem(publicacaoId: number, ordem: number): Promise<Uint8Array>;
}

function decodificarImagemJpeg(valor: unknown): Uint8Array {
  if (typeof valor !== "string" || !valor.startsWith(PREFIXO_JPEG_DATA_URL)) {
    throw new ErroJornal(400, "Envie apenas fotos no formato JPEG.");
  }

  const base64 = valor.slice(PREFIXO_JPEG_DATA_URL.length);
  if (!base64 || base64.length % 4 !== 0 || !BASE64_REGEX.test(base64)) {
    throw new ErroJornal(400, "Foto JPEG inválida.");
  }

  let binaria: string;
  try {
    binaria = atob(base64);
  } catch {
    throw new ErroJornal(400, "Foto JPEG inválida.");
  }

  if (binaria.length === 0 || binaria.length > MAX_BYTES_IMAGEM) {
    throw new ErroJornal(400, "Cada foto deve ter até 250 KB.");
  }

  const bytes = new Uint8Array(binaria.length);
  for (let i = 0; i < binaria.length; i++) {
    bytes[i] = binaria.charCodeAt(i);
  }

  // Confere a assinatura SOI de arquivos JPEG (FF D8 FF).
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new ErroJornal(400, "Foto JPEG inválida.");
  }

  return bytes;
}

function validarImagens(valor: unknown): Uint8Array[] {
  if (valor === undefined) return [];
  if (!Array.isArray(valor)) {
    throw new ErroJornal(400, "Lista de fotos inválida.");
  }
  if (valor.length > MAX_IMAGENS_JORNAL) {
    throw new ErroJornal(400, `Você pode enviar até ${MAX_IMAGENS_JORNAL} fotos.`);
  }
  return valor.map(decodificarImagemJpeg);
}

function validarTexto(valor: unknown): string {
  if (valor === undefined) return "";
  try {
    return validarTextoJornal(valor);
  } catch (erro) {
    throw new ErroJornal(400, erro instanceof Error ? erro.message : "Texto inválido.");
  }
}

function validarFilmeMencionado(valor: unknown): FilmeMencionadoJornal | null {
  try {
    return validarFilmeMencionadoJornal(valor);
  } catch (erro) {
    throw new ErroJornal(
      400,
      erro instanceof Error ? erro.message : "Filme mencionado inválido.",
    );
  }
}

/** Cria o serviço de aplicação do Jornal do Filmático via composição. */
export function criarJornalService(deps: JornalServiceDeps): JornalService {
  async function paginar(filtro: Omit<FiltroJornal, "limite">): Promise<PaginaJornal> {
    const itens = await deps.jornalRepo.listar({
      ...filtro,
      limite: TAMANHO_PAGINA_JORNAL + 1,
    });
    const temMais = itens.length > TAMANHO_PAGINA_JORNAL;
    const publicacoes = temMais ? itens.slice(0, TAMANHO_PAGINA_JORNAL) : itens;
    const ultimo = publicacoes[publicacoes.length - 1];
    return {
      publicacoes,
      proximoCursor: temMais && ultimo ? ultimo.id : null,
    };
  }

  return {
    async publicar(
      token: string,
      entrada: EntradaPublicacaoJornal,
      paiId?: number,
    ): Promise<PublicacaoJornal> {
      let autorId: number;
      try {
        const autor = await deps.authService.obterUsuarioAutenticado(token);
        autorId = autor.id;
      } catch (erro) {
        throw new ErroJornal(
          401,
          erro instanceof Error ? erro.message : "Sessão inválida ou expirada.",
        );
      }

      if (paiId !== undefined) {
        const pai = await deps.jornalRepo.buscar(paiId);
        if (!pai) {
          throw new ErroJornal(404, "Publicação não encontrada.");
        }
        if (pai.paiId !== null) {
          throw new ErroJornal(400, "Não é possível responder a uma resposta.");
        }
      }

      const texto = validarTexto(entrada.texto);
      const imagens = validarImagens(entrada.imagens);
      const filmeMencionado = validarFilmeMencionado(entrada.filmeMencionado);
      if (!texto && imagens.length === 0 && !filmeMencionado) {
        throw new ErroJornal(
          400,
          "Escreva um texto, adicione uma foto ou mencione um filme.",
        );
      }

      return await deps.jornalRepo.criar({
        autorId,
        texto,
        paiId: paiId ?? null,
        criadaEm: new Date(),
        imagens,
        filmeMencionado,
      });
    },

    async listarJornal(antes?: number): Promise<PaginaJornal> {
      return await paginar({ paiId: null, antesId: antes });
    },

    async obterDiscussao(id: number, antes?: number): Promise<DiscussaoJornal> {
      const publicacao = await deps.jornalRepo.buscar(id);
      if (!publicacao) {
        throw new ErroJornal(404, "Publicação não encontrada.");
      }
      const pagina = await paginar({ paiId: id, antesId: antes });
      return { publicacao, ...pagina };
    },

    async obterPerfil(id: number, antes?: number): Promise<PerfilComJornal> {
      const usuario = await deps.usuarioRepo.buscarPorId(id);
      if (!usuario) {
        throw new ErroJornal(404, "Usuário não encontrado.");
      }
      const pagina = await paginar({ autorId: id, antesId: antes });
      return {
        perfil: {
          id: usuario.id,
          nome: usuario.nome,
          papel: usuario.papel,
          criadoEm: usuario.criadoEm,
          fotoPerfilAtualizadaEm: usuario.fotoPerfilAtualizadaEm ?? null,
        },
        ...pagina,
      };
    },

    async obterImagem(publicacaoId: number, ordem: number): Promise<Uint8Array> {
      const imagem = await deps.jornalRepo.buscarImagem(publicacaoId, ordem);
      if (!imagem) {
        throw new ErroJornal(404, "Imagem não encontrada.");
      }
      return imagem;
    },
  };
}
