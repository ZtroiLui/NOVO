import { ehOrganizador, type Usuario } from "./domain/usuario.ts";
import { abrirBancoSqlite } from "./infra/sqlite/database.ts";
import { criarSessaoRepository } from "./infra/sqlite/sessaoRepository.ts";
import { criarUsuarioRepository } from "./infra/sqlite/usuarioRepository.ts";
import { buscarFilmes, buscarFilmesId } from "./infra/tmdb/tmdbClient.ts";
import { criarAuthService } from "./services/authService.ts";
import { criarVotacaoService } from "./services/votacaoService.ts";

function lerTexto(mensagem: string): string {
  return prompt(mensagem) ?? "";
}

function exibirMenu(usuario: Usuario | null): void {
  console.log("\n=== Filmático ===");
  if (!usuario) {
    console.log("Status: Não autenticado");
    console.log(" 1. Buscar um filme (TMDB)");
    console.log(" 2. Cadastrar (Membro)");
    console.log(" 3. Login");
    console.log(" 0. Sair");
    return;
  }

  console.log(
    `Logado como: ${usuario.nome} (${usuario.email}) [${usuario.papel}]`,
  );
  console.log(" 1. Buscar um filme (TMDB)");
  console.log(" 2. Indicar filme");
  console.log(" 3. Votar em um filme");
  console.log(" 4. Listar filmes indicados");
  console.log(" 5. Logout");
  if (ehOrganizador(usuario)) {
    console.log(" 6. Criar uma votação");
    console.log(" 7. Encerrar a votação");
    console.log(" 8. Promover membro a organizador");
  }
  console.log(" 0. Sair");
}

async function main(): Promise<void> {
  const dbPath = Deno.env.get("DB_PATH") ?? "data/filmatico.db";
  const db = abrirBancoSqlite(dbPath);

  const usuarioRepo = criarUsuarioRepository(db);
  const sessaoRepo = criarSessaoRepository(db);
  const authService = criarAuthService({ usuarioRepo, sessaoRepo });
  const votacaoService = criarVotacaoService(authService);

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
          usuarioAtual = authService.obterUsuarioAutenticado(tokenAtual);
        } catch {
          tokenAtual = null;
          usuarioAtual = null;
        }
      }

      exibirMenu(usuarioAtual);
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
            case 3: {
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
            const id = Number(
              lerTexto("Qual id do filme você deseja indicar? "),
            );
            const filme = await buscarFilmesId(id);
            votacaoService.indicarFilme(tokenAtual, filme);
            console.log(`Filme "${filme.title}" indicado com sucesso!`);
            break;
          }
          case 3: {
            const indicados = votacaoService.listarIndicados();
            if (indicados.length === 0) {
              console.log("Nenhum filme indicado na votação atual.");
              break;
            }
            for (const f of indicados) {
              console.log(
                `${f.id}: ${f.title} → ${f.poster_path ?? "sem poster"}`,
              );
            }
            const idFilme = Number(
              lerTexto("Em qual filme deseja votar? (Id) "),
            );
            votacaoService.votar(tokenAtual, idFilme);
            console.log("Voto registrado com sucesso!");
            break;
          }
          case 4: {
            const indicados = votacaoService.listarIndicados();
            if (indicados.length === 0) {
              console.log("Nenhum filme indicado.");
              break;
            }
            for (const f of indicados) {
              console.log(
                `${f.id}: ${f.title} → ${f.poster_path ?? "sem poster"}`,
              );
            }
            break;
          }
          case 5: {
            authService.logout(tokenAtual);
            tokenAtual = null;
            usuarioAtual = null;
            console.log("Logout realizado.");
            break;
          }
          case 6: {
            const votacao = votacaoService.criarVotacao(tokenAtual);
            console.log(`Votação #${votacao.id} criada e aberta!`);
            break;
          }
          case 7: {
            votacaoService.encerrarVotacao(tokenAtual);
            break;
          }
          case 8: {
            const emailAlvo = lerTexto(
              "E-mail do membro a promover (@unifesp.br): ",
            );
            const promovido = authService.promoverParaOrganizador(
              tokenAtual,
              emailAlvo,
            );
            console.log(
              `${promovido.nome} (${promovido.email}) agora é organizador.`,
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
