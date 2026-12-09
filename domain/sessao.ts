export interface DadosSessao {
  readonly token: string;
  readonly userId: number;
  readonly criadaEm: Date;
  readonly expiraEm: Date;
  readonly revogadaEm: Date | null;
}

export class Sessao {
  public readonly token: string;
  public readonly userId: number;
  public readonly criadaEm: Date;
  public readonly expiraEm: Date;
  public readonly revogadaEm: Date | null;

  constructor(dados: DadosSessao) {
    this.token = dados.token;
    this.userId = dados.userId;
    this.criadaEm = dados.criadaEm;
    this.expiraEm = dados.expiraEm;
    this.revogadaEm = dados.revogadaEm;
  }

  /** Verifica se a sessão não foi revogada e ainda não expirou. */
  estaValida(agora: Date = new Date()): boolean {
    if (this.revogadaEm !== null) {
      return false;
    }
    return this.expiraEm.getTime() > agora.getTime();
  }
}
