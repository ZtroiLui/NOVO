import { AlertCircle, MessageCircle, RefreshCw } from "lucide-react";
import type { PaginaJornalDTO } from "@/api/client";
import { PublicacaoCard } from "@/components/PublicacaoCard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface Props {
  dados: PaginaJornalDTO | null;
  carregando: boolean;
  erro: string | null;
  carregar: (antes?: number) => Promise<void>;
  vazio: string;
  emDiscussao?: boolean;
}

export function JornalLista({ dados, carregando, erro, carregar, vazio, emDiscussao }: Props) {
  return <div className="flex flex-col gap-4" aria-busy={carregando}>
    {erro && <Alert variant="destructive"><AlertCircle /><AlertDescription>{erro}<Button type="button" variant="neutral" size="sm" className="mt-2 text-foreground" onClick={() => void carregar()}>Tentar novamente</Button></AlertDescription></Alert>}
    {dados?.publicacoes.map(p => <PublicacaoCard key={p.id} publicacao={p} emDiscussao={emDiscussao} />)}
    {!carregando && !erro && dados?.publicacoes.length === 0 && <Card size="sm" className="bg-sand"><CardContent className="flex items-center gap-3 text-sm text-brown"><MessageCircle className="size-5 shrink-0" />{vazio}</CardContent></Card>}
    {carregando && <p role="status" className="flex items-center gap-2 text-sm text-brown"><RefreshCw className="size-4 animate-spin" /> Carregando...</p>}
    {dados?.proximoCursor != null && <Button variant="neutral" className="self-center" disabled={carregando} onClick={() => void carregar(dados.proximoCursor!)}>Carregar mais</Button>}
  </div>;
}
