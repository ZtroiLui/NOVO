import type { Prisma, PrismaClient } from "@prisma/client";
import type { JornalRepository, PublicacaoJornal } from "../../domain/jornal.ts";

const include = {
  autor: { select: { id: true, nome: true, papel: true } },
  _count: { select: { imagens: true, respostas: true } },
} satisfies Prisma.JornalPublicacaoInclude;

type Registro = Prisma.JornalPublicacaoGetPayload<{ include: typeof include }>;

function converter(row: Registro): PublicacaoJornal {
  const { id, nome, papel } = row.autor;
  if (papel !== "membro" && papel !== "organizador") throw new Error("Papel de usuário inválido no banco.");
  return {
    id: row.id, autor: { id, nome, papel }, texto: row.texto, paiId: row.paiId,
    criadaEm: row.criadaEm, quantidadeImagens: row._count.imagens,
    quantidadeRespostas: row._count.respostas,
  };
}

export function criarPrismaJornalRepository(prisma: PrismaClient): JornalRepository {
  return {
    async criar(dados) {
      return converter(await prisma.jornalPublicacao.create({
        data: {
          autorId: dados.autorId, texto: dados.texto, paiId: dados.paiId, criadaEm: dados.criadaEm,
          imagens: { create: dados.imagens.map((conteudo, ordem) => ({ ordem, conteudo: new Uint8Array(conteudo) })) },
        },
        include,
      }));
    },
    async buscar(id) {
      const row = await prisma.jornalPublicacao.findUnique({ where: { id }, include });
      return row ? converter(row) : null;
    },
    async listar(filtro) {
      const rows = await prisma.jornalPublicacao.findMany({
        where: { autorId: filtro.autorId, paiId: filtro.paiId, id: filtro.antesId === undefined ? undefined : { lt: filtro.antesId } },
        orderBy: { id: "desc" }, take: filtro.limite, include,
      });
      return rows.map(converter);
    },
    async buscarImagem(publicacaoId, ordem) {
      const row = await prisma.jornalImagem.findUnique({ where: { publicacaoId_ordem: { publicacaoId, ordem } }, select: { conteudo: true } });
      return row?.conteudo ?? null;
    },
  };
}
