// @ts-types="npm:@types/express@4.17.21"
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { ErroTicket, type TicketService } from "../services/ticketService.ts";

function inteiroPositivo(valor: unknown): number {
  if (typeof valor !== "string" || !/^\d+$/.test(valor)) {
    throw new ErroTicket(400, "Identificador inválido.");
  }
  const n = Number(valor);
  if (!Number.isSafeInteger(n) || n < 1 || n > 2147483647) {
    throw new ErroTicket(400, "Identificador inválido.");
  }
  return n;
}

function token(req: Request): string {
  const header = req.headers.authorization ?? "";
  return header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
}

function rota(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

export function criarTicketRouter(service: TicketService) {
  const router = express.Router();

  router.get(
    "/usuario/:userId",
    rota(async (req, res) => {
      const tickets = await service.listarTicketsDoUsuario(
        inteiroPositivo(req.params.userId),
      );
      res.json({ tickets });
    }),
  );

  router.post(
    "/resgatar",
    rota(async (req, res) => {
      const codigo = String(req.body?.codigo ?? "");
      const ticket = await service.resgatarTicketPorCodigo(token(req), codigo);
      res.status(201).json({ ticket });
    }),
  );

  router.get(
    "/sessoes/:votacaoId",
    rota(async (req, res) => {
      const detalhes = await service.obterDetalhesSessaoOrganizador(
        token(req),
        inteiroPositivo(req.params.votacaoId),
      );
      res.json(detalhes);
    }),
  );

  router.post(
    "/sessoes/:votacaoId",
    rota(async (req, res) => {
      const codigo =
        req.body?.codigo !== undefined ? String(req.body.codigo) : undefined;
      const sessao = await service.abrirSessaoPresencial(
        token(req),
        inteiroPositivo(req.params.votacaoId),
        codigo,
      );
      res.status(201).json({ sessao });
    }),
  );

  router.put(
    "/sessoes/:votacaoId/status",
    rota(async (req, res) => {
      if (typeof req.body?.ativa !== "boolean") {
        throw new ErroTicket(400, "Informe o campo booleano 'ativa'.");
      }
      const sessao = await service.alterarStatusSessao(
        token(req),
        inteiroPositivo(req.params.votacaoId),
        req.body.ativa,
      );
      res.json({ sessao });
    }),
  );

  router.post(
    "/sessoes/:votacaoId/presencas",
    rota(async (req, res) => {
      const email = String(req.body?.email ?? "");
      const ticket = await service.registrarPresenca(
        token(req),
        inteiroPositivo(req.params.votacaoId),
        email,
      );
      res.status(201).json({ ticket });
    }),
  );

  router.use(
    (erro: unknown, _req: Request, res: Response, _next: NextFunction) => {
      if (erro instanceof ErroTicket) {
        res.status(erro.status).json({ erro: erro.message });
        return;
      }
      console.error(erro);
      res
        .status(500)
        .json({ erro: "Não foi possível concluir a operação de tickets." });
    },
  );

  return router;
}
