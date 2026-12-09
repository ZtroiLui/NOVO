import { Calendar, Film, Ticket } from "lucide-react";
import type { TicketDTO } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

function formatarDataTicket(data: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
  }).format(new Date(data));
}

export function TicketCard({ ticket }: { ticket: TicketDTO }) {
  const { filme, votacaoId, codigoTicket, obtidoEm } = ticket;

  return (
    <Card className="overflow-hidden p-0 gap-0">
      <div className="flex flex-col sm:flex-row">
        <div className="flex items-center gap-3 border-b-2 border-border bg-sand p-3 sm:w-28 sm:shrink-0 sm:flex-col sm:justify-center sm:border-r-2 sm:border-b-0">
          <div className="h-24 w-16 shrink-0 overflow-hidden rounded-base border-2 border-border bg-background sm:h-28 sm:w-20">
            {filme.poster ? (
              <img
                src={filme.poster}
                alt={filme.titulo}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-brown">
                <Film className="size-6" />
              </div>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="default" className="font-mono text-xs">
                <Ticket className="size-3.5" />
                Sessão #{votacaoId}
              </Badge>
              <span className="font-mono text-xs text-brown">
                {codigoTicket}
              </span>
            </div>
            <h3 className="break-words text-lg font-heading leading-snug">
              {filme.titulo}
            </h3>
            {filme.diretor && (
              <p className="text-xs text-brown">Dir.: {filme.diretor}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-border pt-2 text-xs text-brown">
            <span className="inline-flex items-center gap-1">
              <Calendar className="size-3.5" />
              Presença em {formatarDataTicket(obtidoEm)}
            </span>
            <Badge variant="sand">Vencedor da votação</Badge>
          </div>
        </div>
      </div>
    </Card>
  );
}
