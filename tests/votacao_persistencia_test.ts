import assert from "node:assert/strict";
import type { FilmeDetalhesTmdb } from "../domain/filme.ts";
import { abrirBancoSqlite } from "../infra/sqlite/database.ts";
import { SqlitePortfolioRepository } from "../infra/sqlite/portfolioRepository.ts";
import { SqliteSessaoRepository } from "../infra/sqlite/sessaoRepository.ts";
import { SqliteUsuarioRepository } from "../infra/sqlite/usuarioRepository.ts";
import { SqliteVotacaoRepository } from "../infra/sqlite/votacaoRepository.ts";
import { AuthService } from "../services/authService.ts";
import { PortfolioService } from "../services/portfolioService.ts";
import { VotacaoService } from "../services/votacaoService.ts";

const FILME_A: FilmeDetalhesTmdb = {
  id: 101,
  title: "O Auto da Compadecida",
  poster_path: "/auto.jpg",
  overview: "As aventuras de João Grilo e Chicó no sertão.",
  release_date: "2000-09-10",
  director: "Guel Arraes",
};

const FILME_B: FilmeDetalhesTmdb = {
  id: 202,
  title: "Bacurau",
  poster_path: "/bacurau.jpg",
  overview: "Um povoado no sertão descobre que sumiu do mapa.",
  release_date: "2019-08-29",
  director: "Kleber Mendonça Filho",
};

function abrirServicos(dbPath: string) {
  const db = abrirBancoSqlite(dbPath);
  const usuarioRepo = new SqliteUsuarioRepository(db);
  const sessaoRepo = new SqliteSessaoRepository(db);
  const portfolioRepo = new SqlitePortfolioRepository(db);
  const votacaoRepo = new SqliteVotacaoRepository(db);

  const authService = new AuthService({ usuarioRepo, sessaoRepo });
  const portfolioService = new PortfolioService({
    authService,
    portfolioRepo,
  });
  const votacaoService = new VotacaoService({
    authService,
    portfolioRepo,
    votacaoRepo,
  });

  return { db, authService, portfolioService, votacaoService };
}

Deno.test("VotacaoSemanal: persiste fases, sorteados, votos e histórico entre reinícios do SQLite", async () => {
  const tempFile = Deno.makeTempFileSync({ suffix: ".db" });
  let tokenOrg = "";
  let tokenMembro = "";
  let votacaoId = 0;

  try {
    // 1. Cria usuários, portfólio, votação e faz indicações -> fecha o banco
    {
      const { db, authService, portfolioService, votacaoService } =
        abrirServicos(tempFile);

      await authService.garantirOrganizadorInicial({
        nome: "Admin",
        email: "admin@unifesp.br",
        senha: "admin123",
      });
      await authService.cadastrarMembro({
        nome: "Aluno",
        email: "aluno@unifesp.br",
        senha: "aluno123",
      });

      tokenOrg = (
        await authService.login({
          email: "admin@unifesp.br",
          senha: "admin123",
        })
      ).token;
      tokenMembro = (
        await authService.login({
          email: "aluno@unifesp.br",
          senha: "aluno123",
        })
      ).token;

      await portfolioService.adicionarFilme(tokenOrg, FILME_A);
      await portfolioService.adicionarFilme(tokenOrg, FILME_B);

      const votacao = await votacaoService.criarVotacao(tokenOrg, 2);
      assert.ok(votacao.id !== null);
      votacaoId = votacao.id;

      await votacaoService.indicarFilme(tokenOrg, FILME_A.id);
      await votacaoService.indicarFilme(tokenMembro, FILME_B.id);
      db.close();
    }

    // 2. Reabre o banco: indicações continuam lá -> encerra indicações e sorteia -> fecha
    {
      const { db, votacaoService } = abrirServicos(tempFile);
      const atual = await votacaoService.obterVotacaoAtual();
      assert.equal(atual?.id, votacaoId);
      assert.equal(atual?.getStatus(), "INDICACAO");
      assert.equal((await votacaoService.listarIndicados()).length, 2);

      const sorteados = await votacaoService.encerrarIndicacoes(
        tokenOrg,
        () => 0,
      );
      assert.equal(sorteados.length, 2);
      db.close();
    }

    // 3. Reabre o banco: sorteados e fase VOTACAO continuam lá -> vota e encerra -> fecha
    {
      const { db, votacaoService } = abrirServicos(tempFile);
      const atual = await votacaoService.obterVotacaoAtual();
      assert.equal(atual?.getStatus(), "VOTACAO");
      assert.equal((await votacaoService.listarSelecionados()).length, 2);

      await votacaoService.votar(tokenOrg, FILME_A.id, "Clássico brasileiro");
      await votacaoService.votar(
        tokenMembro,
        FILME_A.id,
        "Ótimo para debater",
      );

      const vencedor = await votacaoService.encerrarVotacao(tokenOrg);
      assert.equal(vencedor?.id, FILME_A.id);
      db.close();
    }

    // 4. Reabre o banco: vencedor, justificativas, status ENCERRADA e histórico preservados
    {
      const { db, portfolioService, votacaoService } = abrirServicos(tempFile);
      const atual = await votacaoService.obterVotacaoAtual();
      assert.equal(atual?.getStatus(), "ENCERRADA");
      assert.equal(atual?.filmeVencedor()?.id, FILME_A.id);
      const votos = await votacaoService.listarVotos();
      assert.equal(votos.length, 2);
      assert.equal(votos[0].justificativa, "Clássico brasileiro");
      assert.equal(
        (await portfolioService.buscarPorId(FILME_A.id))?.status,
        "EXIBIDO",
      );

      // Criar uma segunda votação mantém a primeira no histórico
      const segunda = await votacaoService.criarVotacao(tokenOrg);
      assert.ok(segunda.id !== null && segunda.id > votacaoId);

      const historico = await votacaoService.listarHistorico();
      assert.equal(historico.length, 2);
      assert.equal(historico[0].id, segunda.id);
      assert.equal(historico[1].id, votacaoId);
      assert.equal(historico[1].filmeVencedor()?.id, FILME_A.id);
      db.close();
    }
  } finally {
    for (const sufixo of ["", "-wal", "-shm"]) {
      try {
        Deno.removeSync(`${tempFile}${sufixo}`);
      } catch {
        // ignora se arquivo auxiliar não existir
      }
    }
  }
});
