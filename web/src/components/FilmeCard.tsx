import { Calendar, Clapperboard, Film } from "lucide-react";
import type { FilmePortfolio, StatusFilmePortfolio } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";

interface FilmeCardProps {
  filme: FilmePortfolio;
  onVerDetalhes: (filme: FilmePortfolio) => void;
  acao?: React.ReactNode;
}

export function badgePorStatus(status: StatusFilmePortfolio) {
  if (status === "DISPONIVEL") {
    return <Badge variant="default">Disponível</Badge>;
  }
  if (status === "EXIBIDO") {
    return <Badge variant="sand">Já exibido</Badge>;
  }
  return <Badge variant="brown">Removido</Badge>;
}

export function formatarAno(data: string | null): string {
  if (!data) return "Ano N/A";
  return data.slice(0, 4);
}

export function FilmeCard({ filme, onVerDetalhes, acao }: FilmeCardProps) {
  return (
    <Card className="overflow-hidden p-0 gap-0">
      <button
        type="button"
        onClick={() => onVerDetalhes(filme)}
        className="group relative aspect-[2/3] w-full cursor-pointer overflow-hidden border-b-2 border-border bg-sand text-left"
      >
        {filme.poster ? (
          <img
            src={filme.poster}
            alt={`Pôster de ${filme.titulo}`}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-brown">
            <Film className="size-10" />
            <span className="text-xs font-mono">Sem pôster</span>
          </div>
        )}
        <div className="absolute top-2.5 left-2.5">
          {badgePorStatus(filme.status)}
        </div>
      </button>

      <CardContent className="flex flex-1 flex-col gap-1.5 p-4">
        <button
          type="button"
          onClick={() => onVerDetalhes(filme)}
          className="cursor-pointer text-left font-heading text-base leading-snug hover:underline line-clamp-2"
        >
          {filme.titulo}
        </button>

        <div className="mt-auto flex flex-col gap-1 pt-2 text-xs text-brown">
          <span className="flex items-center gap-1.5 truncate">
            <Clapperboard className="size-3.5 shrink-0" />
            {filme.diretor ?? "Diretor não informado"}
          </span>
          <span className="flex items-center gap-1.5 font-mono">
            <Calendar className="size-3.5 shrink-0" />
            {formatarAno(filme.dataLancamento)}
          </span>
        </div>
      </CardContent>

      {acao && (
        <CardFooter className="border-t-2 border-border bg-background p-3">
          {acao}
        </CardFooter>
      )}
    </Card>
  );
}
