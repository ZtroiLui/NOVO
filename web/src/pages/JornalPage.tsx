import { Newspaper, RefreshCw } from "lucide-react";
import { api } from "@/api/client";
import { JornalEditor } from "@/components/JornalEditor";
import { JornalLista } from "@/components/JornalLista";
import { Button } from "@/components/ui/button";
import { usePaginaJornal } from "@/lib/usePaginaJornal";

export function JornalPage() {
  const pagina = usePaginaJornal(api.listarJornal);
  return <section className="mx-auto flex max-w-3xl flex-col gap-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="mb-2 inline-flex items-center gap-2 rounded-base border-2 border-border bg-main px-3 py-1 font-mono text-xs uppercase"><Newspaper className="size-4" /> Cineclube ICT-UNIFESP</div>
        <h1 className="text-3xl font-heading tracking-tight sm:text-4xl">Jornal do Filmático</h1>
        <p className="mt-2 text-sm text-brown sm:text-base">Opiniões, críticas e conversas de quem vive o cinema.</p>
      </div>
      <Button variant="neutral" size="sm" disabled={pagina.carregando} onClick={() => void pagina.carregar()}><RefreshCw /> Atualizar</Button>
    </div>
    <JornalEditor onPublicar={async dados => { await api.publicarNoJornal(dados); await pagina.carregar(); }} />
    <div className="flex items-center justify-between border-b-2 border-border pb-2"><h2 className="font-heading text-xl">Últimas publicações</h2><span className="font-mono text-xs text-brown">Mais recentes</span></div>
    <JornalLista {...pagina} vazio="O Jornal ainda está vazio. Seja a primeira pessoa a publicar!" />
  </section>;
}
