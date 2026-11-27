import type {
  SessaoRepository,
  UsuarioRepository,
} from "../domain/repositorios.ts";
import { type Sessao, sessaoEstaValida } from "../domain/sessao.ts";
import {
  ehOrganizador,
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
  logout(token: string): void;
  obterUsuarioAutenticado(token: string, agora?: Date): Usuario;
  promoverParaOrganizador(tokenAtor: string, emailAlvo: string): Organizador;
  garantirOrganizadorInicial(input: CadastroInput): Promise<Organizador>;
}

/** Cria o serviço de autenticação e gestão de papéis via composição. */
export function criarAuthService(deps: AuthServiceDeps): AuthService {
  const duracaoSessaoMs = deps.duracaoSessaoMs ?? DURACAO_SESSAO_PADRAO_MS;

  function exigirUsuarioAutenticado(
    token: string,
    agora: Date = new Date(),
  ): Usuario {
    const tokenLimpo = token.trim();
    if (!tokenLimpo) {
      throw new Error("Token de sessão não informado");
    }

    const sessao = deps.sessaoRepo.buscarPorToken(tokenLimpo);
    if (!sessao || !sessaoEstaValida(sessao, agora)) {
      throw new Error("Sessão inválida ou expirada");
    }

    const usuario = deps.usuarioRepo.buscarPorId(sessao.userId);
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

      const existente = deps.usuarioRepo.buscarPorEmail(email);
      if (existente) {
        throw new Error("Já existe um usuário cadastrado com este e-mail");
      }

      const senhaHash = await hashSenha(input.senha);
      const criado = deps.usuarioRepo.criar({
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
      const registro = deps.usuarioRepo.buscarPorEmail(email);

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
      deps.sessaoRepo.criar(sessao);

      return {
        token: sessao.token,
        usuario: registro.usuario,
      };
    },

    logout(token: string): void {
      const tokenLimpo = token.trim();
      if (!tokenLimpo) {
        return;
      }
      deps.sessaoRepo.revogarPorToken(tokenLimpo, new Date());
    },

    obterUsuarioAutenticado(token: string, agora: Date = new Date()): Usuario {
      return exigirUsuarioAutenticado(token, agora);
    },

    promoverParaOrganizador(
      tokenAtor: string,
      emailAlvo: string,
    ): Organizador {
      const ator = exigirUsuarioAutenticado(tokenAtor);
      if (!podePromoverUsuarios(ator)) {
        throw new Error("Apenas organizadores podem promover usuários");
      }

      const email = validarEmailInstitucional(emailAlvo);
      const registroAlvo = deps.usuarioRepo.buscarPorEmail(email);
      if (!registroAlvo) {
        throw new Error("Usuário alvo não encontrado");
      }

      if (ehOrganizador(registroAlvo.usuario)) {
        return registroAlvo.usuario;
      }

      const atualizado = deps.usuarioRepo.atualizarPapel(
        registroAlvo.usuario.id,
        "organizador",
      );
      if (!ehOrganizador(atualizado)) {
        throw new Error("Falha ao promover usuário para organizador");
      }
      return atualizado;
    },

    async garantirOrganizadorInicial(
      input: CadastroInput,
    ): Promise<Organizador> {
      const nome = validarNome(input.nome);
      const email = validarEmailInstitucional(input.email);
      validarSenha(input.senha);

      const existente = deps.usuarioRepo.buscarPorEmail(email);
      if (!existente) {
        const senhaHash = await hashSenha(input.senha);
        const criado = deps.usuarioRepo.criar({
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

      const promovido = deps.usuarioRepo.atualizarPapel(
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
