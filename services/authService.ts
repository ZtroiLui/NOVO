import type {
  SessaoRepository,
  UsuarioRepository,
} from "../domain/repositorios.ts";
import { type Sessao, sessaoEstaValida } from "../domain/sessao.ts";
import {
  ehOrganizador,
  MAX_BYTES_FOTO_PERFIL,
  type Membro,
  type Organizador,
  podePromoverUsuarios,
  type Usuario,
  validarEmailInstitucional,
  validarNome,
  validarSenha,
} from "../domain/usuario.ts";
import {
  gerarTokenSessao,
  hashSenha,
  verificarSenha,
} from "../infra/crypto/senha.ts";

const DURACAO_SESSAO_PADRAO_MS = 7 * 24 * 60 * 60 * 1000;
const PREFIXO_JPEG_DATA_URL = "data:image/jpeg;base64,";
const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

/** Valida e converte uma foto de perfil em Data URL JPEG para bytes. */
function decodificarFotoPerfilJpeg(valor: string): Uint8Array {
  if (!valor.startsWith(PREFIXO_JPEG_DATA_URL)) {
    throw new Error("Envie a foto de perfil no formato JPEG");
  }

  const base64 = valor.slice(PREFIXO_JPEG_DATA_URL.length);
  if (!base64 || base64.length % 4 !== 0 || !BASE64_REGEX.test(base64)) {
    throw new Error("Foto de perfil JPEG inválida");
  }

  let binaria: string;
  try {
    binaria = atob(base64);
  } catch {
    throw new Error("Foto de perfil JPEG inválida");
  }

  if (binaria.length === 0 || binaria.length > MAX_BYTES_FOTO_PERFIL) {
    throw new Error("A foto de perfil deve ter até 120 KB");
  }

  const bytes = new Uint8Array(binaria.length);
  for (let i = 0; i < binaria.length; i++) {
    bytes[i] = binaria.charCodeAt(i);
  }

  // Confere a assinatura SOI de arquivos JPEG (FF D8 FF).
  if (
    bytes.length < 4 ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff
  ) {
    throw new Error("Foto de perfil JPEG inválida");
  }

  return bytes;
}

export interface AtualizarPerfilUsuarioInput {
  readonly nome?: string;
  readonly fotoPerfil?: string | null;
}

export interface CadastroInput {
  readonly nome: string;
  readonly email: string;
  readonly senha: string;
}

export interface LoginInput {
  readonly email: string;
  readonly senha: string;
}

export interface ResultadoLogin {
  readonly token: string;
  readonly usuario: Usuario;
}

export interface AuthServiceDeps {
  readonly usuarioRepo: UsuarioRepository;
  readonly sessaoRepo: SessaoRepository;
  readonly duracaoSessaoMs?: number;
}

export interface AuthService {
  cadastrarMembro(input: CadastroInput): Promise<Membro>;
  login(input: LoginInput): Promise<ResultadoLogin>;
  logout(token: string): Promise<void>;
  obterUsuarioAutenticado(token: string, agora?: Date): Promise<Usuario>;
  promoverParaOrganizador(
    tokenAtor: string,
    emailAlvo: string,
  ): Promise<Organizador>;
  atualizarPerfil(
    token: string,
    input: AtualizarPerfilUsuarioInput,
  ): Promise<Usuario>;
  obterFotoPerfil(userId: number): Promise<Uint8Array | null>;
  garantirOrganizadorInicial(input: CadastroInput): Promise<Organizador>;
}

/** Cria o serviço de autenticação e gestão de papéis via composição. */
export function criarAuthService(deps: AuthServiceDeps): AuthService {
  const duracaoSessaoMs = deps.duracaoSessaoMs ?? DURACAO_SESSAO_PADRAO_MS;

  async function exigirUsuarioAutenticado(
    token: string,
    agora: Date = new Date(),
  ): Promise<Usuario> {
    const tokenLimpo = token.trim();
    if (!tokenLimpo) {
      throw new Error("Token de sessão não informado");
    }

    const sessao = await deps.sessaoRepo.buscarPorToken(tokenLimpo);
    if (!sessao || !sessaoEstaValida(sessao, agora)) {
      throw new Error("Sessão inválida ou expirada");
    }

    const usuario = await deps.usuarioRepo.buscarPorId(sessao.userId);
    if (!usuario) {
      throw new Error("Usuário da sessão não encontrado");
    }
    return usuario;
  }

  return {
    async cadastrarMembro(input: CadastroInput): Promise<Membro> {
      const nome = validarNome(input.nome);
      const email = validarEmailInstitucional(input.email);
      validarSenha(input.senha);

      const existente = await deps.usuarioRepo.buscarPorEmail(email);
      if (existente) {
        throw new Error("Já existe um usuário cadastrado com este e-mail");
      }

      const senhaHash = await hashSenha(input.senha);
      const criado = await deps.usuarioRepo.criar({
        nome,
        email,
        senhaHash,
        papel: "membro",
        criadoEm: new Date(),
      });

      if (criado.papel !== "membro") {
        throw new Error("Cadastro público deve criar apenas membro");
      }
      return criado;
    },

    async login(input: LoginInput): Promise<ResultadoLogin> {
      const email = validarEmailInstitucional(input.email);
      const registro = await deps.usuarioRepo.buscarPorEmail(email);

      if (!registro) {
        throw new Error("E-mail ou senha inválidos");
      }

      const senhaValida = await verificarSenha(
        input.senha,
        registro.senhaHash,
      );
      if (!senhaValida) {
        throw new Error("E-mail ou senha inválidos");
      }

      const agora = new Date();
      const sessao: Sessao = {
        token: gerarTokenSessao(),
        userId: registro.usuario.id,
        criadaEm: agora,
        expiraEm: new Date(agora.getTime() + duracaoSessaoMs),
        revogadaEm: null,
      };
      await deps.sessaoRepo.criar(sessao);

      return {
        token: sessao.token,
        usuario: registro.usuario,
      };
    },

    async logout(token: string): Promise<void> {
      const tokenLimpo = token.trim();
      if (!tokenLimpo) {
        return;
      }
      await deps.sessaoRepo.revogarPorToken(tokenLimpo, new Date());
    },

    async obterUsuarioAutenticado(
      token: string,
      agora: Date = new Date(),
    ): Promise<Usuario> {
      return await exigirUsuarioAutenticado(token, agora);
    },

    async promoverParaOrganizador(
      tokenAtor: string,
      emailAlvo: string,
    ): Promise<Organizador> {
      const ator = await exigirUsuarioAutenticado(tokenAtor);
      if (!podePromoverUsuarios(ator)) {
        throw new Error("Apenas organizadores podem promover usuários");
      }

      const email = validarEmailInstitucional(emailAlvo);
      const registroAlvo = await deps.usuarioRepo.buscarPorEmail(email);
      if (!registroAlvo) {
        throw new Error("Usuário alvo não encontrado");
      }

      if (ehOrganizador(registroAlvo.usuario)) {
        return registroAlvo.usuario;
      }

      const atualizado = await deps.usuarioRepo.atualizarPapel(
        registroAlvo.usuario.id,
        "organizador",
      );
      if (!ehOrganizador(atualizado)) {
        throw new Error("Falha ao promover usuário para organizador");
      }
      return atualizado;
    },

    async atualizarPerfil(
      token: string,
      input: AtualizarPerfilUsuarioInput,
    ): Promise<Usuario> {
      const usuario = await exigirUsuarioAutenticado(token);

      const nomeValidado = input.nome !== undefined
        ? validarNome(input.nome)
        : undefined;

      let fotoBytes: Uint8Array | null | undefined;
      let fotoAtualizadaEm: Date | null | undefined;

      if (input.fotoPerfil === null) {
        fotoBytes = null;
        fotoAtualizadaEm = null;
      } else if (input.fotoPerfil !== undefined) {
        fotoBytes = decodificarFotoPerfilJpeg(input.fotoPerfil);
        fotoAtualizadaEm = new Date();
      }

      if (nomeValidado === undefined && fotoBytes === undefined) {
        throw new Error("Informe um nome ou uma foto de perfil para atualizar");
      }

      return await deps.usuarioRepo.atualizarPerfil(usuario.id, {
        nome: nomeValidado,
        fotoPerfil: fotoBytes,
        fotoPerfilAtualizadaEm: fotoAtualizadaEm,
      });
    },

    async obterFotoPerfil(userId: number): Promise<Uint8Array | null> {
      return await deps.usuarioRepo.buscarFotoPerfil(userId);
    },

    async garantirOrganizadorInicial(
      input: CadastroInput,
    ): Promise<Organizador> {
      const nome = validarNome(input.nome);
      const email = validarEmailInstitucional(input.email);
      validarSenha(input.senha);

      const existente = await deps.usuarioRepo.buscarPorEmail(email);
      if (!existente) {
        const senhaHash = await hashSenha(input.senha);
        const criado = await deps.usuarioRepo.criar({
          nome,
          email,
          senhaHash,
          papel: "organizador",
          criadoEm: new Date(),
        });
        if (!ehOrganizador(criado)) {
          throw new Error("Falha ao criar organizador inicial");
        }
        return criado;
      }

      if (ehOrganizador(existente.usuario)) {
        return existente.usuario;
      }

      const promovido = await deps.usuarioRepo.atualizarPapel(
        existente.usuario.id,
        "organizador",
      );
      if (!ehOrganizador(promovido)) {
        throw new Error("Falha ao garantir organizador inicial");
      }
      return promovido;
    },
  };
}
