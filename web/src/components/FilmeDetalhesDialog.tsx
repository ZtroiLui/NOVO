import { Calendar, Clapperboard, Film, Sparkles } from "lucide-react";
import type { FilmePortfolio } from "@/api/client";
import { badgePorStatus } from "@/components/FilmeCard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface FilmeDetalhesDialogProps {
  filme: FilmePortfolio | null;
  aberto: boolean;
  onFechar: () => void;
  podeIndicar?: boolean;
  indicacaoDesabilitada?: boolean;
  textoBotaoIndicar?: string;
  onIndicar?: (filme: FilmePortfolio) => void;
}

export function FilmeDetalhesDialog({
  filme,
  aberto,
  onFechar,
  podeIndicar = false,
  indicacaoDesabilitada = false,
  textoBotaoIndicar,
  onIndicar,
}: FilmeDetalhesDialogProps) {
  if (!filme) return null;

  return (
    <Dialog open={aberto} onOpenChange={(open) => !open && onFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2">
            {badgePorStatus(filme.status)}
            <span className="font-mono text-xs text-brown">
              TMDB #{filme.tmdbId}
            </span>
          </div>
          <DialogTitle className="text-2xl">{filme.titulo}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-4 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Clapperboard className="size-4" />
              {filme.diretor ?? "Diretor não informado"}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Calendar className="size-4" />
              {filme.dataLancamento ?? "Data não informada"}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
          <div className="aspect-[2/3] overflow-hidden rounded-base border-2 border-border bg-sand">
            {filme.poster ? (
              <img
                src={filme.poster}
                alt={`Pôster de ${filme.titulo}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-brown">
                <Film className="size-8" />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-heading uppercase tracking-wide text-brown">
              Sinopse
            </h4>
            <p className="text-sm leading-relaxed text-foreground">
              {filme.sinopse || "Sem sinopse cadastrada para este filme."}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="neutral" onClick={onFechar}>
            Fechar
          </Button>
          {podeIndicar && onIndicar && filme.status === "DISPONIVEL" && (
            <Button
              disabled={indicacaoDesabilitada}
              onClick={() => onIndicar(filme)}
            >
              <Sparkles />
              {textoBotaoIndicar ?? "Indicar para esta semana"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
