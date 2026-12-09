import { AlertCircle, Film, ImagePlus, Search, Send, X } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";
import {
  api,
  type FilmeBusca,
  type FilmeMencionadoJornalDTO,
  type NovaPublicacaoDTO,
} from "@/api/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { prepararImagemJornal } from "@/lib/imagemJornal";

const MAX_TEXTO = 1000;
const MAX_FOTOS = 3;
const MAX_RESULTADOS_TMDB = 6;

interface Props {
  resposta?: boolean;
  onPublicar: (dados: NovaPublicacaoDTO) => Promise<void>;
}

export function JornalEditor({ resposta = false, onPublicar }: Props) {
  const { usuario, carregando } = useAuth();
  const [texto, setTexto] = React.useState("");
  const [imagens, setImagens] = React.useState<string[]>([]);
  const [filmeMencionado, setFilmeMencionado] =
    React.useState<FilmeMencionadoJornalDTO | null>(null);
  const [buscaFilmeAberta, setBuscaFilmeAberta] = React.useState(false);
  const [termoFilme, setTermoFilme] = React.useState("");
  const [resultadosFilme, setResultadosFilme] = React.useState<FilmeBusca[]>([]);
  const [buscandoFilme, setBuscandoFilme] = React.useState(false);
  const [erroBuscaFilme, setErroBuscaFilme] = React.useState<string | null>(
    null,
  );
  const [erro, setErro] = React.useState<string | null>(null);
  const [enviando, setEnviando] = React.useState(false);
  const [preparando, setPreparando] = React.useState(false);
  const arquivoRef = React.useRef<HTMLInputElement>(null);
  const campoId = React.useId();
  const ocupado = enviando || preparando;
  const total = Array.from(texto).length;
  const podeEnviar = !ocupado && total <= MAX_TEXTO &&
    Boolean(texto.trim() || imagens.length > 0 || filmeMencionado);
  const identidade = usuario?.id;

  React.useEffect(() => {
    setTexto("");
    setImagens([]);
    setFilmeMencionado(null);
    setBuscaFilmeAberta(false);
    setTermoFilme("");
    setResultadosFilme([]);
    setErroBuscaFilme(null);
    setErro(null);
  }, [identidade]);

  async function buscarFilmesTmdb() {
    const query = termoFilme.trim();
    if (!query || buscandoFilme) return;
    setErroBuscaFilme(null);
    setBuscandoFilme(true);
    try {
      const res = await api.buscarNoTmdb(query);
      setResultadosFilme(res.filmes.slice(0, MAX_RESULTADOS_TMDB));
      if (res.filmes.length === 0) {
        setErroBuscaFilme("Nenhum filme encontrado no TMDB com esse termo.");
      }
    } catch (err) {
      setErroBuscaFilme(
        err instanceof Error ? err.message : "Erro ao buscar filmes no TMDB.",
      );
    } finally {
      setBuscandoFilme(false);
    }
  }

  function selecionarFilme(filme: FilmeBusca) {
    setFilmeMencionado({
      tmdbId: filme.id,
      titulo: filme.titulo,
      poster: filme.poster,
    });
    setBuscaFilmeAberta(false);
    setTermoFilme("");
    setResultadosFilme([]);
    setErroBuscaFilme(null);
  }

  async function adicionarFotos(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!arquivos.length) return;
    if (arquivos.length + imagens.length > MAX_FOTOS) {
      setErro(`Você pode adicionar até ${MAX_FOTOS} fotos.`); return;
    }
    setErro(null); setPreparando(true);
    try {
      const novas: string[] = [];
      for (const arquivo of arquivos) novas.push(await prepararImagemJornal(arquivo));
      setImagens(anteriores => [...anteriores, ...novas].slice(0, MAX_FOTOS));
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao preparar as fotos.");
    } finally { setPreparando(false); }
  }

  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    if (!usuario || !podeEnviar) return;
    setErro(null); setEnviando(true);
    try {
      await onPublicar({ texto, imagens, filmeMencionado });
      setTexto("");
      setImagens([]);
      setFilmeMencionado(null);
      setBuscaFilmeAberta(false);
      setTermoFilme("");
      setResultadosFilme([]);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao publicar.");
    } finally { setEnviando(false); }
  }

  if (carregando) return null;
  if (!usuario) return (
    <Card size="sm" className="bg-sand">
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">Entre na sua conta para participar da conversa.</p>
        <Link to="/login"><Button size="sm">Entrar</Button></Link>
      </CardContent>
    </Card>
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{resposta ? "Sua resposta" : "O que você anda assistindo?"}</CardTitle>
        <p className="text-sm text-brown">{resposta ? "Continue a discussão com a sua opinião." : "Compartilhe uma opinião, uma descoberta ou uma cena que ficou na memória."}</p>
      </CardHeader>
      <CardContent>
        <form onSubmit={publicar} className="flex flex-col gap-3">
          {erro && <Alert variant="destructive"><AlertCircle /><AlertDescription>{erro}</AlertDescription></Alert>}
          <Label htmlFor={campoId}>{resposta ? "Escreva uma resposta" : "Sua publicação"}</Label>
          <Textarea id={campoId} rows={4} value={texto} disabled={ocupado} onChange={e => setTexto(e.target.value)} placeholder={resposta ? "O que você acha?" : "O cinema dá assunto..."} />
          {imagens.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {imagens.map((imagem, i) => <div key={i} className="relative overflow-hidden rounded-base border-2 border-border bg-sand">
              <img src={imagem} alt={`Prévia da foto ${i + 1}`} className="aspect-video w-full object-contain" />
              <Button type="button" size="icon" variant="neutral" className="absolute right-1 top-1 size-8" disabled={ocupado} aria-label={`Remover foto ${i + 1}`} onClick={() => setImagens(atual => atual.filter((_, index) => index !== i))}><X /></Button>
            </div>)}
          </div>}
          {filmeMencionado && (
            <div className="flex items-center gap-3 rounded-base border-2 border-border bg-sand p-2.5">
              <div className="h-14 w-10 shrink-0 overflow-hidden rounded-base border-2 border-border bg-secondary-background">
                {filmeMencionado.poster ? (
                  <img
                    src={filmeMencionado.poster}
                    alt={filmeMencionado.titulo}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-brown">
                    <Film className="size-4" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="block font-mono text-[11px] uppercase text-brown">
                  Filme mencionado
                </span>
                <span className="block truncate text-sm font-heading">
                  {filmeMencionado.titulo}
                </span>
              </div>
              <Button
                type="button"
                size="icon"
                variant="neutral"
                className="size-8 shrink-0"
                disabled={ocupado}
                aria-label="Remover filme mencionado"
                onClick={() => setFilmeMencionado(null)}
              >
                <X />
              </Button>
            </div>
          )}

          {buscaFilmeAberta && (
            <div className="flex flex-col gap-3 rounded-base border-2 border-border bg-sand p-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  placeholder="Digite o nome do filme (TMDB)..."
                  value={termoFilme}
                  disabled={buscandoFilme || ocupado}
                  onChange={(e) => setTermoFilme(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void buscarFilmesTmdb();
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={buscandoFilme || !termoFilme.trim()}
                  onClick={() => void buscarFilmesTmdb()}
                >
                  <Search />
                  {buscandoFilme ? "Buscando..." : "Buscar"}
                </Button>
              </div>

              {erroBuscaFilme && (
                <p className="text-xs text-red-700">{erroBuscaFilme}</p>
              )}

              {resultadosFilme.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {resultadosFilme.map((filme) => (
                    <button
                      key={filme.id}
                      type="button"
                      onClick={() => selecionarFilme(filme)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-base border-2 border-border bg-secondary-background p-2 text-left transition-colors hover:bg-main"
                    >
                      <div className="h-12 w-8 shrink-0 overflow-hidden rounded-base border border-border bg-sand">
                        {filme.poster ? (
                          <img
                            src={filme.poster}
                            alt={filme.titulo}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-brown">
                            <Film className="size-3.5" />
                          </div>
                        )}
                      </div>
                      <span className="line-clamp-2 text-xs font-heading">
                        {filme.titulo}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <input ref={arquivoRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple hidden onChange={adicionarFotos} disabled={ocupado} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="neutral" size="sm" disabled={ocupado || imagens.length >= MAX_FOTOS} onClick={() => arquivoRef.current?.click()}><ImagePlus /> {preparando ? "Preparando..." : "Adicionar fotos"}</Button>
              <Button
                type="button"
                variant={buscaFilmeAberta ? "default" : "neutral"}
                size="sm"
                disabled={ocupado}
                onClick={() => setBuscaFilmeAberta((aberta) => !aberta)}
              >
                <Film />
                {filmeMencionado ? "Trocar filme" : "Mencionar filme"}
              </Button>
              <span className="font-mono text-xs text-brown">{imagens.length}/{MAX_FOTOS} fotos</span>
            </div>
            <div className="flex items-center gap-3">
              <span className={`font-mono text-xs ${total > MAX_TEXTO ? "text-red-700" : "text-brown"}`}>{total}/{MAX_TEXTO}</span>
              <Button type="submit" disabled={!podeEnviar}><Send /> {enviando ? "Enviando..." : resposta ? "Responder" : "Publicar"}</Button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
