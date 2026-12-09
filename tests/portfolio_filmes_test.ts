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

const FILME_CIDADE_DE_DEUS: FilmeDetalhesTmdb = {
  id: 598,
  title: "Cidade de Deus",
  poster_path: "https://image.tmdb.org/t/p/w500/cidade.jpg",
  overview: "A vida na favela Cidade de Deus sob o olhar de Buscapé.",
  release_date: "2002-08-30",
  director: "Fernando Meirelles",
};

const FILME_CENTRAL: FilmeDetalhesTmdb = {
  id: 666,
  title: "Central do Brasil",
  poster_path: "https://image.tmdb.org/t/p/w500/central.jpg",
  overview: "Dora ajuda um menino a procurar o pai no Nordeste.",
  release_date: "1998-04-03",
  director: "Walter Salles",
};

async function criarCenario() {
  const db = abrirBancoSqlite(":memory:");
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

  await authService.garantirOrganizadorInicial({
    nome: "Organizador",
    email: "org@unifesp.br",
    senha: "senha123",
  });
  await authService.cadastrarMembro({
    nome: "Aluno",
    email: "aluno@unifesp.br",
    senha: "senha123",
  });

  const loginOrg = await authService.login({
    email: "org@unifesp.br",
    senha: "senha123",
  });
  const loginMembro = await authService.login({
    email: "aluno@unifesp.br",
    senha: "senha123",
  });

  return {
    db,
    portfolioService,
    votacaoService,
    tokenOrg: loginOrg.token,
    tokenMembro: loginMembro.token,
  };
}

Deno.test("Portfólio: apenas organizador gerencia e bloqueia duplicados", async () => {
  const { db, portfolioService, tokenOrg, tokenMembro } = await criarCenario();
  try {
    // Membro não pode adicionar filme
    await assert.rejects(
      () => portfolioService.adicionarFilme(tokenMembro, FILME_CIDADE_DE_DEUS),
      /Apenas organizadores/,
    );

    // Organizador adiciona com sucesso salvando sinopse, data e diretor
    const salvo = await portfolioService.adicionarFilme(
      tokenOrg,
      FILME_CIDADE_DE_DEUS,
    );
    assert.equal(salvo.tmdbId, 598);
    assert.equal(salvo.diretor, "Fernando Meirelles");
    assert.equal(salvo.dataLancamento, "2002-08-30");
    assert.equal(salvo.sinopse, FILME_CIDADE_DE_DEUS.overview);
    assert.equal(salvo.status, "DISPONIVEL");

    // Não permite adicionar o mesmo filme duas vezes
    await assert.rejects(
      () => portfolioService.adicionarFilme(tokenOrg, FILME_CIDADE_DE_DEUS),
      /já está cadastrado/,
    );

    // Remover e reativar
    const removido = await portfolioService.removerFilme(tokenOrg, 598);
    assert.equal(removido.status, "REMOVIDO");
    assert.equal((await portfolioService.listarDisponiveis()).length, 0);

    const reativado = await portfolioService.reativarFilme(tokenOrg, 598);
    assert.equal(reativado.status, "DISPONIVEL");
    assert.equal((await portfolioService.listarDisponiveis()).length, 1);
  } finally {
    db.close();
  }
});

Deno.test("Portfólio + Votação: só indica filmes disponíveis e marca vencedor como EXIBIDO", async () => {
  const { db, portfolioService, votacaoService, tokenOrg, tokenMembro } =
    await criarCenario();
  try {
    await portfolioService.adicionarFilme(tokenOrg, FILME_CIDADE_DE_DEUS);
    await portfolioService.adicionarFilme(tokenOrg, FILME_CENTRAL);
    await portfolioService.removerFilme(tokenOrg, FILME_CENTRAL.id);

    await votacaoService.criarVotacao(tokenOrg);

    // Não pode indicar filme que não existe no portfólio
    await assert.rejects(
      () => votacaoService.indicarFilme(tokenMembro, 99999),
      /não está disponível no portfólio/,
    );

    // Não pode indicar filme com status REMOVIDO
    await assert.rejects(
      () => votacaoService.indicarFilme(tokenMembro, FILME_CENTRAL.id),
      /não está disponível no portfólio/,
    );

    // Pode indicar filme DISPONIVEL
    const indicado = await votacaoService.indicarFilme(
      tokenMembro,
      FILME_CIDADE_DE_DEUS.id,
    );
    assert.equal(indicado.id, FILME_CIDADE_DE_DEUS.id);

    // Encerra indicações, vota e encerra votação
    await votacaoService.encerrarIndicacoes(tokenOrg);
    await votacaoService.votar(
      tokenMembro,
      FILME_CIDADE_DE_DEUS.id,
      "Obra-prima do cinema nacional",
    );
    const vencedor = await votacaoService.encerrarVotacao(tokenOrg);
    assert.equal(vencedor?.id, FILME_CIDADE_DE_DEUS.id);

    // Filme vencedor foi marcado automaticamente como EXIBIDO
    const atualizado = await portfolioService.buscarPorId(
      FILME_CIDADE_DE_DEUS.id,
    );
    assert.equal(atualizado?.status, "EXIBIDO");
    assert.equal((await portfolioService.listarDisponiveis()).length, 0);

    // Em uma nova votação, filme EXIBIDO não pode ser indicado até ser reativado
    await votacaoService.criarVotacao(tokenOrg);
    await assert.rejects(
      () => votacaoService.indicarFilme(tokenMembro, FILME_CIDADE_DE_DEUS.id),
      /não está disponível no portfólio/,
    );

    // Organizador reativa e volta a ficar indicável
    await portfolioService.reativarFilme(tokenOrg, FILME_CIDADE_DE_DEUS.id);
    const reindicado = await votacaoService.indicarFilme(
      tokenMembro,
      FILME_CIDADE_DE_DEUS.id,
    );
    assert.equal(reindicado.id, FILME_CIDADE_DE_DEUS.id);
  } finally {
    db.close();
  }
});

Deno.test("Portfólio: persiste filmes no SQLite entre reinícios", async () => {
  const tempFile = Deno.makeTempFileSync({ suffix: ".db" });
  try {
    {
      const db1 = abrirBancoSqlite(tempFile);
      const auth1 = new AuthService({
        usuarioRepo: new SqliteUsuarioRepository(db1),
        sessaoRepo: new SqliteSessaoRepository(db1),
      });
      const portfolio1 = new PortfolioService({
        authService: auth1,
        portfolioRepo: new SqlitePortfolioRepository(db1),
      });

      await auth1.garantirOrganizadorInicial({
        nome: "Admin",
        email: "admin@unifesp.br",
        senha: "admin123",
      });
      const login = await auth1.login({
        email: "admin@unifesp.br",
        senha: "admin123",
      });

      await portfolio1.adicionarFilme(login.token, FILME_CENTRAL);
      db1.close();
    }

    {
      const db2 = abrirBancoSqlite(tempFile);
      const portfolioRepo2 = new SqlitePortfolioRepository(db2);
      const filme = await portfolioRepo2.buscarPorTmdbId(FILME_CENTRAL.id);
      assert.ok(filme);
      assert.equal(filme.titulo, "Central do Brasil");
      assert.equal(filme.diretor, "Walter Salles");
      assert.equal(filme.status, "DISPONIVEL");
      db2.close();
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
