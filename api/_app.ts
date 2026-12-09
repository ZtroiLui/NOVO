import { Buffer } from "node:buffer";
import process from "node:process";
// @ts-types="npm:@types/express@4.17.21"
import express from "express";
import type { NextFunction, Request, Response } from "express";
import type { FilmeBusca, FilmeDetalhesTmdb } from "../domain/filme.ts";
import type { StatusFilmePortfolio } from "../domain/portfolio.ts";
import type { UsuarioRepository } from "../domain/repositorios.ts";
import { ehOrganizador } from "../domain/usuario.ts";
import type { VotacaoSemanal } from "../domain/votacaoSemanal.ts";
import {
  buscarDetalhesFilmePorId,
  buscarFilmes,
} from "../infra/tmdb/tmdbClient.ts";
import type { AuthService } from "../services/authService.ts";
import type { JornalService } from "../services/jornalService.ts";
import type { PortfolioService } from "../services/portfolioService.ts";
import type { TicketService } from "../services/ticketService.ts";
import type { VotacaoService } from "../services/votacaoService.ts";
import { criarJornalRouter } from "./jornalRoute.ts";
import { criarTicketRouter } from "./ticketRoute.ts";

export interface TmdbApiProvider {
  buscarFilmes(nome: string): Promise<FilmeBusca[]>;
  buscarDetalhesFilmePorId(id: number): Promise<FilmeDetalhesTmdb>;
}

export interface AppDeps {
  readonly authService: AuthService;
  readonly portfolioService: PortfolioService;
  readonly votacaoService: VotacaoService;
  readonly jornalService?: JornalService;
  readonly ticketService?: TicketService;
  readonly usuarioRepo?: UsuarioRepository;
  readonly tmdb?: TmdbApiProvider;
}

function extrairBearerToken(req: Request): string {
  const header = req.headers.authorization ?? "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return "";
}

function statusHttpParaErro(mensagem: string): number {
  const msg = mensagem.toLowerCase();
  if (
    msg.includes("token de sessão") ||
    msg.includes("sessão inválida") ||
    msg.includes("e-mail ou senha inválidos")
  ) {
    return 401;
  }
  if (msg.includes("apenas organizadores")) {
    return 403;
  }
  if (msg.includes("não encontrado") || msg.includes("não existe")) {
    return 404;
  }
  if (
    msg.includes("já existe") ||
    msg.includes("já está") ||
    msg.includes("já votou") ||
    msg.includes("já indicou") ||
    msg.includes("já foi indicado") ||
    msg.includes("encerrad") ||
    msg.includes("período de indicações") ||
    msg.includes("aberta para votos") ||
    msg.includes("encerre as indicações")
  ) {
    return 409;
  }
  return 400;
}

export function criarApp(deps: AppDeps) {
  const app = express();
  const tmdb: TmdbApiProvider = deps.tmdb ?? {
    buscarFilmes,
    buscarDetalhesFilmePorId,
  };

  // Middleware simples de CORS para permitir conexão do front-end
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = process.env.CORS_ORIGIN ?? "*";
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, OPTIONS",
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization",
    );
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  if (deps.jornalService) {
    app.use("/api/jornal", criarJornalRouter(deps.jornalService));
  }

  app.use(express.json({ limit: "300kb" }));

  if (deps.ticketService) {
    app.use("/api/tickets", criarTicketRouter(deps.ticketService));
  }

  async function serializarVotacao(votacao: VotacaoSemanal) {
    const votos = await Promise.all(
      votacao.getVotos().map(async (v) => {
        const autor = deps.usuarioRepo
          ? await deps.usuarioRepo.buscarPorId(v.userId)
          : null;
        return {
          userId: v.userId,
          usuarioNome: autor?.nome ?? `Usuário #${v.userId}`,
          filme: v.filme,
          justificativa: v.justificativa,
        };
      }),
    );

    return {
      id: votacao.id,
      status: votacao.getStatus(),
      nSelecionados: votacao.getNSelecionados(),
      aberta: votacao.estaAberta(),
      indicados: votacao.getIndicados(),
      usuariosQueIndicaram: [...votacao.getUsuariosQueIndicaram()],
      selecionados: votacao.getSelecionados(),
      votos,
      vencedor:
        votacao.getStatus() === "ENCERRADA"
          ? (votacao.filmeVencedor() ?? null)
          : null,
    };
  }

  app.get("/api", (_req: Request, res: Response) => {
    res.json({
      nome: "Filmático REST API",
      instituicao: "ICT-UNIFESP",
      status: "online",
    });
  });

  // --- Autenticação e Usuários ---

  app.post(
    "/api/auth/cadastro",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const nome = String(req.body?.nome ?? "");
        const email = String(req.body?.email ?? "");
        const senha = String(req.body?.senha ?? "");
        const usuario = await deps.authService.cadastrarMembro({
          nome,
          email,
          senha,
        });
        res.status(201).json({ usuario });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/auth/login",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const email = String(req.body?.email ?? "");
        const senha = String(req.body?.senha ?? "");
        const resultado = await deps.authService.login({ email, senha });
        res.json(resultado);
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/auth/logout",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        await deps.authService.obterUsuarioAutenticado(token);
        await deps.authService.logout(token);
        res.json({ mensagem: "Logout realizado com sucesso" });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.get(
    "/api/auth/me",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const usuario = await deps.authService.obterUsuarioAutenticado(token);
        res.json({ usuario });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/usuarios/promover",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const email = String(req.body?.email ?? "");
        const usuario = await deps.authService.promoverParaOrganizador(
          token,
          email,
        );
        res.json({ usuario });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.put(
    "/api/usuarios/perfil",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const corpo = req.body && typeof req.body === "object" ? req.body : {};
        const nome = corpo.nome !== undefined ? String(corpo.nome) : undefined;
        let fotoPerfil: string | null | undefined;
        if (corpo.fotoPerfil === null) {
          fotoPerfil = null;
        } else if (typeof corpo.fotoPerfil === "string") {
          fotoPerfil = corpo.fotoPerfil;
        } else if (corpo.fotoPerfil !== undefined) {
          res.status(400).json({ erro: "Foto de perfil inválida" });
          return;
        }

        const usuario = await deps.authService.atualizarPerfil(token, {
          nome,
          fotoPerfil,
        });
        res.json({ usuario });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.get(
    "/api/usuarios/:id/foto",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = Number(req.params.id);
        if (!Number.isInteger(userId) || userId <= 0) {
          res.status(400).json({ erro: "ID de usuário inválido" });
          return;
        }
        const foto = await deps.authService.obterFotoPerfil(userId);
        if (!foto) {
          res.status(404).json({ erro: "Foto de perfil não encontrada" });
          return;
        }
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.send(Buffer.from(foto));
      } catch (erro) {
        next(erro);
      }
    },
  );

  // --- Busca TMDB (Usuários autenticados: Curadoria e Menção no Jornal) ---

  app.get(
    "/api/tmdb/buscar",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        await deps.authService.obterUsuarioAutenticado(token);
        const query = String(req.query.q ?? "").trim();
        if (!query) {
          res.status(400).json({ erro: "Informe o parâmetro de busca 'q'" });
          return;
        }
        const filmes = await tmdb.buscarFilmes(query);
        res.json({ filmes });
      } catch (erro) {
        next(erro);
      }
    },
  );

  // --- Portfólio de Filmes ---

  app.get(
    "/api/portfolio",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const statusParam = String(
          req.query.status ?? "DISPONIVEL",
        ).toUpperCase();

        if (statusParam === "DISPONIVEL" || statusParam === "EXIBIDO") {
          const filmes = await deps.portfolioService.listarTodos(
            statusParam as StatusFilmePortfolio,
          );
          res.json({ filmes });
          return;
        }

        if (statusParam === "REMOVIDO") {
          const token = extrairBearerToken(req);
          const ator = await deps.authService.obterUsuarioAutenticado(token);
          if (!ehOrganizador(ator)) {
            res.status(403).json({
              erro: "Apenas organizadores podem listar filmes removidos",
            });
            return;
          }
          res.json({
            filmes: await deps.portfolioService.listarTodos("REMOVIDO"),
          });
          return;
        }

        if (statusParam === "TODOS") {
          const token = extrairBearerToken(req);
          let podeVerRemovidos = false;
          if (token) {
            try {
              const ator = await deps.authService.obterUsuarioAutenticado(token);
              podeVerRemovidos = ehOrganizador(ator);
            } catch {
              podeVerRemovidos = false;
            }
          }
          const todos = await deps.portfolioService.listarTodos();
          const filmes = podeVerRemovidos
            ? todos
            : todos.filter((f) => f.status !== "REMOVIDO");
          res.json({ filmes });
          return;
        }

        res.status(400).json({ erro: "Filtro de status inválido" });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/portfolio",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const tmdbId = Number(req.body?.tmdbId);
        if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
          res.status(400).json({ erro: "Informe um 'tmdbId' inteiro positivo" });
          return;
        }
        const ator = await deps.authService.obterUsuarioAutenticado(token);
        if (!ehOrganizador(ator)) {
          res.status(403).json({
            erro: "Apenas organizadores podem gerenciar o portfólio",
          });
          return;
        }
        const detalhes = await tmdb.buscarDetalhesFilmePorId(tmdbId);
        const filme = await deps.portfolioService.adicionarFilme(
          token,
          detalhes,
        );
        res.status(201).json({ filme });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.delete(
    "/api/portfolio/:tmdbId",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const tmdbId = Number(req.params.tmdbId);
        if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
          res.status(400).json({ erro: "ID de filme inválido" });
          return;
        }
        const filme = await deps.portfolioService.removerFilme(token, tmdbId);
        res.json({ filme });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/portfolio/:tmdbId/reativar",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const tmdbId = Number(req.params.tmdbId);
        if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
          res.status(400).json({ erro: "ID de filme inválido" });
          return;
        }
        const filme = await deps.portfolioService.reativarFilme(token, tmdbId);
        res.json({ filme });
      } catch (erro) {
        next(erro);
      }
    },
  );

  // --- Votação Semanal ---

  app.get(
    "/api/votacao/atual",
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const atual = await deps.votacaoService.obterVotacaoAtual();
        res.json({ votacao: atual ? await serializarVotacao(atual) : null });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.get(
    "/api/votacao/historico",
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const lista = await deps.votacaoService.listarHistorico();
        const votacoes = await Promise.all(
          lista.map((v) => serializarVotacao(v)),
        );
        res.json({ votacoes });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/votacao",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const nSelecionados = req.body?.nSelecionados !== undefined
          ? Number(req.body.nSelecionados)
          : undefined;
        const criada = await deps.votacaoService.criarVotacao(
          token,
          nSelecionados,
        );
        res.status(201).json({ votacao: await serializarVotacao(criada) });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/votacao/indicacoes",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const tmdbId = Number(req.body?.tmdbId);
        if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
          res.status(400).json({ erro: "Informe um 'tmdbId' válido" });
          return;
        }
        const filme = await deps.votacaoService.indicarFilme(token, tmdbId);
        const atual = await deps.votacaoService.obterVotacaoAtual();
        res.status(201).json({
          filme,
          votacao: atual ? await serializarVotacao(atual) : null,
        });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/votacao/sortear",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const selecionados = await deps.votacaoService.encerrarIndicacoes(
          token,
        );
        const atual = await deps.votacaoService.obterVotacaoAtual();
        res.json({
          selecionados,
          votacao: atual ? await serializarVotacao(atual) : null,
        });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/votacao/votos",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const filmeId = Number(req.body?.filmeId);
        const justificativa = String(req.body?.justificativa ?? "");
        if (!Number.isInteger(filmeId) || filmeId <= 0) {
          res.status(400).json({ erro: "Informe um 'filmeId' válido" });
          return;
        }
        await deps.votacaoService.votar(token, filmeId, justificativa);
        const atual = await deps.votacaoService.obterVotacaoAtual();
        res.status(201).json({
          votacao: atual ? await serializarVotacao(atual) : null,
        });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/votacao/encerrar",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const vencedor = (await deps.votacaoService.encerrarVotacao(token)) ??
          null;
        const atual = await deps.votacaoService.obterVotacaoAtual();
        res.json({
          vencedor,
          votacao: atual ? await serializarVotacao(atual) : null,
        });
      } catch (erro) {
        next(erro);
      }
    },
  );

  // Middleware global de tratamento de erros
  app.use((erro: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (erro && typeof erro === "object" && "type" in erro) {
      if (erro.type === "entity.too.large") {
        res.status(413).json({ erro: "Foto de perfil muito grande" });
        return;
      }
      if (erro.type === "entity.parse.failed") {
        res.status(400).json({ erro: "JSON inválido" });
        return;
      }
    }
    if (erro instanceof Error) {
      const status = statusHttpParaErro(erro.message);
      res.status(status).json({ erro: erro.message });
      return;
    }
    console.error(erro);
    res.status(500).json({ erro: "Erro interno do servidor" });
  });

  return app;
}
