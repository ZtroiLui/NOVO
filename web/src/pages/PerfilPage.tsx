import * as React from "react";
import { ArrowLeft, Calendar, UserRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { api } from "@/api/client";
import { JornalLista } from "@/components/JornalLista";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { usePaginaJornal } from "@/lib/usePaginaJornal";

function Perfil({ id }: { id: number }) {
  const { usuario } = useAuth();
  const buscar = React.useCallback((antes?: number) => api.obterPerfilJornal(id, antes), [id]);
  const pagina = usePaginaJornal(buscar);
  const perfil = pagina.dados?.perfil;
  return <section className="mx-auto flex max-w-3xl flex-col gap-5">
    <Link to="/jornal" className="inline-flex w-fit items-center gap-2 text-sm font-heading hover:underline"><ArrowLeft className="size-4" /> Jornal</Link>
    {perfil && <>
      <Card className="overflow-hidden gap-0 py-0">
        <div className="border-b-2 border-border bg-main px-6 py-4 font-mono text-xs uppercase">{usuario?.id === id ? "Meu perfil" : "Perfil de cinéfilo"} · Filmático</div>
        <CardContent className="flex flex-wrap items-center gap-4 p-6">
          <div className="flex size-20 shrink-0 items-center justify-center rounded-base border-2 border-border bg-sand shadow-shadow"><UserRound className="size-10" /></div>
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-3xl font-heading">{perfil.nome}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3"><Badge variant={perfil.papel === "organizador" ? "brown" : "sand"}>{perfil.papel}</Badge><span className="inline-flex items-center gap-1 text-xs text-brown"><Calendar className="size-4" /> Desde {new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(perfil.criadoEm))}</span></div>
          </div>
        </CardContent>
      </Card>
      <div className="border-b-2 border-border pb-2"><h2 className="text-xl font-heading">Atividade no Jornal</h2><p className="text-sm text-brown">Publicações e respostas, das mais recentes às mais antigas.</p></div>
    </>}
    <JornalLista {...pagina} vazio="Nenhuma publicação ou resposta no Jornal ainda." />
  </section>;
}

export function PerfilPage() {
  const { id } = useParams();
  const numero = Number(id);
  if (!Number.isSafeInteger(numero) || numero <= 0 || numero > 2147483647) return <p>Perfil inválido. <Link to="/jornal" className="underline">Voltar ao Jornal</Link></p>;
  return <Perfil key={numero} id={numero} />;
}
