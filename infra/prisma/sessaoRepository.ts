import type { PrismaClient } from "@prisma/client";
import type { SessaoRepository } from "../../domain/repositorios.ts";
import { Sessao } from "../../domain/sessao.ts";

/** Repositório Prisma de sessões. */
export class PrismaSessaoRepository implements SessaoRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async criar(sessao: Sessao): Promise<void> {
    await this.prisma.sessao.create({
      data: {
        token: sessao.token,
        userId: sessao.userId,
        criadaEm: sessao.criadaEm,
        expiraEm: sessao.expiraEm,
        revogadaEm: sessao.revogadaEm,
      },
    });
  }

  async buscarPorToken(token: string): Promise<Sessao | null> {
    const row = await this.prisma.sessao.findUnique({ where: { token } });
    if (!row) return null;
    return new Sessao({
      token: row.token,
      userId: row.userId,
      criadaEm: row.criadaEm,
      expiraEm: row.expiraEm,
      revogadaEm: row.revogadaEm,
    });
  }

  async revogarPorToken(token: string, revogadaEm: Date): Promise<void> {
    await this.prisma.sessao.updateMany({
      where: { token, revogadaEm: null },
      data: { revogadaEm },
    });
  }
}
