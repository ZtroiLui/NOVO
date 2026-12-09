import type { JornalRepository } from "../domain/jornal.ts";
import type {
  UsuarioRepository,
  VotacaoRepository,
} from "../domain/repositorios.ts";
import {
  type ParticipanteTicket,
  SessaoPresencial,
  Ticket,
  type TicketRepository,
} from "../domain/ticket.ts";
import { Usuario } from "../domain/usuario.ts";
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

/** Serviço de tickets e sessões presenciais. */
export class TicketService {
  private readonly authService: AuthService;
  private readonly usuarioRepo: UsuarioRepository;
  private readonly votacaoRepo: VotacaoRepository;
  private readonly ticketRepo: TicketRepository;
  private readonly jornalRepo?: JornalRepository;

  constructor(deps: TicketServiceDeps) {
    this.authService = deps.authService;
    this.usuarioRepo = deps.usuarioRepo;
    this.votacaoRepo = deps.votacaoRepo;
    this.ticketRepo = deps.ticketRepo;
    this.jornalRepo = deps.jornalRepo;
  }

  private gerarSufixoAleatorio(tamanho: number): string {
    const bytes = new Uint8Array(tamanho);
    crypto.getRandomValues(bytes);
    let out = "";
    for (let i = 0; i < tamanho; i++) {
      out += ALFABETO_CODIGO[bytes[i] % ALFABETO_CODIGO.length];
    }
    return out;
  }

  private gerarCodigoTicket(votacaoId: number, userId: number): string {
    return `FLM-${votacaoId}-${userId}-${this.gerarSufixoAleatorio(4)}`;
  }

  private gerarCodigoSessao(votacaoId: number): string {
    return `CINE-${votacaoId}-${this.gerarSufixoAleatorio(4)}`;
  }

  private async exigirAutenticado(token: string): Promise<Usuario> {
    try {
      return await this.authService.obterUsuarioAutenticado(token);
    } catch (erro) {
      throw new ErroTicket(
        401,
        erro instanceof Error ? erro.message : "Sessão inválida ou expirada",
      );
    }
  }

  private async exigirOrganizador(token: string): Promise<Usuario> {
    const usuario = await this.exigirAutenticado(token);
    if (!usuario.podeGerenciarSessoesPresenciais()) {
      throw new ErroTicket(
        403,
        "Apenas organizadores podem gerenciar sessões presenciais",
      );
    }
    return usuario;
  }

  private async validarVotacaoElegivel(votacaoId: number) {
    const votacao = await this.votacaoRepo.buscarPorId(votacaoId);
    if (!votacao) {
      throw new ErroTicket(404, "Votação não encontrada");
    }
    try {
      const { vencedor } = SessaoPresencial.exigirVotacaoComVencedor(votacao);
      return { votacao, votacaoId, vencedor };
    } catch (erro) {
      throw new ErroTicket(
        409,
        erro instanceof Error ? erro.message : "Votação inelegível para sessão",
      );
    }
  }

  private async emitirParaUsuario(
    userId: number,
    votacao: VotacaoSemanal,
    votacaoId: number,
    tmdbId: number,
    mensagemDuplicado: string,
  ): Promise<Ticket> {
    const existente = await this.ticketRepo.buscarTicketDoUsuarioNaVotacao(
      userId,
      votacaoId,
    );
    if (existente) {
      throw new ErroTicket(409, mensagemDuplicado);
    }

    const ticketsAnteriores = await this.ticketRepo.listarTicketsPorUsuario(
      userId,
    );
    const atividadeJornal = this.jornalRepo
      ? await this.jornalRepo.obterResumoAtividadeUsuario(userId, tmdbId)
      : { totalPublicacoes: 0, mencionouFilme: false };

    const selo = Ticket.calcularSelo({
      indicouVencedor: votacao.usuarioIndicouFilme(userId, tmdbId),
      votouNoVencedor: votacao.usuarioVotouNoFilme(userId, tmdbId),
      totalTicketsAnteriores: ticketsAnteriores.length,
      mencionouFilmeNoJornal: atividadeJornal.mencionouFilme,
      totalPublicacoesJornal: atividadeJornal.totalPublicacoes,
    });

    return await this.ticketRepo.emitirTicket({
      userId,
      votacaoId,
      tmdbId,
      codigoTicket: this.gerarCodigoTicket(votacaoId, userId),
      selo,
      obtidoEm: new Date(),
    });
  }

  async abrirSessaoPresencial(
    token: string,
    votacaoId: number,
    codigoOpcional?: string,
  ): Promise<SessaoPresencial> {
    await this.exigirOrganizador(token);
    const { vencedor } = await this.validarVotacaoElegivel(votacaoId);

    let codigoAcesso: string;
    if (codigoOpcional !== undefined && codigoOpcional.trim() !== "") {
      try {
        codigoAcesso = SessaoPresencial.validarCodigoAcesso(codigoOpcional);
      } catch (erro) {
        throw new ErroTicket(
          400,
          erro instanceof Error ? erro.message : "Código inválido",
        );
      }
    } else {
      codigoAcesso = this.gerarCodigoSessao(votacaoId);
    }

    const conflito = await this.ticketRepo.buscarSessaoPorCodigo(codigoAcesso);
    if (conflito && conflito.votacaoId !== votacaoId) {
      throw new ErroTicket(
        409,
        "Já existe outra sessão presencial utilizando este código",
      );
    }

    return await this.ticketRepo.salvarSessaoPresencial({
      votacaoId,
      tmdbId: vencedor.id,
      codigoAcesso,
      ativa: true,
      criadaEm: new Date(),
    });
  }

  async alterarStatusSessao(
    token: string,
    votacaoId: number,
    ativa: boolean,
  ): Promise<SessaoPresencial> {
    await this.exigirOrganizador(token);
    const sessao = await this.ticketRepo.buscarSessaoPorVotacao(votacaoId);
    if (!sessao) {
      throw new ErroTicket(404, "Sessão presencial não encontrada");
    }
    return await this.ticketRepo.atualizarStatusSessao(votacaoId, ativa);
  }

  async obterDetalhesSessaoOrganizador(
    token: string,
    votacaoId: number,
  ): Promise<DetalhesSessaoPresencial> {
    await this.exigirOrganizador(token);
    await this.validarVotacaoElegivel(votacaoId);
    const [sessao, participantes] = await Promise.all([
      this.ticketRepo.buscarSessaoPorVotacao(votacaoId),
      this.ticketRepo.listarParticipantesDaVotacao(votacaoId),
    ]);
    return { sessao, participantes };
  }

  async registrarPresenca(
    token: string,
    votacaoId: number,
    emailParticipante: string,
  ): Promise<Ticket> {
    await this.exigirOrganizador(token);
    const { votacao, vencedor } = await this.validarVotacaoElegivel(votacaoId);

    let email: string;
    try {
      email = Usuario.validarEmailInstitucional(emailParticipante);
    } catch (erro) {
      throw new ErroTicket(
        400,
        erro instanceof Error ? erro.message : "E-mail inválido",
      );
    }

    const registro = await this.usuarioRepo.buscarPorEmail(email);
    if (!registro) {
      throw new ErroTicket(404, "Usuário não encontrado");
    }

    return await this.emitirParaUsuario(
      registro.usuario.id,
      votacao,
      votacaoId,
      vencedor.id,
      "Este participante já possui ticket para esta sessão presencial",
    );
  }

  async resgatarTicketPorCodigo(
    token: string,
    codigo: string,
  ): Promise<Ticket> {
    const usuario = await this.exigirAutenticado(token);

    let codigoLimpo: string;
    try {
      codigoLimpo = SessaoPresencial.validarCodigoAcesso(codigo);
    } catch (erro) {
      throw new ErroTicket(
        400,
        erro instanceof Error ? erro.message : "Código da sessão inválido",
      );
    }

    const sessao = await this.ticketRepo.buscarSessaoPorCodigo(codigoLimpo);
    if (!sessao) {
      throw new ErroTicket(404, "Código de sessão presencial inválido");
    }
    if (!sessao.ativa) {
      throw new ErroTicket(
        409,
        "O check-in desta sessão presencial já foi encerrado",
      );
    }

    const { votacao, vencedor } = await this.validarVotacaoElegivel(
      sessao.votacaoId,
    );
    return await this.emitirParaUsuario(
      usuario.id,
      votacao,
      sessao.votacaoId,
      vencedor.id,
      "Você já possui o ticket desta sessão presencial",
    );
  }

  async listarTicketsDoUsuario(userId: number): Promise<Ticket[]> {
    const usuario = await this.usuarioRepo.buscarPorId(userId);
    if (!usuario) {
      throw new ErroTicket(404, "Usuário não encontrado");
    }
    return await this.ticketRepo.listarTicketsPorUsuario(userId);
  }
}
