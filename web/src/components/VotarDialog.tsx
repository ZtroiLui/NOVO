import { AlertCircle, Film, Send } from "lucide-react";
import * as React from "react";
import type { TmdbMovie } from "@/api/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface VotarDialogProps {
  filme: TmdbMovie | null;
  aberto: boolean;
  onFechar: () => void;
  onConfirmar: (filmeId: number, justificativa: string) => Promise<void>;
}

export function VotarDialog({
  filme,
  aberto,
  onFechar,
  onConfirmar,
}: VotarDialogProps) {
  const [justificativa, setJustificativa] = React.useState("");
  const [erro, setErro] = React.useState<string | null>(null);
  const [enviando, setEnviando] = React.useState(false);

  React.useEffect(() => {
    if (aberto) {
      setJustificativa("");
      setErro(null);
    }
  }, [aberto, filme?.id]);

  if (!filme) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!filme || enviando) return;
    if (!justificativa.trim()) {
      setErro("Escreva uma justificativa explicando sua escolha.");
      return;
    }

    setErro(null);
    setEnviando(true);
    try {
      await onConfirmar(filme.id, justificativa);
      onFechar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao registrar voto");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(open) => !open && onFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Confirmar voto</DialogTitle>
          <DialogDescription>
            Conte para a galera por que este filme merece ser o escolhido da
            semana.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-4 rounded-base border-2 border-border bg-sand p-3">
          <div className="h-20 w-14 shrink-0 overflow-hidden rounded-base border-2 border-border bg-secondary-background">
            {filme.poster_path ? (
              <img
                src={filme.poster_path}
                alt={filme.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-brown">
                <Film className="size-5" />
              </div>
            )}
          </div>
          <div>
            <span className="block font-mono text-xs text-brown">
              Filme escolhido
            </span>
            <span className="text-lg font-heading">{filme.title}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {erro && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="justificativa">Sua justificativa *</Label>
            <Textarea
              id="justificativa"
              placeholder="Ex.: Tem uma fotografia incrível e rende um ótimo debate depois da sessão!"
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              rows={4}
              required
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="neutral"
              onClick={onFechar}
              disabled={enviando}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              <Send />
              {enviando ? "Enviando..." : "Confirmar voto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
