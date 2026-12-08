import * as React from "react";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { api } from "@/api/client";
import { JornalEditor } from "@/components/JornalEditor";
import { JornalLista } from "@/components/JornalLista";
import { PublicacaoCard } from "@/components/PublicacaoCard";
import { usePaginaJornal } from "@/lib/usePaginaJornal";

function Discussao({ id }: { id: number }) {
  const buscar = React.useCallback((antes?: number) => api.obterDiscussaoJornal(id, antes), [id]);
  const pagina = usePaginaJornal(buscar);
  return <section className="mx-auto flex max-w-3xl flex-col gap-5">
    <Link to="/jornal" className="inline-flex w-fit items-center gap-2 text-sm font-heading hover:underline"><ArrowLeft className="size-4" /> Voltar ao Jornal</Link>
    <h1 className="flex items-center gap-2 text-3xl font-heading"><MessageCircle className="size-7" /> Discussão</h1>
    {pagina.dados && <>
      <PublicacaoCard publicacao={pagina.dados.publicacao} emDiscussao />
      <JornalEditor resposta onPublicar={async dados => { await api.responderNoJornal(id, dados); await pagina.carregar(); }} />
      <h2 className="border-b-2 border-border pb-2 text-xl font-heading">Respostas ({pagina.dados.publicacao.quantidadeRespostas})</h2>
    </>}
    <JornalLista {...pagina} vazio="Ainda não há respostas. Inicie a discussão!" emDiscussao />
  </section>;
}

export function DiscussaoPage() {
  const { id } = useParams();
  const numero = Number(id);
  if (!Number.isSafeInteger(numero) || numero <= 0 || numero > 2147483647) return <p>Publicação inválida. <Link to="/jornal" className="underline">Voltar ao Jornal</Link></p>;
  return <Discussao key={numero} id={numero} />;
}
