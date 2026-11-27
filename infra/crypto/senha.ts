const ITERACOES_PBKDF2 = 100_000;
const TAMANHO_SALT_BYTES = 16;
const TAMANHO_HASH_BITS = 256;
const TAMANHO_TOKEN_BYTES = 32;

function bytesParaHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexParaBytes(hex: string): Uint8Array<ArrayBuffer> {
  if (hex.length % 2 !== 0) {
    throw new Error("Hexadecimal inválido");
  }
  const buffer = new ArrayBuffer(hex.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i++) {
    const valor = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(valor)) {
      throw new Error("Hexadecimal inválido");
    }
    bytes[i] = valor;
  }
  return bytes;
}

function compararTempoConstante(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivarPbkdf2(
  senha: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const chaveBase = await crypto.subtle.importKey(
    "raw",
    encoder.encode(senha),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: ITERACOES_PBKDF2,
      hash: "SHA-256",
    },
    chaveBase,
    TAMANHO_HASH_BITS,
  );
  return new Uint8Array(bits);
}

/** Gera hash PBKDF2-SHA256 com salt aleatório no formato saltHex:hashHex. */
export async function hashSenha(senha: string): Promise<string> {
  const salt = new Uint8Array(new ArrayBuffer(TAMANHO_SALT_BYTES));
  crypto.getRandomValues(salt);
  const hash = await derivarPbkdf2(senha, salt);
  return `${bytesParaHex(salt)}:${bytesParaHex(hash)}`;
}

/** Verifica uma senha em texto plano contra o hash armazenado. */
export async function verificarSenha(
  senha: string,
  hashArmazenado: string,
): Promise<boolean> {
  const partes = hashArmazenado.split(":");
  if (partes.length !== 2) {
    return false;
  }
  const [saltHex, hashHex] = partes;
  try {
    const salt = hexParaBytes(saltHex);
    const hashEsperado = hexParaBytes(hashHex);
    const hashCalculado = await derivarPbkdf2(senha, salt);
    return compararTempoConstante(hashCalculado, hashEsperado);
  } catch {
    return false;
  }
}

/** Gera um token opaco aleatório de 32 bytes em hexadecimal. */
export function gerarTokenSessao(): string {
  const bytes = new Uint8Array(TAMANHO_TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  return bytesParaHex(bytes);
}
