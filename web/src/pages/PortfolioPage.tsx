import { AlertCircle, CheckCircle2, Search, Sparkles } from "lucide-react";
import * as React from "react";
import {
  api,
  type FilmePortfolio,
  type StatusFilmePortfolio,
  type VotacaoDTO,
} from "@/api/client";
import { FilmeCard } from "@/components/FilmeCard";
import { FilmeDetalhesDialog } from "@/components/FilmeDetalhesDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/AuthContext";

export function PortfolioPage() {
  const { usuario } = useAuth();
  const [filtro, setFiltro] = React.useState<StatusFilmePortfolio>("DISPONIVEL");
  const [busca, setBusca] = React.useState("");
  const [filmes, setFilmes] = React.useState<FilmePortfolio[]>([]);
  const [votacaoAtual, setVotacaoAtual] = React.useState<VotacaoDTO | null>(
    null,
  );
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [sucesso, setSucesso] = React.useState<string | null>(null);
  const [filmeSelecionado, setFilmeSelecionado] =
    React.useState<FilmePortfolio | null>(null);
  const [indicandoId, setIndicandoId] = React.useState<number | null>(null);

  const carregarDados = React.useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [resPortfolio, resVotacao] = await Promise.all([
        api.listarPortfolio(filtro),
        api.obterVotacaoAtual(),
      ]);
      setFilmes(resPortfolio.filmes);
      setVotacaoAtual(resVotacao.votacao);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Erro ao carregar portfólio",
      );
    } finally {
      setCarregando(false);
    }
  }, [filtro]);

  React.useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const emFaseIndicacao =
    Boolean(usuario) && votacaoAtual?.status === "INDICACAO";
  const usuarioJaIndicou = Boolean(
    usuario &&
      votacaoAtual?.usuariosQueIndicaram?.includes(usuario.id),
  );
  const filmesJaIndicados = React.useMemo(
    () => new Set(votacaoAtual?.indicados.map((f) => f.id) ?? []),
    [votacaoAtual],
  );

  function obterEstadoIndicacao(tmdbId: number) {
    if (usuarioJaIndicou) {
      return { desabilitado: true, texto: "Indicação registrada" };
    }
    if (filmesJaIndicados.has(tmdbId)) {
      return { desabilitado: true, texto: "Já indicado" };
    }
    if (indicandoId === tmdbId) {
      return { desabilitado: true, texto: "Indicando..." };
    }
    return {
      desabilitado: indicandoId !== null,
      texto: "Indicar filme",
    };
  }

  async function handleIndicar(filme: FilmePortfolio) {
    if (usuarioJaIndicou || indicandoId !== null) return;
    setErro(null);
    setSucesso(null);
    setIndicandoId(filme.tmdbId);
    try {
      const res = await api.indicarFilme(filme.tmdbId);
      setVotacaoAtual(res.votacao);
      setSucesso(`"${filme.titulo}" indicado para a votação semanal!`);
      setFilmeSelecionado(null);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao indicar filme");
    } finally {
      setIndicandoId(null);
    }
  }

  const termo = busca.trim().toLowerCase();
  const filmesFiltrados = filmes.filter((f) => {
    if (!termo) return true;
    return (
      f.titulo.toLowerCase().includes(termo) ||
      (f.diretor ?? "").toLowerCase().includes(termo)
    );
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-heading tracking-tight">
          Portfólio de Filmes
        </h1>
        <p className="text-brown">
          Catálogo curado pelos organizadores do ICT-UNIFESP disponível para
          indicações nas sessões semanais.
        </p>
      </div>

      {erro && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Atenção</AlertTitle>
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      )}

      {sucesso && (
        <Alert variant="warm">
          <CheckCircle2 />
          <AlertTitle>Indicação registrada</AlertTitle>
          <AlertDescription>{sucesso}</AlertDescription>
        </Alert>
      )}

      {emFaseIndicacao && usuarioJaIndicou && !sucesso && (
        <Alert variant="warm">
          <CheckCircle2 />
          <AlertTitle>Você já indicou nesta semana</AlertTitle>
          <AlertDescription>
            Cada participante pode indicar apenas 1 filme por votação. Aguarde o
            sorteio das opções para votar!
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={filtro}
          onValueChange={(v) => setFiltro(v as StatusFilmePortfolio)}
          className="w-auto"
        >
          <TabsList>
            <TabsTrigger value="DISPONIVEL">Disponíveis</TabsTrigger>
            <TabsTrigger value="EXIBIDO">Já exibidos</TabsTrigger>
            {usuario?.papel === "organizador" && (
              <TabsTrigger value="REMOVIDO">Removidos</TabsTrigger>
            )}
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-brown" />
          <Input
            placeholder="Buscar por título ou diretor..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {carregando ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-96 animate-pulse rounded-base border-2 border-border bg-sand shadow-shadow"
            />
          ))}
        </div>
      ) : filmesFiltrados.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-brown">
            Nenhum filme encontrado nesta categoria.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {filmesFiltrados.map((filme) => {
            const estadoIndicacao = obterEstadoIndicacao(filme.tmdbId);
            return (
              <FilmeCard
                key={filme.tmdbId}
                filme={filme}
                onVerDetalhes={setFilmeSelecionado}
                acao={
                  emFaseIndicacao && filme.status === "DISPONIVEL" ? (
                    <Button
                      size="sm"
                      variant={
                        estadoIndicacao.desabilitado && indicandoId !== filme.tmdbId
                          ? "neutral"
                          : "default"
                      }
                      className="w-full"
                      disabled={estadoIndicacao.desabilitado}
                      onClick={() => handleIndicar(filme)}
                    >
                      <Sparkles />
                      {estadoIndicacao.texto}
                    </Button>
                  ) : undefined
                }
              />
            );
          })}
        </div>
      )}

      <FilmeDetalhesDialog
        filme={filmeSelecionado}
        aberto={filmeSelecionado !== null}
        onFechar={() => setFilmeSelecionado(null)}
        podeIndicar={emFaseIndicacao}
        indicacaoDesabilitada={
          filmeSelecionado !== null
            ? obterEstadoIndicacao(filmeSelecionado.tmdbId).desabilitado
            : false
        }
        textoBotaoIndicar={
          filmeSelecionado !== null
            ? obterEstadoIndicacao(filmeSelecionado.tmdbId).texto
            : undefined
        }
        onIndicar={handleIndicar}
      />
    </div>
  );
}
