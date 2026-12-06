import type { FilmePortfolio } from "./domain/portfolio.ts";
import { ehOrganizador, type Usuario } from "./domain/usuario.ts";
import type { VotacaoSemanal } from "./domain/votacaoSemanal.ts";
import { abrirBancoSqlite } from "./infra/sqlite/database.ts";
import { criarPortfolioRepository } from "./infra/sqlite/portfolioRepository.ts";
import { criarSessaoRepository } from "./infra/sqlite/sessaoRepository.ts";
import { criarUsuarioRepository } from "./infra/sqlite/usuarioRepository.ts";
import { criarVotacaoRepository } from "./infra/sqlite/votacaoRepository.ts";
import {
  buscarDetalhesFilmePorId,
  buscarFilmes,
} from "./infra/tmdb/tmdbClient.ts";
import { criarAuthService } from "./services/authService.ts";
import { criarPortfolioService } from "./services/portfolioService.ts";
import { criarVotacaoService } from "./services/votacaoService.ts";

function lerTexto(mensagem: string): string {
  return prompt(mensagem) ?? "";
}

function exibirFilmesPortfolio(filmes: FilmePortfolio[]): void {
  if (filmes.length === 0) {
    console.log("Nenhum filme encontrado no portfólio.");
    return;
  }

  for (const f of filmes) {
    const diretor = f.diretor ?? "Diretor não informado";
    const data = f.dataLancamento ?? "Data não informada";
    const sinopse = f.sinopse.length > 100
      ? `${f.sinopse.slice(0, 100)}...`
      : f.sinopse || "Sem sinopse";

    console.log(
      `  [${f.tmdbId}] ${f.titulo} (${data}) — Dir.: ${diretor} [${f.status}]`,
    );
    console.log(`      Sinopse: ${sinopse}`);
  }
}

function exibirMenu(
  usuario: Usuario | null,
  votacaoAtual: VotacaoSemanal | null,
): void {
  console.log("\n=== Filmático ===");
  if (!usuario) {
    console.log("Status: Não autenticado");
    console.log(" 1. Buscar um filme (TMDB)");
    console.log(" 2. Ver portfólio de filmes disponíveis");
    console.log(" 3. Cadastrar (Membro)");
    console.log(" 4. Login");
    console.log(" 0. Sair");
    return;
  }

  console.log(
    `Logado como: ${usuario.nome} (${usuario.email}) [${usuario.papel}]`,
  );
  if (votacaoAtual) {
    console.log(
      `Votação atual: #${votacaoAtual.id} [${votacaoAtual.getStatus()}]`,
    );
  } else {
    console.log("Votação atual: nenhuma criada");
  }
  console.log(" 1. Buscar um filme (TMDB)");
  console.log(" 2. Ver portfólio de filmes disponíveis");
  console.log(" 3. Indicar filme (do portfólio)");
  console.log(" 4. Votar em um filme (com justificativa)");
  console.log(" 5. Listar filmes indicados / selecionados e votos");
  console.log(" 6. Logout");
  if (ehOrganizador(usuario)) {
    console.log(" 7. Criar uma votação");
    console.log(" 8. Encerrar indicações e sortear opções");
    console.log(" 9. Encerrar a votação");
    console.log("10. Promover membro a organizador");
    console.log("11. Adicionar filme ao portfólio (por ID do TMDB)");
    console.log("12. Remover filme do portfólio");
    console.log("13. Reativar filme no portfólio");
    console.log("14. Ver histórico completo do portfólio");
  }
  console.log(" 0. Sair");
}

async function main(): Promise<void> {
  const dbPath = Deno.env.get("DB_PATH") ?? "data/filmatico.db";
  const db = abrirBancoSqlite(dbPath);

  const usuarioRepo = criarUsuarioRepository(db);
  const sessaoRepo = criarSessaoRepository(db);
  const portfolioRepo = criarPortfolioRepository(db);
  const votacaoRepo = criarVotacaoRepository(db);
  const authService = criarAuthService({ usuarioRepo, sessaoRepo });
  const portfolioService = criarPortfolioService({
    authService,
    portfolioRepo,
  });
  const votacaoService = criarVotacaoService({
    authService,
    portfolioRepo,
    votacaoRepo,
  });

  const adminEmail = Deno.env.get("ADMIN_EMAIL");
  const adminSenha = Deno.env.get("ADMIN_SENHA");
  const adminNome = Deno.env.get("ADMIN_NOME") ?? "Organizador Inicial";
  if (adminEmail && adminSenha) {
    await authService.garantirOrganizadorInicial({
      nome: adminNome,
      email: adminEmail,
      senha: adminSenha,
    });
  }

  let tokenAtual: string | null = null;
  let usuarioAtual: Usuario | null = null;
  let executando = true;

  try {
    while (executando) {
      if (tokenAtual) {
        try {
          usuarioAtual = await authService.obterUsuarioAutenticado(tokenAtual);
        } catch {
          tokenAtual = null;
          usuarioAtual = null;
        }
      }

      exibirMenu(usuarioAtual, await votacaoService.obterVotacaoAtual());
      const opcao = Number(lerTexto("Selecione: "));

      try {
        if (!usuarioAtual || !tokenAtual) {
          switch (opcao) {
            case 1: {
              const nome = lerTexto("Qual nome do filme? ");
              const resultado = await buscarFilmes(nome);
              for (const f of resultado) {
                console.log(
                  `${f.id}: ${f.titulo} → ${f.poster ?? "sem poster"}`,
                );
              }
              break;
            }
            case 2: {
              console.log("Portfólio de filmes disponíveis:");
              exibirFilmesPortfolio(await portfolioService.listarDisponiveis());
              break;
            }
            case 3: {
              const nome = lerTexto("Nome completo: ");
              const email = lerTexto("E-mail institucional (@unifesp.br): ");
              const senha = lerTexto("Senha (mínimo 6 caracteres): ");
              const membro = await authService.cadastrarMembro({
                nome,
                email,
                senha,
              });
              console.log(
                `Cadastro realizado com sucesso! ID: ${membro.id} (${membro.papel})`,
              );
              break;
            }
            case 4: {
              const email = lerTexto("E-mail (@unifesp.br): ");
              const senha = lerTexto("Senha: ");
              const login = await authService.login({ email, senha });
              tokenAtual = login.token;
              usuarioAtual = login.usuario;
              console.log(
                `Bem-vindo(a), ${login.usuario.nome} [${login.usuario.papel}]!`,
              );
              break;
            }
            case 0:
              executando = false;
              break;
            default:
              console.log("Opção inválida.");
              break;
          }
          continue;
        }

        switch (opcao) {
          case 1: {
            const nome = lerTexto("Qual nome do filme? ");
            const resultado = await buscarFilmes(nome);
            for (const f of resultado) {
              console.log(
                `${f.id}: ${f.titulo} → ${f.poster ?? "sem poster"}`,
              );
            }
            break;
          }
          case 2: {
            console.log("Portfólio de filmes disponíveis:");
            exibirFilmesPortfolio(await portfolioService.listarDisponiveis());
            break;
          }
          case 3: {
            const disponiveis = await portfolioService.listarDisponiveis();
            if (disponiveis.length === 0) {
              console.log(
                "Não há filmes disponíveis no portfólio para indicar.",
              );
              break;
            }
            console.log("Filmes disponíveis no portfólio:");
            exibirFilmesPortfolio(disponiveis);
            const id = Number(
              lerTexto("Qual ID do filme do portfólio deseja indicar? "),
            );
            const filme = await votacaoService.indicarFilme(tokenAtual, id);
            console.log(`Filme "${filme.title}" indicado com sucesso!`);
            break;
          }
          case 4: {
            const selecionados = await votacaoService.listarSelecionados();
            if (selecionados.length === 0) {
              console.log(
                "Nenhum filme sorteado para votação no momento.",
              );
              break;
            }
            console.log("Opções sorteadas para votação:");
            for (const f of selecionados) {
              console.log(
                `${f.id}: ${f.title} → ${f.poster_path ?? "sem poster"}`,
              );
            }
            const idFilme = Number(
              lerTexto("Em qual filme deseja votar? (Id) "),
            );
            const justificativa = lerTexto(
              "Justifique por que este filme deve ser escolhido: ",
            );
            await votacaoService.votar(tokenAtual, idFilme, justificativa);
            console.log("Voto registrado com sucesso!");
            break;
          }
          case 5: {
            const indicados = await votacaoService.listarIndicados();
            const selecionados = await votacaoService.listarSelecionados();
            const votos = await votacaoService.listarVotos();

            if (indicados.length === 0) {
              console.log("Nenhum filme indicado.");
              break;
            }
            console.log("Filmes indicados:");
            for (const f of indicados) {
              console.log(
                `  ${f.id}: ${f.title} → ${f.poster_path ?? "sem poster"}`,
              );
            }
            if (selecionados.length > 0) {
              console.log("Opções sorteadas para votação:");
              for (const f of selecionados) {
                console.log(
                  `  ${f.id}: ${f.title} → ${f.poster_path ?? "sem poster"}`,
                );
              }
            }
            if (votos.length > 0) {
              console.log("Votos e justificativas:");
              for (const v of votos) {
                console.log(
                  `  Usuário #${v.userId} votou em "${v.filme.title}": "${v.justificativa}"`,
                );
              }
            }
            break;
          }
          case 6: {
            await authService.logout(tokenAtual);
            tokenAtual = null;
            usuarioAtual = null;
            console.log("Logout realizado.");
            break;
          }
          case 7: {
            const votacao = await votacaoService.criarVotacao(tokenAtual);
            console.log(
              `Votação #${votacao.id} criada e aberta para indicações!`,
            );
            break;
          }
          case 8: {
            const sorteados = await votacaoService.encerrarIndicacoes(
              tokenAtual,
            );
            console.log("Indicações encerradas! Opções sorteadas para votação:");
            for (const f of sorteados) {
              console.log(
                `  ${f.id}: ${f.title} → ${f.poster_path ?? "sem poster"}`,
              );
            }
            break;
          }
          case 9: {
            const vencedor = await votacaoService.encerrarVotacao(tokenAtual);
            console.log(
              `Votação encerrada! Filme vencedor: ${
                vencedor?.title ?? "nenhum filme"
              }`,
            );
            break;
          }
          case 10: {
            const emailAlvo = lerTexto(
              "E-mail do membro a promover (@unifesp.br): ",
            );
            const promovido = await authService.promoverParaOrganizador(
              tokenAtual,
              emailAlvo,
            );
            console.log(
              `${promovido.nome} (${promovido.email}) agora é organizador.`,
            );
            break;
          }
          case 11: {
            const id = Number(
              lerTexto("Qual ID do filme no TMDB deseja adicionar ao portfólio? "),
            );
            const detalhes = await buscarDetalhesFilmePorId(id);
            const salvo = await portfolioService.adicionarFilme(
              tokenAtual,
              detalhes,
            );
            console.log(
              `Filme "${salvo.titulo}" (Dir.: ${
                salvo.diretor ?? "N/A"
              }) adicionado ao portfólio!`,
            );
            break;
          }
          case 12: {
            const id = Number(
              lerTexto("Qual ID do filme deseja remover do portfólio? "),
            );
            const removido = await portfolioService.removerFilme(
              tokenAtual,
              id,
            );
            console.log(
              `Filme "${removido.titulo}" marcado como ${removido.status}.`,
            );
            break;
          }
          case 13: {
            const id = Number(
              lerTexto("Qual ID do filme deseja reativar no portfólio? "),
            );
            const reativado = await portfolioService.reativarFilme(
              tokenAtual,
              id,
            );
            console.log(
              `Filme "${reativado.titulo}" agora está ${reativado.status}.`,
            );
            break;
          }
          case 14: {
            console.log("Histórico completo do portfólio:");
            exibirFilmesPortfolio(await portfolioService.listarTodos());
            break;
          }
          case 0:
            executando = false;
            break;
          default:
            console.log("Opção inválida.");
            break;
        }
      } catch (erro) {
        const mensagem = erro instanceof Error ? erro.message : String(erro);
        console.error(`Erro: ${mensagem}`);
      }
    }
  } finally {
    db.close();
  }
}

if (import.meta.main) {
  await main();
}
