import type { PrismaClient } from "@prisma/client";
import type { SessaoRepository } from "../../domain/repositorios.ts";
import type { Sessao } from "../../domain/sessao.ts";

export function criarPrismaSessaoRepository(
  prisma: PrismaClient,
): SessaoRepository {
  return {
    async criar(sessao: Sessao): Promise<void> {
      await prisma.sessao.create({
        data: {
          token: sessao.token,
          userId: sessao.userId,
          criadaEm: sessao.criadaEm,
          expiraEm: sessao.expiraEm,
          revogadaEm: sessao.revogadaEm,
        },
      });
    },

    async buscarPorToken(token: string): Promise<Sessao | null> {
      const row = await prisma.sessao.findUnique({ where: { token } });
      if (!row) return null;
      return {
        token: row.token,
        userId: row.userId,
        criadaEm: row.criadaEm,
        expiraEm: row.expiraEm,
        revogadaEm: row.revogadaEm,
      };
    },

    async revogarPorToken(token: string, revogadaEm: Date): Promise<void> {
      await prisma.sessao.updateMany({
        where: { token, revogadaEm: null },
        data: { revogadaEm },
      });
    },
  };
}
