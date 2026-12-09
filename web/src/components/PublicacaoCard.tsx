import { ExternalLink, Film, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { type PublicacaoJornalDTO, urlImagemJornal } from "@/api/client";
import { AvatarUsuario } from "@/components/AvatarUsuario";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";

export function formatarDataJornal(data: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(data));
}

export function PublicacaoCard({ publicacao, emDiscussao = false }: { publicacao: PublicacaoJornalDTO; emDiscussao?: boolean }) {
  const { autor, texto, id, paiId, criadaEm, quantidadeImagens, quantidadeRespostas, filmeMencionado } = publicacao;
  return (
    <Card size="sm" className="gap-3">
      <CardHeader>
        <div className="flex items-start gap-3">
          <Link to={`/perfil/${autor.id}`} aria-label={`Perfil de ${autor.nome}`} className="shrink-0">
            <AvatarUsuario
              userId={autor.id}
              nome={autor.nome}
              fotoAtualizadaEm={autor.fotoPerfilAtualizadaEm}
              tamanho="md"
            />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/perfil/${autor.id}`} className="break-words font-heading hover:underline">{autor.nome}</Link>
              {autor.papel === "organizador" && <Badge variant="brown">Organizador</Badge>}
              {paiId !== null && <Badge variant="sand">Resposta</Badge>}
            </div>
            <time dateTime={criadaEm} className="font-mono text-xs text-brown">{formatarDataJornal(criadaEm)}</time>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {paiId !== null && !emDiscussao && <Link className="text-xs text-brown underline" to={`/jornal/${paiId}`}>Em resposta a uma publicação · ver discussão</Link>}
        {texto && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed sm:text-base">{texto}</p>}
        {filmeMencionado && (
          <a
            href={`https://www.themoviedb.org/movie/${filmeMencionado.tmdbId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-3 rounded-base border-2 border-border bg-sand p-2.5 transition-colors hover:bg-main"
          >
            <div className="h-16 w-11 shrink-0 overflow-hidden rounded-base border-2 border-border bg-secondary-background">
              {filmeMencionado.poster ? (
                <img
                  src={filmeMencionado.poster}
                  alt={`Pôster de ${filmeMencionado.titulo}`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-brown">
                  <Film className="size-4" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase text-brown">
                <Film className="size-3" /> Filme mencionado · TMDB
              </span>
              <span className="mt-0.5 block truncate font-heading text-sm group-hover:underline">
                {filmeMencionado.titulo}
              </span>
            </div>
            <ExternalLink className="mr-1 size-4 shrink-0 text-brown" />
          </a>
        )}
        {quantidadeImagens > 0 && <div className={`grid gap-2 ${quantidadeImagens > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {Array.from({ length: quantidadeImagens }, (_, ordem) => {
            const src = urlImagemJornal(id, ordem);
            return <a key={ordem} href={src} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-base border-2 border-border bg-sand" aria-label={`Abrir foto ${ordem + 1} em outra aba`}><img src={src} alt={`Foto ${ordem + 1} da publicação de ${autor.nome}`} loading="lazy" className="max-h-[420px] w-full object-contain" /></a>;
          })}
        </div>}
      </CardContent>
      {!emDiscussao && paiId === null && (
        <CardFooter className="justify-center border-t-2 border-border pt-4">
          <Link
            to={`/jornal/${id}`}
            className="inline-flex items-center justify-center gap-2 rounded-base border-2 border-border bg-sand px-4 py-2 text-sm font-heading transition-colors hover:bg-main focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MessageCircle className="size-4" />
            {quantidadeRespostas} {quantidadeRespostas === 1 ? "resposta" : "respostas"} · Responder
          </Link>
        </CardFooter>
      )}
    </Card>
  );
}
