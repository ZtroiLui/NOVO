import {
  Calendar,
  Crown,
  Film,
  Flame,
  Newspaper,
  Sparkles,
  Star,
  Ticket,
} from "lucide-react";
import type { SeloTicket, TicketDTO } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

interface ConfigVisualSelo {
  readonly titulo: string;
  readonly descricao: string;
  readonly faixa: string;
  readonly lateral: string;
  readonly icone: typeof Ticket;
}

const VISUAL_SELO: Record<SeloTicket, ConfigVisualSelo> = {
  CURADOR: {
    titulo: "Edição Curador",
    descricao: "Você indicou o filme vencedor",
    faixa: "bg-amber-300 text-foreground",
    lateral: "bg-amber-200",
    icone: Crown,
  },
  CRITICO: {
    titulo: "Edição Crítico",
    descricao: "Voz ativa no Jornal",
    faixa: "bg-purple-300 text-foreground",
    lateral: "bg-purple-200",
    icone: Newspaper,
  },
  MARATONISTA: {
    titulo: "Edição Maratonista",
    descricao: "Frequentador assíduo · 3+ sessões",
    faixa: "bg-emerald-300 text-foreground",
    lateral: "bg-emerald-200",
    icone: Flame,
  },
  PROFETA: {
    titulo: "Edição Profeta",
    descricao: "Votou no filme vencedor",
    faixa: "bg-sky-300 text-foreground",
    lateral: "bg-sky-200",
    icone: Sparkles,
  },
  ESTREANTE: {
    titulo: "Edição Estreante",
    descricao: "Primeira sessão no cineclube",
    faixa: "bg-rose-300 text-foreground",
    lateral: "bg-rose-200",
    icone: Star,
  },
  PLATEIA: {
    titulo: "Plateia",
    descricao: "Presença confirmada",
    faixa: "bg-sand text-foreground",
    lateral: "bg-sand",
    icone: Ticket,
  },
};

function formatarDataTicket(data: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
  }).format(new Date(data));
}

export function TicketCard({ ticket }: { ticket: TicketDTO }) {
  const { filme, votacaoId, codigoTicket, selo, obtidoEm } = ticket;
  const visual = VISUAL_SELO[selo] ?? VISUAL_SELO.PLATEIA;
  const IconeSelo = visual.icone;

  return (
    <Card className="overflow-hidden p-0 gap-0">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b-2 border-border px-3 py-2 ${visual.faixa}`}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-heading uppercase tracking-wide">
          <IconeSelo className="size-3.5" />
          {visual.titulo}
        </span>
        <span className="font-mono text-xs">{codigoTicket}</span>
      </div>

      <div className="flex flex-col sm:flex-row">
        <div
          className={`flex items-center gap-3 border-b-2 border-border p-3 sm:w-28 sm:shrink-0 sm:flex-col sm:justify-center sm:border-r-2 sm:border-b-0 ${visual.lateral}`}
        >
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
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default" className="font-mono text-xs">
                <Ticket className="size-3.5" />
                Sessão #{votacaoId}
              </Badge>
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
              {formatarDataTicket(obtidoEm)}
            </span>
            <span className="font-heading text-foreground">
              {visual.descricao}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
