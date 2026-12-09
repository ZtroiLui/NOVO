// @ts-types="npm:@types/express@4.17.21"
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { Buffer } from "node:buffer";
import { ErroJornal, type JornalService } from "../services/jornalService.ts";

function inteiro(valor: unknown, minimo = 1): number {
  if (typeof valor !== "string" || !/^\d+$/.test(valor)) throw new ErroJornal(400, "Identificador inválido.");
  const n = Number(valor);
  if (!Number.isSafeInteger(n) || n < minimo || n > 2147483647) throw new ErroJornal(400, "Identificador inválido.");
  return n;
}

function cursor(req: Request): number | undefined {
  return req.query.antes === undefined ? undefined : inteiro(req.query.antes);
}

function token(req: Request): string {
  const header = req.headers.authorization ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

function entrada(
  req: Request,
): { texto?: unknown; imagens?: unknown; filmeMencionado?: unknown } {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    throw new ErroJornal(400, "Envie um objeto JSON.");
  }
  return {
    texto: req.body.texto,
    imagens: req.body.imagens,
    filmeMencionado: req.body.filmeMencionado,
  };
}

function rota(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };
}

export function criarJornalRouter(service: JornalService) {
  const router = express.Router();
  // Apenas o Jornal aceita JSON maior, necessário para as fotos comprimidas.
  router.use(express.json({ limit: "1200kb" }));
  router.get("/", rota(async (req, res) => { res.json(await service.listarJornal(cursor(req))); }));
  router.post("/", rota(async (req, res) => {
    res.status(201).json({ publicacao: await service.publicar(token(req), entrada(req)) });
  }));
  router.get("/perfis/:id", rota(async (req, res) => { res.json(await service.obterPerfil(inteiro(req.params.id), cursor(req))); }));
  router.get("/:id/imagens/:ordem", rota(async (req, res) => {
    const imagem = await service.obterImagem(inteiro(req.params.id), inteiro(req.params.ordem, 0));
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(Buffer.from(imagem));
  }));
  router.get("/:id", rota(async (req, res) => { res.json(await service.obterDiscussao(inteiro(req.params.id), cursor(req))); }));
  router.post("/:id/respostas", rota(async (req, res) => {
    res.status(201).json({ publicacao: await service.publicar(token(req), entrada(req), inteiro(req.params.id)) });
  }));
  router.use((erro: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (erro instanceof ErroJornal) { res.status(erro.status).json({ erro: erro.message }); return; }
    if (erro && typeof erro === "object" && "type" in erro) {
      if (erro.type === "entity.too.large") { res.status(413).json({ erro: "Fotos muito grandes." }); return; }
      if (erro.type === "entity.parse.failed") { res.status(400).json({ erro: "JSON inválido." }); return; }
    }
    console.error(erro);
    res.status(500).json({ erro: "Não foi possível concluir a operação no Jornal." });
  });
  return router;
}
