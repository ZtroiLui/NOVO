import { MessageCircle, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { type PublicacaoJornalDTO, urlImagemJornal } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";

export function formatarDataJornal(data: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(data));
}

export function PublicacaoCard({ publicacao, emDiscussao = false }: { publicacao: PublicacaoJornalDTO; emDiscussao?: boolean }) {
  const { autor, texto, id, paiId, criadaEm, quantidadeImagens, quantidadeRespostas } = publicacao;
  return (
    <Card size="sm" className="gap-3">
      <CardHeader>
        <div className="flex items-start gap-3">
          <Link to={`/perfil/${autor.id}`} aria-label={`Perfil de ${autor.nome}`} className="flex size-10 shrink-0 items-center justify-center rounded-base border-2 border-border bg-sand"><UserRound className="size-5" /></Link>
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
        {quantidadeImagens > 0 && <div className={`grid gap-2 ${quantidadeImagens > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {Array.from({ length: quantidadeImagens }, (_, ordem) => {
            const src = urlImagemJornal(id, ordem);
            return <a key={ordem} href={src} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-base border-2 border-border bg-sand" aria-label={`Abrir foto ${ordem + 1} em outra aba`}><img src={src} alt={`Foto ${ordem + 1} da publicação de ${autor.nome}`} loading="lazy" className="max-h-[420px] w-full object-contain" /></a>;
          })}
        </div>}
      </CardContent>
      {!emDiscussao && paiId === null && <CardFooter className="border-t-2 border-border">
        <Link to={`/jornal/${id}`} className="inline-flex items-center gap-2 rounded-base border-2 border-border bg-sand px-3 py-1.5 text-sm font-heading hover:bg-main focus-visible:ring-2 focus-visible:ring-ring"><MessageCircle className="size-4" /> {quantidadeRespostas} {quantidadeRespostas === 1 ? "resposta" : "respostas"} · Responder</Link>
      </CardFooter>}
    </Card>
  );
}
