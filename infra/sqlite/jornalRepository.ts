import type { DatabaseSync } from "node:sqlite";
import type { FiltroJornal, JornalRepository, PublicacaoJornal } from "../../domain/jornal.ts";

const SELECT = `SELECT p.id, p.autor_id, p.texto, p.pai_id, p.criada_em,
  u.nome, u.papel,
  (SELECT COUNT(*) FROM jornal_imagens i WHERE i.publicacao_id = p.id) AS quantidade_imagens,
  (SELECT COUNT(*) FROM jornal_publicacoes r WHERE r.pai_id = p.id) AS quantidade_respostas
  FROM jornal_publicacoes p JOIN usuarios u ON u.id = p.autor_id`;

function converter(row: Record<string, unknown>): PublicacaoJornal {
  if (row.papel !== "membro" && row.papel !== "organizador") throw new Error("Papel de usuário inválido no banco.");
  return {
    id: Number(row.id),
    autor: { id: Number(row.autor_id), nome: String(row.nome), papel: row.papel },
    texto: String(row.texto),
    paiId: row.pai_id === null ? null : Number(row.pai_id),
    criadaEm: new Date(String(row.criada_em)),
    quantidadeImagens: Number(row.quantidade_imagens),
    quantidadeRespostas: Number(row.quantidade_respostas),
  };
}

export function criarJornalRepository(db: DatabaseSync): JornalRepository {
  function buscar(id: number): PublicacaoJornal | null {
    const row = db.prepare(`${SELECT} WHERE p.id = ?`).get(id);
    return row ? converter(row) : null;
  }

  return {
    async criar(dados) {
      db.exec("BEGIN");
      try {
        const resultado = db.prepare(`INSERT INTO jornal_publicacoes (autor_id, texto, pai_id, criada_em) VALUES (?, ?, ?, ?)`)
          .run(dados.autorId, dados.texto, dados.paiId, dados.criadaEm.toISOString());
        const id = Number(resultado.lastInsertRowid);
        const inserir = db.prepare("INSERT INTO jornal_imagens (publicacao_id, ordem, conteudo) VALUES (?, ?, ?)");
        dados.imagens.forEach((imagem, ordem) => inserir.run(id, ordem, imagem));
        const publicacao = buscar(id);
        if (!publicacao) throw new Error("Falha ao recuperar publicação criada.");
        db.exec("COMMIT");
        return publicacao;
      } catch (erro) {
        db.exec("ROLLBACK");
        throw erro;
      }
    },
    async buscar(id) { return buscar(id); },
    async listar(filtro: FiltroJornal) {
      const condicoes: string[] = [];
      const valores: number[] = [];
      if (filtro.autorId !== undefined) { condicoes.push("p.autor_id = ?"); valores.push(filtro.autorId); }
      if (filtro.paiId === null) condicoes.push("p.pai_id IS NULL");
      else if (filtro.paiId !== undefined) { condicoes.push("p.pai_id = ?"); valores.push(filtro.paiId); }
      if (filtro.antesId !== undefined) { condicoes.push("p.id < ?"); valores.push(filtro.antesId); }
      const where = condicoes.length ? ` WHERE ${condicoes.join(" AND ")}` : "";
      return db.prepare(`${SELECT}${where} ORDER BY p.id DESC LIMIT ?`).all(...valores, filtro.limite).map(converter);
    },
    async buscarImagem(publicacaoId, ordem) {
      const row = db.prepare("SELECT conteudo FROM jornal_imagens WHERE publicacao_id = ? AND ordem = ?").get(publicacaoId, ordem);
      return row?.conteudo instanceof Uint8Array ? row.conteudo : null;
    },
  };
}
