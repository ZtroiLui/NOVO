import type { JornalRepository } from "../domain/jornal.ts";
import type { UsuarioRepository, VotacaoRepository } from "../domain/repositorios.ts";
import {
  calcularSeloTicket,
  exigirVotacaoComVencedor,
  type ParticipanteTicket,
  podeGerenciarSessoesPresenciais,
  type SessaoPresencial,
  type Ticket,
  type TicketRepository,
  validarCodigoAcessoSessao,
} from "../domain/ticket.ts";
import { type Usuario, validarEmailInstitucional } from "../domain/usuario.ts";
import type { VotacaoSemanal } from "../domain/votacaoSemanal.ts";
import type { AuthService } from "./authService.ts";

const ALFABETO_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class ErroTicket extends Error {
  readonly status: number;

  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.name = "ErroTicket";
    this.status = status;
  }
}

export interface TicketServiceDeps {
  readonly authService: AuthService;
  readonly usuarioRepo: UsuarioRepository;
  readonly votacaoRepo: VotacaoRepository;
  readonly ticketRepo: TicketRepository;
  readonly jornalRepo?: JornalRepository;
}

export interface DetalhesSessaoPresencial {
  readonly sessao: SessaoPresencial | null;
  readonly participantes: ParticipanteTicket[];
}

export interface TicketService {
  abrirSessaoPresencial(
    token: string,
    votacaoId: number,
    codigoOpcional?: string,
  ): Promise<SessaoPresencial>;
  alterarStatusSessao(
    token: string,
    votacaoId: number,
    ativa: boolean,
  ): Promise<SessaoPresencial>;
  obterDetalhesSessaoOrganizador(
    token: string,
    votacaoId: number,
  ): Promise<DetalhesSessaoPresencial>;
  registrarPresenca(
    token: string,
    votacaoId: number,
    emailParticipante: string,
  ): Promise<Ticket>;
  resgatarTicketPorCodigo(token: string, codigo: string): Promise<Ticket>;
  listarTicketsDoUsuario(userId: number): Promise<Ticket[]>;
}

function gerarSufixoAleatorio(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < tamanho; i++) {
    out += ALFABETO_CODIGO[bytes[i] % ALFABETO_CODIGO.length];
  }
  return out;
}

function gerarCodigoTicket(votacaoId: number, userId: number): string {
  return `FLM-${votacaoId}-${userId}-${gerarSufixoAleatorio(4)}`;
}

function gerarCodigoSessao(votacaoId: number): string {
  return `CINE-${votacaoId}-${gerarSufixoAleatorio(4)}`;
}

/** Cria o serviço de tickets e sessões presenciais via composição. */
export function criarTicketService(deps: TicketServiceDeps): TicketService {
  async function exigirAutenticado(token: string): Promise<Usuario> {
    try {
      return await deps.authService.obterUsuarioAutenticado(token);
    } catch (erro) {
      throw new ErroTicket(
        401,
        erro instanceof Error ? erro.message : "Sessão inválida ou expirada",
      );
    }
  }

  async function exigirOrganizador(token: string): Promise<Usuario> {
    const usuario = await exigirAutenticado(token);
    if (!podeGerenciarSessoesPresenciais(usuario)) {
      throw new ErroTicket(
        403,
        "Apenas organizadores podem gerenciar sessões presenciais",
      );
    }
    return usuario;
  }

  async function validarVotacaoElegivel(votacaoId: number) {
    const votacao = await deps.votacaoRepo.buscarPorId(votacaoId);
    if (!votacao) {
      throw new ErroTicket(404, "Votação não encontrada");
    }
    try {
      const { vencedor } = exigirVotacaoComVencedor(votacao);
      return { votacao, votacaoId, vencedor };
    } catch (erro) {
      throw new ErroTicket(
        409,
        erro instanceof Error ? erro.message : "Votação inelegível para sessão",
      );
    }
  }

  async function emitirParaUsuario(
    userId: number,
    votacao: VotacaoSemanal,
    votacaoId: number,
    tmdbId: number,
    mensagemDuplicado: string,
  ): Promise<Ticket> {
    const existente = await deps.ticketRepo.buscarTicketDoUsuarioNaVotacao(
      userId,
      votacaoId,
    );
    if (existente) {
      throw new ErroTicket(409, mensagemDuplicado);
    }

    const ticketsAnteriores = await deps.ticketRepo.listarTicketsPorUsuario(
      userId,
    );
    const atividadeJornal = deps.jornalRepo
      ? await deps.jornalRepo.obterResumoAtividadeUsuario(userId, tmdbId)
      : { totalPublicacoes: 0, mencionouFilme: false };

    const selo = calcularSeloTicket({
      indicouVencedor: votacao.usuarioIndicouFilme(userId, tmdbId),
      votouNoVencedor: votacao.usuarioVotouNoFilme(userId, tmdbId),
      totalTicketsAnteriores: ticketsAnteriores.length,
      mencionouFilmeNoJornal: atividadeJornal.mencionouFilme,
      totalPublicacoesJornal: atividadeJornal.totalPublicacoes,
    });

    return await deps.ticketRepo.emitirTicket({
      userId,
      votacaoId,
      tmdbId,
      codigoTicket: gerarCodigoTicket(votacaoId, userId),
      selo,
      obtidoEm: new Date(),
    });
  }

  return {
    async abrirSessaoPresencial(
      token: string,
      votacaoId: number,
      codigoOpcional?: string,
    ): Promise<SessaoPresencial> {
      await exigirOrganizador(token);
      const { vencedor } = await validarVotacaoElegivel(votacaoId);

      let codigoAcesso: string;
      if (codigoOpcional !== undefined && codigoOpcional.trim() !== "") {
        try {
          codigoAcesso = validarCodigoAcessoSessao(codigoOpcional);
        } catch (erro) {
          throw new ErroTicket(
            400,
            erro instanceof Error ? erro.message : "Código inválido",
          );
        }
      } else {
        codigoAcesso = gerarCodigoSessao(votacaoId);
      }

      const conflito = await deps.ticketRepo.buscarSessaoPorCodigo(codigoAcesso);
      if (conflito && conflito.votacaoId !== votacaoId) {
        throw new ErroTicket(
          409,
          "Já existe outra sessão presencial utilizando este código",
        );
      }

      return await deps.ticketRepo.salvarSessaoPresencial({
        votacaoId,
        tmdbId: vencedor.id,
        codigoAcesso,
        ativa: true,
        criadaEm: new Date(),
      });
    },

    async alterarStatusSessao(
      token: string,
      votacaoId: number,
      ativa: boolean,
    ): Promise<SessaoPresencial> {
      await exigirOrganizador(token);
      const sessao = await deps.ticketRepo.buscarSessaoPorVotacao(votacaoId);
      if (!sessao) {
        throw new ErroTicket(404, "Sessão presencial não encontrada");
      }
      return await deps.ticketRepo.atualizarStatusSessao(votacaoId, ativa);
    },

    async obterDetalhesSessaoOrganizador(
      token: string,
      votacaoId: number,
    ): Promise<DetalhesSessaoPresencial> {
      await exigirOrganizador(token);
      await validarVotacaoElegivel(votacaoId);
      const [sessao, participantes] = await Promise.all([
        deps.ticketRepo.buscarSessaoPorVotacao(votacaoId),
        deps.ticketRepo.listarParticipantesDaVotacao(votacaoId),
      ]);
      return { sessao, participantes };
    },

    async registrarPresenca(
      token: string,
      votacaoId: number,
      emailParticipante: string,
    ): Promise<Ticket> {
      await exigirOrganizador(token);
      const { votacao, vencedor } = await validarVotacaoElegivel(votacaoId);

      let email: string;
      try {
        email = validarEmailInstitucional(emailParticipante);
      } catch (erro) {
        throw new ErroTicket(
          400,
          erro instanceof Error ? erro.message : "E-mail inválido",
        );
      }

      const registro = await deps.usuarioRepo.buscarPorEmail(email);
      if (!registro) {
        throw new ErroTicket(404, "Usuário não encontrado");
      }

      return await emitirParaUsuario(
        registro.usuario.id,
        votacao,
        votacaoId,
        vencedor.id,
        "Este participante já possui ticket para esta sessão presencial",
      );
    },

    async resgatarTicketPorCodigo(
      token: string,
      codigo: string,
    ): Promise<Ticket> {
      const usuario = await exigirAutenticado(token);

      let codigoLimpo: string;
      try {
        codigoLimpo = validarCodigoAcessoSessao(codigo);
      } catch (erro) {
        throw new ErroTicket(
          400,
          erro instanceof Error ? erro.message : "Código da sessão inválido",
        );
      }

      const sessao = await deps.ticketRepo.buscarSessaoPorCodigo(codigoLimpo);
      if (!sessao) {
        throw new ErroTicket(404, "Código de sessão presencial inválido");
      }
      if (!sessao.ativa) {
        throw new ErroTicket(
          409,
          "O check-in desta sessão presencial já foi encerrado",
        );
      }

      const { votacao, vencedor } = await validarVotacaoElegivel(
        sessao.votacaoId,
      );
      return await emitirParaUsuario(
        usuario.id,
        votacao,
        sessao.votacaoId,
        vencedor.id,
        "Você já possui o ticket desta sessão presencial",
      );
    },

    async listarTicketsDoUsuario(userId: number): Promise<Ticket[]> {
      const usuario = await deps.usuarioRepo.buscarPorId(userId);
      if (!usuario) {
        throw new ErroTicket(404, "Usuário não encontrado");
      }
      return await deps.ticketRepo.listarTicketsPorUsuario(userId);
    },
  };
}
