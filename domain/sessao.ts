export interface Sessao {
  readonly token: string;
  readonly userId: number;
  readonly criadaEm: Date;
  readonly expiraEm: Date;
  readonly revogadaEm: Date | null;
}

/** Verifica se a sessão não foi revogada e ainda não expirou. */
export function sessaoEstaValida(
  sessao: Sessao,
  agora: Date = new Date(),
): boolean {
  if (sessao.revogadaEm !== null) {
    return false;
  }
  return sessao.expiraEm.getTime() > agora.getTime();
}
