import type { PapelUsuario } from "./usuario.ts";

export const MAX_TEXTO_JORNAL = 1000;
export const MAX_IMAGENS_JORNAL = 3;
export const MAX_BYTES_IMAGEM = 250_000;
export const TAMANHO_PAGINA_JORNAL = 20;

export interface AutorJornal {
  readonly id: number;
  readonly nome: string;
  readonly papel: PapelUsuario;
}

export interface PerfilJornal extends AutorJornal {
  readonly criadoEm: Date;
}

export interface PublicacaoJornal {
  readonly id: number;
  readonly autor: AutorJornal;
  readonly texto: string;
  readonly paiId: number | null;
  readonly criadaEm: Date;
  readonly quantidadeImagens: number;
  readonly quantidadeRespostas: number;
}

export interface NovaPublicacaoJornal {
  readonly autorId: number;
  readonly texto: string;
  readonly paiId: number | null;
  readonly criadaEm: Date;
  readonly imagens: readonly Uint8Array[];
}

export interface FiltroJornal {
  readonly autorId?: number;
  readonly paiId?: number | null;
  readonly antesId?: number;
  readonly limite: number;
}

export interface JornalRepository {
  criar(dados: NovaPublicacaoJornal): Promise<PublicacaoJornal>;
  buscar(id: number): Promise<PublicacaoJornal | null>;
  listar(filtro: FiltroJornal): Promise<PublicacaoJornal[]>;
  buscarImagem(publicacaoId: number, ordem: number): Promise<Uint8Array | null>;
}

export function validarTextoJornal(valor: unknown): string {
  if (typeof valor !== "string") throw new Error("Informe o texto da publicação.");
  const texto = valor.trim();
  if (Array.from(texto).length > MAX_TEXTO_JORNAL) {
    throw new Error(`O texto deve ter até ${MAX_TEXTO_JORNAL} caracteres.`);
  }
  return texto;
}
