import assert from "node:assert/strict";
import type { TmdbMovie } from "../domain/filme.ts";
import {
  IndicacaoFilme,
  VotacaoSemanal,
  Voto,
} from "../domain/votacaoSemanal.ts";

function criarFilme(id: number, title: string): TmdbMovie {
  return { id, title, poster_path: `/poster-${id}.jpg` };
}

Deno.test("VotacaoSemanal: impede indicação duplicada por usuário e por filme (mesmo em objetos distintos)", () => {
  const votacao = new VotacaoSemanal(1);
  const filmeA = criarFilme(10, "Cidade de Deus");
  const filmeACopia = criarFilme(10, "Cidade de Deus");
  const filmeB = criarFilme(20, "Central do Brasil");

  votacao.indicarFilme(new IndicacaoFilme(1, filmeA));

  // Mesmo usuário tentando indicar outro filme
  assert.throws(
    () => votacao.indicarFilme(new IndicacaoFilme(1, filmeB)),
    /Usuário já indicou/,
  );

  // Outro usuário tentando indicar o mesmo filme (objeto diferente com mesmo id)
  assert.throws(
    () => votacao.indicarFilme(new IndicacaoFilme(2, filmeACopia)),
    /já foi indicado/,
  );

  // Outro usuário indicando filme diferente funciona
  votacao.indicarFilme(new IndicacaoFilme(2, filmeB));
  assert.equal(votacao.getIndicados().length, 2);
});

Deno.test("VotacaoSemanal: sorteia no máximo 5 opções aleatórias e transita INDICACAO -> VOTACAO -> ENCERRADA", () => {
  const votacao = new VotacaoSemanal(1);
  const filmes = [1, 2, 3, 4, 5, 6, 7].map((i) =>
    criarFilme(i * 10, `Filme ${i}`)
  );

  for (let i = 0; i < filmes.length; i++) {
    votacao.indicarFilme(new IndicacaoFilme(i + 1, filmes[i]));
  }

  // Não pode votar nem encerrar antes de fechar as indicações
  assert.throws(
    () =>
      votacao.registrarVoto(
        new Voto(1, filmes[0], "Quero votar antes da hora"),
      ),
    /não está aberta para votos/,
  );
  assert.throws(
    () => votacao.encerrar(),
    /Encerre as indicações/,
  );

  // Sorteio determinístico (sempre retorna 0 para o teste)
  const sorteados = votacao.encerrarIndicacoes(() => 0);
  assert.equal(sorteados.length, 5);
  assert.equal(votacao.getStatus(), "VOTACAO");

  // Não pode mais indicar após encerrar indicações
  assert.throws(
    () => votacao.indicarFilme(new IndicacaoFilme(99, criarFilme(999, "Novo"))),
    /não está no período de indicações/,
  );

  // Verifica que filme fora dos sorteados é rejeitado
  const idsSorteados = new Set(sorteados.map((f) => f.id));
  const filmeFora = filmes.find((f) => !idsSorteados.has(f.id));
  assert.ok(filmeFora);
  assert.throws(
    () => votacao.registrarVoto(new Voto(1, filmeFora, "Tentando burlar")),
    /não está entre as opções sorteadas/,
  );

  // Votos com justificativa (usando cópias distintas do objeto TmdbMovie)
  const escolhido = sorteados[0];
  const outro = sorteados[1];
  votacao.registrarVoto(
    new Voto(1, criarFilme(escolhido.id, escolhido.title), "  Muito bom!  "),
  );
  votacao.registrarVoto(
    new Voto(2, criarFilme(escolhido.id, escolhido.title), "Roteiro incrível"),
  );
  votacao.registrarVoto(
    new Voto(3, outro, "Trilha sonora marcante"),
  );

  // Justificativa foi normalizada e preservada
  assert.equal(votacao.getVotos()[0].justificativa, "Muito bom!");

  // Bloqueia voto duplicado
  assert.throws(
    () => votacao.registrarVoto(new Voto(1, outro, "Segundo voto")),
    /Usuário já votou/,
  );

  // Encerra e retorna vencedor corretamente
  const vencedor = votacao.encerrar();
  assert.equal(vencedor?.id, escolhido.id);
  assert.equal(votacao.getStatus(), "ENCERRADA");
  assert.equal(votacao.estaAberta(), false);

  // Não permite encerrar novamente nem votar após encerrada
  assert.throws(() => votacao.encerrar(), /já está encerrada/);
  assert.throws(
    () => votacao.registrarVoto(new Voto(4, escolhido, "Voto atrasado")),
    /não está aberta para votos/,
  );
});

Deno.test("VotacaoSemanal: rejeita justificativa vazia e sorteio sem indicações", () => {
  const votacao = new VotacaoSemanal(1);
  const filme = criarFilme(550, "Clube da Luta");

  assert.throws(
    () => votacao.encerrarIndicacoes(),
    /sem filmes indicados/,
  );

  assert.throws(
    () => new Voto(1, filme, "   "),
    /Justificativa é obrigatória/,
  );
});
