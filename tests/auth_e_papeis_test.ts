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

function criarAmbienteEmMemoria(duracaoSessaoMs?: number) {
  const db = abrirBancoSqlite(":memory:");
  const usuarioRepo = new SqliteUsuarioRepository(db);
  const sessaoRepo = new SqliteSessaoRepository(db);
  const portfolioRepo = new SqlitePortfolioRepository(db);
  const votacaoRepo = new SqliteVotacaoRepository(db);
  const authService = new AuthService({
    usuarioRepo,
    sessaoRepo,
    duracaoSessaoMs,
  });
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

const FILME_EXEMPLO: FilmeDetalhesTmdb = {
  id: 550,
  title: "Clube da Luta",
  poster_path: "/poster.jpg",
  overview: "Um homem entediado encontra um vendedor de sabão.",
  release_date: "1999-10-15",
  director: "David Fincher",
};

Deno.test("Cadastro exige e-mail institucional @unifesp.br e senha mínima", async () => {
  const { db, authService } = criarAmbienteEmMemoria();
  try {
    await assert.rejects(
      () =>
        authService.cadastrarMembro({
          nome: "Aluno",
          email: "aluno@gmail.com",
          senha: "segredo123",
        }),
      /unifesp\.br/,
    );

    await assert.rejects(
      () =>
        authService.cadastrarMembro({
          nome: "Aluno",
          email: "aluno@unifesp.br",
          senha: "123",
        }),
      /6 caracteres/,
    );

    const membro = await authService.cadastrarMembro({
      nome: "  Maria Silva ",
      email: "MARIA.SILVA@UNIFESP.BR",
      senha: "segredo123",
    });

    assert.equal(membro.nome, "Maria Silva");
    assert.equal(membro.email, "maria.silva@unifesp.br");
    assert.equal(membro.papel, "membro");
  } finally {
    db.close();
  }
});

Deno.test("Login gera token opaco válido, rejeita senha errada e revoga no logout", async () => {
  const { db, authService } = criarAmbienteEmMemoria();
  try {
    await authService.cadastrarMembro({
      nome: "João",
      email: "joao@unifesp.br",
      senha: "senhaForte",
    });

    await assert.rejects(
      () =>
        authService.login({
          email: "joao@unifesp.br",
          senha: "senhaErrada",
        }),
      /inválidos/,
    );

    const { token, usuario } = await authService.login({
      email: "joao@unifesp.br",
      senha: "senhaForte",
    });

    assert.ok(token.length >= 32);
    assert.equal(usuario.papel, "membro");

    const autenticado = await authService.obterUsuarioAutenticado(token);
    assert.equal(autenticado.id, usuario.id);

    await authService.logout(token);
    await assert.rejects(
      () => authService.obterUsuarioAutenticado(token),
      /inválida ou expirada/,
    );
  } finally {
    db.close();
  }
});

Deno.test("Sessão expirada é rejeitada", async () => {
  const { db, authService } = criarAmbienteEmMemoria(1000);
  try {
    await authService.cadastrarMembro({
      nome: "Ana",
      email: "ana@unifesp.br",
      senha: "senhaForte",
    });

    const { token } = await authService.login({
      email: "ana@unifesp.br",
      senha: "senhaForte",
    });

    const futuro = new Date(Date.now() + 5000);
    await assert.rejects(
      () => authService.obterUsuarioAutenticado(token, futuro),
      /inválida ou expirada/,
    );
  } finally {
    db.close();
  }
});

Deno.test("Persistência real em arquivo SQLite entre reinícios", async () => {
  const tempFile = Deno.makeTempFileSync({ suffix: ".db" });
  try {
    let tokenSalvo = "";

    {
      const db1 = abrirBancoSqlite(tempFile);
      const auth1 = new AuthService({
        usuarioRepo: new SqliteUsuarioRepository(db1),
        sessaoRepo: new SqliteSessaoRepository(db1),
      });

      await auth1.cadastrarMembro({
        nome: "Carlos",
        email: "carlos@unifesp.br",
        senha: "minhaSenha123",
      });
      const login = await auth1.login({
        email: "carlos@unifesp.br",
        senha: "minhaSenha123",
      });
      tokenSalvo = login.token;
      db1.close();
    }

    {
      const db2 = abrirBancoSqlite(tempFile);
      const auth2 = new AuthService({
        usuarioRepo: new SqliteUsuarioRepository(db2),
        sessaoRepo: new SqliteSessaoRepository(db2),
      });

      const usuario = await auth2.obterUsuarioAutenticado(tokenSalvo);
      assert.equal(usuario.email, "carlos@unifesp.br");
      assert.equal(usuario.papel, "membro");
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

Deno.test("Separação de papéis: Membro vs Organizador e promoção", async () => {
  const { db, authService, portfolioService, votacaoService } =
    criarAmbienteEmMemoria();
  try {
    const organizador = await authService.garantirOrganizadorInicial({
      nome: "Coordenação",
      email: "coord@unifesp.br",
      senha: "admin123",
    });
    assert.equal(organizador.papel, "organizador");

    await authService.cadastrarMembro({
      nome: "Bia",
      email: "bia@unifesp.br",
      senha: "bia123",
    });

    const loginOrg = await authService.login({
      email: "coord@unifesp.br",
      senha: "admin123",
    });
    const loginMembro = await authService.login({
      email: "bia@unifesp.br",
      senha: "bia123",
    });

    // Membro não pode criar votação nem promover
    await assert.rejects(
      () => votacaoService.criarVotacao(loginMembro.token),
      /Apenas organizadores/,
    );
    await assert.rejects(
      () =>
        authService.promoverParaOrganizador(
          loginMembro.token,
          "bia@unifesp.br",
        ),
      /Apenas organizadores/,
    );

    // Organizador cadastra filme no portfólio e cria votação
    await portfolioService.adicionarFilme(loginOrg.token, FILME_EXEMPLO);
    const votacao = await votacaoService.criarVotacao(loginOrg.token);
    assert.equal(votacao.estaAberta(), true);
    assert.equal(votacao.getStatus(), "INDICACAO");

    // Membro indica filme do portfólio; apenas organizador encerra indicações e sorteia opções
    await votacaoService.indicarFilme(loginMembro.token, FILME_EXEMPLO.id);
    await assert.rejects(
      () => votacaoService.encerrarIndicacoes(loginMembro.token),
      /Apenas organizadores/,
    );
    const sorteados = await votacaoService.encerrarIndicacoes(loginOrg.token);
    assert.equal(sorteados.length, 1);
    assert.equal(
      (await votacaoService.obterVotacaoAtual())?.getStatus(),
      "VOTACAO",
    );

    // Membro e Organizador podem votar com justificativa
    await votacaoService.votar(
      loginMembro.token,
      FILME_EXEMPLO.id,
      "Clássico excelente para debate",
    );
    await votacaoService.votar(
      loginOrg.token,
      FILME_EXEMPLO.id,
      "Ótima fotografia e roteiro",
    );

    // Membro não pode encerrar votação
    await assert.rejects(
      () => votacaoService.encerrarVotacao(loginMembro.token),
      /Apenas organizadores/,
    );

    // Organizador promove membro e encerra votação
    const promovida = await authService.promoverParaOrganizador(
      loginOrg.token,
      "bia@unifesp.br",
    );
    assert.equal(promovida.papel, "organizador");

    const vencedor = await votacaoService.encerrarVotacao(loginMembro.token);
    assert.equal(vencedor?.id, FILME_EXEMPLO.id);
    const votacaoFinal = await votacaoService.obterVotacaoAtual();
    assert.equal(votacaoFinal?.estaAberta(), false);
    assert.equal(votacaoFinal?.getStatus(), "ENCERRADA");
  } finally {
    db.close();
  }
});
