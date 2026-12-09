import type { PrismaClient } from "@prisma/client";
import type { TmdbMovie } from "../../domain/filme.ts";
import type { VotacaoRepository } from "../../domain/repositorios.ts";
import {
  IndicacaoFilme,
  type StatusVotacao,
  VotacaoSemanal,
  Voto,
} from "../../domain/votacaoSemanal.ts";

function lerStatus(valor: string): StatusVotacao {
  if (valor === "INDICACAO" || valor === "VOTACAO" || valor === "ENCERRADA") {
    return valor;
  }
  throw new Error(`Status de votação inválido no banco: ${valor}`);
}

export function criarPrismaVotacaoRepository(
  prisma: PrismaClient,
): VotacaoRepository {
  async function montarVotacao(votacaoId: number): Promise<VotacaoSemanal | null> {
    const row = await prisma.votacao.findUnique({
      where: { id: votacaoId },
      include: {
        indicacoes: { include: { filme: true } },
        votos: { include: { filme: true } },
      },
    });
    if (!row) return null;

    const votacao = new VotacaoSemanal(row.id, row.nSelecionados);
    const indicados: IndicacaoFilme[] = [];
    const selecionados: TmdbMovie[] = [];

    for (const ind of row.indicacoes) {
      const filme: TmdbMovie = {
        id: ind.filme.tmdbId,
        title: ind.filme.titulo,
        poster_path: ind.filme.poster,
      };
      indicados.push(new IndicacaoFilme(ind.userId, filme));
      if (ind.selecionado) {
        selecionados.push(filme);
      }
    }

    const votos = row.votos.map(
      (v) =>
        new Voto(
          v.userId,
          {
            id: v.filme.tmdbId,
            title: v.filme.titulo,
            poster_path: v.filme.poster,
          },
          v.justificativa,
        ),
    );

    votacao.restaurarEstado(lerStatus(row.status), indicados, selecionados, votos);
    return votacao;
  }

  return {
    async criar(nSelecionados: number, criadaEm: Date): Promise<VotacaoSemanal> {
      const row = await prisma.votacao.create({
        data: {
          status: "INDICACAO",
          nSelecionados,
          criadaEm,
        },
      });
      return new VotacaoSemanal(row.id, nSelecionados);
    },

    async buscarAtual(): Promise<VotacaoSemanal | null> {
      const ultima = await prisma.votacao.findFirst({
        orderBy: { id: "desc" },
        select: { id: true },
      });
      if (!ultima) return null;
      return await montarVotacao(ultima.id);
    },

    async buscarPorId(votacaoId: number): Promise<VotacaoSemanal | null> {
      return await montarVotacao(votacaoId);
    },

    async listarHistorico(): Promise<VotacaoSemanal[]> {
      const todas = await prisma.votacao.findMany({
        orderBy: { id: "desc" },
        select: { id: true },
      });
      const resultado: VotacaoSemanal[] = [];
      for (const item of todas) {
        const votacao = await montarVotacao(item.id);
        if (votacao) resultado.push(votacao);
      }
      return resultado;
    },

    async registrarIndicacao(
      votacaoId: number,
      indicacao: IndicacaoFilme,
    ): Promise<void> {
      await prisma.votacaoIndicacao.create({
        data: {
          votacaoId,
          userId: indicacao.userId,
          tmdbId: indicacao.filme.id,
          selecionado: false,
        },
      });
    },

    async salvarSorteio(
      votacaoId: number,
      idsSelecionados: readonly number[],
    ): Promise<void> {
      await prisma.$transaction([
        prisma.votacaoIndicacao.updateMany({
          where: {
            votacaoId,
            tmdbId: { in: [...idsSelecionados] },
          },
          data: { selecionado: true },
        }),
        prisma.votacao.update({
          where: { id: votacaoId },
          data: { status: "VOTACAO" },
        }),
      ]);
    },

    async registrarVoto(votacaoId: number, voto: Voto): Promise<void> {
      await prisma.votacaoVoto.create({
        data: {
          votacaoId,
          userId: voto.userId,
          tmdbId: voto.filme.id,
          justificativa: voto.justificativa,
        },
      });
    },

    async encerrar(votacaoId: number): Promise<void> {
      await prisma.votacao.update({
        where: { id: votacaoId },
        data: { status: "ENCERRADA" },
      });
    },
  };
}
