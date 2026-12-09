import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { abrirBancoSqlite } from "../infra/sqlite/database.ts";
import { SqliteUsuarioRepository } from "../infra/sqlite/usuarioRepository.ts";
import { SqliteSessaoRepository } from "../infra/sqlite/sessaoRepository.ts";
import { SqliteJornalRepository } from "../infra/sqlite/jornalRepository.ts";
import { AuthService } from "../services/authService.ts";
import { JornalService } from "../services/jornalService.ts";

const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAADAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD1eiiivz89k//Z";

function preparar(db: ReturnType<typeof abrirBancoSqlite>) {
  const usuarioRepo = new SqliteUsuarioRepository(db);
  const authService = new AuthService({ usuarioRepo, sessaoRepo: new SqliteSessaoRepository(db) });
  return { authService, jornal: new JornalService({ authService, usuarioRepo, jornalRepo: new SqliteJornalRepository(db) }) };
}

Deno.test("Jornal: publicação, fotos, respostas, perfis, paginação e persistência", async () => {
  const arquivo = Deno.makeTempFileSync({ suffix: ".db" });
  let db = abrirBancoSqlite(arquivo);
  try {
    let { authService, jornal } = preparar(db);
    const ana = await authService.cadastrarMembro({ nome: "Ana", email: "ana@unifesp.br", senha: "senha123" });
    const bruno = await authService.cadastrarMembro({ nome: "Bruno", email: "bruno@unifesp.br", senha: "senha123" });
    const { token: tokenAna } = await authService.login({ email: ana.email, senha: "senha123" });
    const { token: tokenBruno } = await authService.login({ email: bruno.email, senha: "senha123" });
    await assert.rejects(jornal.publicar("", { texto: "Anônimo" }), { status: 401 });
    await assert.rejects(jornal.publicar(tokenAna, { texto: "   " }), { status: 400 });
    await assert.rejects(jornal.publicar(tokenAna, { texto: "a".repeat(1001) }), { status: 400 });
    await assert.rejects(jornal.publicar(tokenAna, { texto: 42 }), { status: 400 });
    await assert.rejects(jornal.publicar(tokenAna, { imagens: ["data:image/svg+xml;base64,PHN2Zz4="] }), { status: 400 });
    await assert.rejects(jornal.publicar(tokenAna, { imagens: [JPEG, JPEG, JPEG, JPEG] }), { status: 400 });
    await assert.rejects(jornal.publicar(tokenAna, { imagens: ["data:image/jpeg;base64,YWJj"] }), { status: 400 });
    assert.equal((await jornal.listarJornal()).publicacoes.length, 0);
    const post = await jornal.publicar(tokenAna, { texto: "  Gostei do filme!  ", imagens: [JPEG, JPEG] });
    assert.equal(post.texto, "Gostei do filme!");
    assert.equal(post.autor.id, ana.id);
    assert.equal(post.quantidadeImagens, 2);
    const resposta = await jornal.publicar(tokenBruno, { texto: "Também gostei.", imagens: [JPEG] }, post.id);
    assert.equal(resposta.paiId, post.id);
    await assert.rejects(jornal.publicar(tokenBruno, { texto: "Inexistente" }, 9999), { status: 404 });
    await assert.rejects(jornal.publicar(tokenAna, { texto: "Aninhada" }, resposta.id), { status: 400 });
    assert.equal((await jornal.listarJornal()).publicacoes.length, 1);
    const thread = await jornal.obterDiscussao(post.id);
    assert.equal(thread.publicacao.quantidadeRespostas, 1);
    assert.deepEqual(thread.publicacoes.map(p => p.id), [resposta.id]);
    const perfil = await jornal.obterPerfil(bruno.id);
    assert.deepEqual(perfil.publicacoes.map(p => p.id), [resposta.id]);
    assert.equal("email" in perfil.perfil, false);
    assert.equal("email" in perfil.publicacoes[0].autor, false);
    assert.equal("senhaHash" in perfil.perfil, false);
    assert.deepEqual(Buffer.from(await jornal.obterImagem(post.id, 1)), Buffer.from(JPEG.split(",")[1], "base64"));
    await assert.rejects(jornal.obterImagem(post.id, 2), { status: 404 });
    await assert.rejects(jornal.obterPerfil(9999), { status: 404 });
    for (let i = 0; i < 21; i++) await jornal.publicar(tokenAna, { texto: `Post ${i}` });
    const primeira = await jornal.listarJornal();
    assert.equal(primeira.publicacoes.length, 20);
    assert.ok(primeira.proximoCursor);
    const segunda = await jornal.listarJornal(primeira.proximoCursor);
    assert.equal(segunda.publicacoes.length, 2);
    assert.equal(segunda.proximoCursor, null);
    assert.equal(new Set([...primeira.publicacoes, ...segunda.publicacoes].map(p => p.id)).size, 22);
    await authService.logout(tokenBruno);
    await assert.rejects(jornal.publicar(tokenBruno, { texto: "Sessão revogada" }), { status: 401 });
    db.close();
    db = abrirBancoSqlite(arquivo);
    ({ authService, jornal } = preparar(db));
    const persistida = await jornal.obterDiscussao(post.id);
    assert.equal(persistida.publicacao.texto, "Gostei do filme!");
    assert.equal(persistida.publicacoes[0].id, resposta.id);
    assert.deepEqual(Buffer.from(await jornal.obterImagem(resposta.id, 0)), Buffer.from(JPEG.split(",")[1], "base64"));
    assert.equal((await jornal.obterPerfil(ana.id)).publicacoes.length, 20);
  } finally {
    db.close();
    for (const sufixo of ["", "-wal", "-shm"]) {
      try { Deno.removeSync(`${arquivo}${sufixo}`); } catch { /* arquivo pode não existir */ }
    }
  }
});
