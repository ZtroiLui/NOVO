import {
  AlertCircle,
  CheckCircle2,
  Film,
  MessageSquareQuote,
  Sparkles,
  Trophy,
  Vote,
} from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";
import {
  api,
  type StatusVotacao,
  type TmdbMovie,
  type VotacaoDTO,
} from "@/api/client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { VotarDialog } from "@/components/VotarDialog";
import { useAuth } from "@/context/AuthContext";

function infoFase(status: StatusVotacao) {
  if (status === "INDICACAO") {
    return {
      label: "Indicações abertas",
      variant: "default" as const,
      descricao:
        "Escolha 1 filme disponível no Portfólio para indicar. Depois, até 5 opções serão sorteadas para votação.",
    };
  }
  if (status === "VOTACAO") {
    return {
      label: "Votação aberta",
      variant: "amber" as const,
      descricao:
        "As opções da semana foram sorteadas! Vote no seu favorito e escreva uma justificativa para convencer a galera.",
    };
  }
  return {
    label: "Votação encerrada",
    variant: "sand" as const,
    descricao:
      "A votação desta semana foi finalizada. Confira o filme vencedor e as justificativas dos participantes.",
  };
}

export function VotacaoPage() {
  const { usuario } = useAuth();
  const [votacao, setVotacao] = React.useState<VotacaoDTO | null>(null);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [sucesso, setSucesso] = React.useState<string | null>(null);
  const [filmeParaVotar, setFilmeParaVotar] = React.useState<TmdbMovie | null>(
    null,
  );

  const carregarVotacao = React.useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await api.obterVotacaoAtual();
      setVotacao(res.votacao);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Erro ao carregar votação atual",
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  React.useEffect(() => {
    carregarVotacao();
  }, [carregarVotacao]);

  async function handleConfirmarVoto(filmeId: number, justificativa: string) {
    setSucesso(null);
    const res = await api.votar(filmeId, justificativa);
    if (res.votacao) {
      setVotacao(res.votacao);
    } else {
      await carregarVotacao();
    }
    setSucesso("Seu voto e sua justificativa foram registrados!");
  }

  if (carregando) {
    return (
      <div className="flex flex-col gap-6">
        <div className="h-36 animate-pulse rounded-base border-2 border-border bg-sand shadow-shadow" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-80 animate-pulse rounded-base border-2 border-border bg-sand shadow-shadow"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!votacao) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Nenhuma votação aberta ainda</CardTitle>
          <CardDescription>
            Assim que um organizador abrir a votação semanal, os filmes
            aparecerão aqui.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link to="/portfolio">
            <Button>Explorar Portfólio de Filmes</Button>
          </Link>
          {usuario?.papel === "organizador" && (
            <Link to="/admin">
              <Button variant="sand">Abrir votação no Painel</Button>
            </Link>
          )}
        </CardContent>
      </Card>
    );
  }

  const fase = infoFase(votacao.status);
  const votoDoUsuario = usuario
    ? votacao.votos.find((v) => v.userId === usuario.id)
    : undefined;
  const usuarioJaVotou = Boolean(votoDoUsuario);
  const usuarioJaIndicou = Boolean(
    usuario && votacao.usuariosQueIndicaram?.includes(usuario.id),
  );

  // Contagem de votos por filme para exibir nos cards
  const contagemPorFilme = new Map<number, number>();
  for (const voto of votacao.votos) {
    contagemPorFilme.set(
      voto.filme.id,
      (contagemPorFilme.get(voto.filme.id) ?? 0) + 1,
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Banner principal da votação semanal */}
      <Card className="bg-sand">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={fase.variant}>{fase.label}</Badge>
              <Badge variant="neutral" className="font-mono">
                Votação #{votacao.id}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-brown">
              <span>{votacao.indicados.length} indicado(s)</span>
              <span>•</span>
              <span>{votacao.selecionados.length} sorteado(s)</span>
              <span>•</span>
              <span>{votacao.votos.length} voto(s)</span>
            </div>
          </div>
          <CardTitle className="pt-2 text-3xl">
            Sessão da Semana — ICT-UNIFESP
          </CardTitle>
          <CardDescription className="text-base text-foreground/85">
            {fase.descricao}
          </CardDescription>
        </CardHeader>

        <CardFooter className="flex flex-wrap gap-3 pt-0">
          {votacao.status === "INDICACAO" && !usuarioJaIndicou && (
            <Link to="/portfolio">
              <Button>
                <Sparkles />
                Indicar um filme do Portfólio
              </Button>
            </Link>
          )}
          {votacao.status === "INDICACAO" && usuarioJaIndicou && (
            <Badge variant="brown">
              Você já registrou sua indicação nesta semana
            </Badge>
          )}
          {!usuario && votacao.aberta && (
            <Link to="/login">
              <Button variant="neutral">Entre com @unifesp.br para participar</Button>
            </Link>
          )}
          {usuarioJaVotou && votacao.status === "VOTACAO" && (
            <Badge variant="brown">Você já registrou seu voto nesta semana</Badge>
          )}
        </CardFooter>
      </Card>

      {erro && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Erro</AlertTitle>
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      )}

      {sucesso && (
        <Alert variant="warm">
          <CheckCircle2 />
          <AlertTitle>Sucesso</AlertTitle>
          <AlertDescription>{sucesso}</AlertDescription>
        </Alert>
      )}

      {/* Destaque do vencedor quando encerrada */}
      {votacao.status === "ENCERRADA" && (
        <Card className="bg-main">
          <CardContent className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
            {votacao.vencedor ? (
              <>
                <div className="h-44 w-30 shrink-0 overflow-hidden rounded-base border-2 border-border bg-secondary-background shadow-shadow">
                  {votacao.vencedor.poster_path ? (
                    <img
                      src={votacao.vencedor.poster_path}
                      alt={votacao.vencedor.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-brown">
                      <Film className="size-8" />
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <Badge variant="brown">
                    <Trophy />
                    Filme vencedor da semana
                  </Badge>
                  <h2 className="text-3xl font-heading">
                    {votacao.vencedor.title}
                  </h2>
                  <p className="font-mono text-sm">
                    {contagemPorFilme.get(votacao.vencedor.id) ?? 0} voto(s)
                    registrado(s)
                  </p>
                </div>
              </>
            ) : (
              <div className="py-4">
                <h2 className="text-xl font-heading">
                  Votação encerrada sem votos registrados.
                </h2>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Fase INDICACAO: lista de filmes indicados */}
      {votacao.status === "INDICACAO" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-heading">
            Filmes indicados até agora ({votacao.indicados.length})
          </h2>
          {votacao.indicados.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-brown">
                Nenhum filme indicado ainda. Seja o primeiro a indicar um filme
                do Portfólio!
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {votacao.indicados.map((filme) => (
                <Card key={filme.id} className="overflow-hidden p-0 gap-0">
                  <div className="aspect-[2/3] border-b-2 border-border bg-sand">
                    {filme.poster_path ? (
                      <img
                        src={filme.poster_path}
                        alt={filme.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-brown">
                        <Film className="size-8" />
                      </div>
                    )}
                  </div>
                  <CardContent className="p-3">
                    <p className="font-heading text-sm line-clamp-2">
                      {filme.title}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Fase VOTACAO (ou ENCERRADA): opções sorteadas */}
      {votacao.selecionados.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-heading">
            Opções sorteadas ({votacao.selecionados.length})
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {votacao.selecionados.map((filme) => {
              const totalVotos = contagemPorFilme.get(filme.id) ?? 0;
              return (
                <Card key={filme.id} className="overflow-hidden p-0 gap-0">
                  <div className="relative aspect-[2/3] border-b-2 border-border bg-sand">
                    {filme.poster_path ? (
                      <img
                        src={filme.poster_path}
                        alt={filme.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-brown">
                        <Film className="size-8" />
                      </div>
                    )}
                    <div className="absolute top-2.5 right-2.5">
                      <Badge variant="neutral" className="font-mono">
                        {totalVotos} voto{totalVotos === 1 ? "" : "s"}
                      </Badge>
                    </div>
                  </div>
                  <CardContent className="flex flex-1 flex-col p-3">
                    <p className="font-heading text-sm leading-snug line-clamp-2">
                      {filme.title}
                    </p>
                  </CardContent>
                  {votacao.status === "VOTACAO" && (
                    <CardFooter className="border-t-2 border-border bg-background p-3">
                      {usuario ? (
                        <Button
                          size="sm"
                          variant={usuarioJaVotou ? "neutral" : "default"}
                          className="w-full"
                          disabled={usuarioJaVotou}
                          onClick={() => {
                            if (!usuarioJaVotou) {
                              setFilmeParaVotar(filme);
                            }
                          }}
                        >
                          {votoDoUsuario?.filme.id === filme.id ? (
                            <>
                              <CheckCircle2 />
                              Seu voto
                            </>
                          ) : (
                            <>
                              <Vote />
                              {usuarioJaVotou ? "Voto registrado" : "Votar"}
                            </>
                          )}
                        </Button>
                      ) : (
                        <Link to="/login" className="w-full">
                          <Button size="sm" variant="neutral" className="w-full">
                            Entrar para votar
                          </Button>
                        </Link>
                      )}
                    </CardFooter>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Mural de justificativas */}
      {votacao.votos.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <MessageSquareQuote className="size-6" />
            <h2 className="text-2xl font-heading">
              Mural de Justificativas ({votacao.votos.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {votacao.votos.map((voto) => (
              <Card key={voto.userId} size="sm">
                <CardHeader className="pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-heading text-sm">
                      {voto.usuarioNome}
                    </span>
                    <Badge variant="default">{voto.filme.title}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-foreground">
                    “{voto.justificativa}”
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      <VotarDialog
        filme={filmeParaVotar}
        aberto={filmeParaVotar !== null}
        onFechar={() => setFilmeParaVotar(null)}
        onConfirmar={handleConfirmarVoto}
      />
    </div>
  );
}
