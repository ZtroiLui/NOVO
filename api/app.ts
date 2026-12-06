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
import type { PortfolioService } from "../services/portfolioService.ts";
import type { VotacaoService } from "../services/votacaoService.ts";

export interface TmdbApiProvider {
  buscarFilmes(nome: string): Promise<FilmeBusca[]>;
  buscarDetalhesFilmePorId(id: number): Promise<FilmeDetalhesTmdb>;
}

export interface AppDeps {
  readonly authService: AuthService;
  readonly portfolioService: PortfolioService;
  readonly votacaoService: VotacaoService;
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

  // Middleware simples de CORS para permitir conexão do front-end Vite
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = Deno.env.get("CORS_ORIGIN") ?? "*";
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

  app.use(express.json());

  function serializarVotacao(votacao: VotacaoSemanal) {
    const votos = votacao.getVotos().map((v) => {
      const autor = deps.usuarioRepo?.buscarPorId(v.userId);
      return {
        userId: v.userId,
        usuarioNome: autor?.nome ?? `Usuário #${v.userId}`,
        filme: v.filme,
        justificativa: v.justificativa,
      };
    });

    return {
      id: votacao.id,
      status: votacao.getStatus(),
      nSelecionados: votacao.getNSelecionados(),
      aberta: votacao.estaAberta(),
      indicados: votacao.getIndicados(),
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

  app.post("/api/auth/logout", (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = extrairBearerToken(req);
      deps.authService.obterUsuarioAutenticado(token);
      deps.authService.logout(token);
      res.json({ mensagem: "Logout realizado com sucesso" });
    } catch (erro) {
      next(erro);
    }
  });

  app.get("/api/auth/me", (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = extrairBearerToken(req);
      const usuario = deps.authService.obterUsuarioAutenticado(token);
      res.json({ usuario });
    } catch (erro) {
      next(erro);
    }
  });

  app.post(
    "/api/usuarios/promover",
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const email = String(req.body?.email ?? "");
        const usuario = deps.authService.promoverParaOrganizador(token, email);
        res.json({ usuario });
      } catch (erro) {
        next(erro);
      }
    },
  );

  // --- Busca TMDB (Curadoria Organizador) ---

  app.get(
    "/api/tmdb/buscar",
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const ator = deps.authService.obterUsuarioAutenticado(token);
        if (!ehOrganizador(ator)) {
          res.status(403).json({ erro: "Apenas organizadores podem buscar no TMDB" });
          return;
        }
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

  app.get("/api/portfolio", (req: Request, res: Response, next: NextFunction) => {
    try {
      const statusParam = String(req.query.status ?? "DISPONIVEL").toUpperCase();

      if (statusParam === "DISPONIVEL" || statusParam === "EXIBIDO") {
        const filmes = deps.portfolioService.listarTodos(
          statusParam as StatusFilmePortfolio,
        );
        res.json({ filmes });
        return;
      }

      if (statusParam === "REMOVIDO") {
        const token = extrairBearerToken(req);
        const ator = deps.authService.obterUsuarioAutenticado(token);
        if (!ehOrganizador(ator)) {
          res.status(403).json({
            erro: "Apenas organizadores podem listar filmes removidos",
          });
          return;
        }
        res.json({ filmes: deps.portfolioService.listarTodos("REMOVIDO") });
        return;
      }

      if (statusParam === "TODOS") {
        const token = extrairBearerToken(req);
        let podeVerRemovidos = false;
        if (token) {
          try {
            const ator = deps.authService.obterUsuarioAutenticado(token);
            podeVerRemovidos = ehOrganizador(ator);
          } catch {
            podeVerRemovidos = false;
          }
        }
        const todos = deps.portfolioService.listarTodos();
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
  });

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
        // Verifica permissão antes de chamar a API externa do TMDB
        const ator = deps.authService.obterUsuarioAutenticado(token);
        if (!ehOrganizador(ator)) {
          res.status(403).json({
            erro: "Apenas organizadores podem gerenciar o portfólio",
          });
          return;
        }
        const detalhes = await tmdb.buscarDetalhesFilmePorId(tmdbId);
        const filme = deps.portfolioService.adicionarFilme(token, detalhes);
        res.status(201).json({ filme });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.delete(
    "/api/portfolio/:tmdbId",
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const tmdbId = Number(req.params.tmdbId);
        if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
          res.status(400).json({ erro: "ID de filme inválido" });
          return;
        }
        const filme = deps.portfolioService.removerFilme(token, tmdbId);
        res.json({ filme });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/portfolio/:tmdbId/reativar",
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const tmdbId = Number(req.params.tmdbId);
        if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
          res.status(400).json({ erro: "ID de filme inválido" });
          return;
        }
        const filme = deps.portfolioService.reativarFilme(token, tmdbId);
        res.json({ filme });
      } catch (erro) {
        next(erro);
      }
    },
  );

  // --- Votação Semanal ---

  app.get("/api/votacao/atual", (_req: Request, res: Response, next: NextFunction) => {
    try {
      const atual = deps.votacaoService.obterVotacaoAtual();
      res.json({ votacao: atual ? serializarVotacao(atual) : null });
    } catch (erro) {
      next(erro);
    }
  });

  app.get(
    "/api/votacao/historico",
    (_req: Request, res: Response, next: NextFunction) => {
      try {
        const votacoes = deps.votacaoService
          .listarHistorico()
          .map((v) => serializarVotacao(v));
        res.json({ votacoes });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post("/api/votacao", (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = extrairBearerToken(req);
      const nSelecionados = req.body?.nSelecionados !== undefined
        ? Number(req.body.nSelecionados)
        : undefined;
      const criada = deps.votacaoService.criarVotacao(token, nSelecionados);
      res.status(201).json({ votacao: serializarVotacao(criada) });
    } catch (erro) {
      next(erro);
    }
  });

  app.post(
    "/api/votacao/indicacoes",
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const tmdbId = Number(req.body?.tmdbId);
        if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
          res.status(400).json({ erro: "Informe um 'tmdbId' válido" });
          return;
        }
        const filme = deps.votacaoService.indicarFilme(token, tmdbId);
        const atual = deps.votacaoService.obterVotacaoAtual();
        res.status(201).json({
          filme,
          votacao: atual ? serializarVotacao(atual) : null,
        });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/votacao/sortear",
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const selecionados = deps.votacaoService.encerrarIndicacoes(token);
        const atual = deps.votacaoService.obterVotacaoAtual();
        res.json({
          selecionados,
          votacao: atual ? serializarVotacao(atual) : null,
        });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/votacao/votos",
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const filmeId = Number(req.body?.filmeId);
        const justificativa = String(req.body?.justificativa ?? "");
        if (!Number.isInteger(filmeId) || filmeId <= 0) {
          res.status(400).json({ erro: "Informe um 'filmeId' válido" });
          return;
        }
        deps.votacaoService.votar(token, filmeId, justificativa);
        const atual = deps.votacaoService.obterVotacaoAtual();
        res.status(201).json({
          votacao: atual ? serializarVotacao(atual) : null,
        });
      } catch (erro) {
        next(erro);
      }
    },
  );

  app.post(
    "/api/votacao/encerrar",
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const token = extrairBearerToken(req);
        const vencedor = deps.votacaoService.encerrarVotacao(token) ?? null;
        const atual = deps.votacaoService.obterVotacaoAtual();
        res.json({
          vencedor,
          votacao: atual ? serializarVotacao(atual) : null,
        });
      } catch (erro) {
        next(erro);
      }
    },
  );

  // Middleware global de tratamento de erros (mesmo padrão do rpg-rest-api)
  app.use((erro: unknown, _req: Request, res: Response, _next: NextFunction) => {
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
