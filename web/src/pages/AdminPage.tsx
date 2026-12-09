import {
  AlertCircle,
  CheckCircle2,
  Dices,
  Film,
  Flag,
  KeyRound,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Ticket,
  Trash2,
  UserCheck,
} from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";
import {
  api,
  type FilmeBusca,
  type FilmePortfolio,
  type ParticipanteTicketDTO,
  type SessaoPresencialDTO,
  type VotacaoDTO,
} from "@/api/client";
import { badgePorStatus } from "@/components/FilmeCard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/AuthContext";

export function AdminPage() {
  const { usuario } = useAuth();

  const [erro, setErro] = React.useState<string | null>(null);
  const [sucesso, setSucesso] = React.useState<string | null>(null);

  // Estado da aba Votação
  const [votacaoAtual, setVotacaoAtual] = React.useState<VotacaoDTO | null>(
    null,
  );
  const [historico, setHistorico] = React.useState<VotacaoDTO[]>([]);
  const [nSelecionados, setNSelecionados] = React.useState("5");
  const [ocupadoVotacao, setOcupadoVotacao] = React.useState(false);

  // Estado da aba Portfólio / TMDB
  const [portfolio, setPortfolio] = React.useState<FilmePortfolio[]>([]);
  const [buscaTmdb, setBuscaTmdb] = React.useState("");
  const [resultadosTmdb, setResultadosTmdb] = React.useState<FilmeBusca[]>([]);
  const [buscandoTmdb, setBuscandoTmdb] = React.useState(false);
  const [processandoFilmeId, setProcessandoFilmeId] = React.useState<
    number | null
  >(null);

  // Estado da aba Equipe
  const [emailPromover, setEmailPromover] = React.useState("");
  const [promovendo, setPromovendo] = React.useState(false);

  // Estado da aba Sessões & Tickets
  const [votacaoSessaoId, setVotacaoSessaoId] = React.useState<number | null>(
    null,
  );
  const [sessaoPresencial, setSessaoPresencial] =
    React.useState<SessaoPresencialDTO | null>(null);
  const [participantesSessao, setParticipantesSessao] = React.useState<
    ParticipanteTicketDTO[]
  >([]);
  const [codigoCustom, setCodigoCustom] = React.useState("");
  const [emailPresenca, setEmailPresenca] = React.useState("");
  const [ocupadoSessao, setOcupadoSessao] = React.useState(false);

  const carregarTudo = React.useCallback(async () => {
    try {
      const [resAtual, resHist, resPort] = await Promise.all([
        api.obterVotacaoAtual(),
        api.listarHistoricoVotacoes(),
        api.listarPortfolio("TODOS"),
      ]);
      setVotacaoAtual(resAtual.votacao);
      setHistorico(resHist.votacoes);
      setPortfolio(resPort.filmes);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao carregar painel");
    }
  }, []);

  React.useEffect(() => {
    if (usuario?.papel === "organizador") {
      carregarTudo();
    }
  }, [usuario, carregarTudo]);

  const votacoesElegiveis = React.useMemo(
    () =>
      historico.filter((v) => v.status === "ENCERRADA" && v.vencedor !== null),
    [historico],
  );

  React.useEffect(() => {
    if (votacoesElegiveis.length === 0) {
      setVotacaoSessaoId(null);
      return;
    }
    if (
      votacaoSessaoId === null ||
      !votacoesElegiveis.some((v) => v.id === votacaoSessaoId)
    ) {
      setVotacaoSessaoId(votacoesElegiveis[0].id);
    }
  }, [votacoesElegiveis, votacaoSessaoId]);

  const carregarSessao = React.useCallback(async (votacaoId: number) => {
    try {
      const res = await api.obterSessaoPresencial(votacaoId);
      setSessaoPresencial(res.sessao);
      setParticipantesSessao(res.participantes);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Erro ao carregar sessão presencial",
      );
    }
  }, []);

  React.useEffect(() => {
    if (usuario?.papel === "organizador" && votacaoSessaoId !== null) {
      void carregarSessao(votacaoSessaoId);
    } else {
      setSessaoPresencial(null);
      setParticipantesSessao([]);
    }
  }, [usuario, votacaoSessaoId, carregarSessao]);

  if (!usuario || usuario.papel !== "organizador") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Shield className="size-6" />
            Acesso restrito a Organizadores
          </CardTitle>
          <CardDescription>
            Faça login com uma conta de organizador para gerenciar votações,
            portfólio e membros.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/login">
            <Button>Ir para Login</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  function limparMensagens() {
    setErro(null);
    setSucesso(null);
  }

  // --- Ações da Votação ---

  async function handleCriarVotacao(e: React.FormEvent) {
    e.preventDefault();
    limparMensagens();
    setOcupadoVotacao(true);
    try {
      const qtd = Number(nSelecionados) || 5;
      const res = await api.criarVotacao(qtd);
      setSucesso(`Votação #${res.votacao.id} criada e aberta para indicações!`);
      await carregarTudo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao criar votação");
    } finally {
      setOcupadoVotacao(false);
    }
  }

  async function handleSortear() {
    limparMensagens();
    setOcupadoVotacao(true);
    try {
      const res = await api.sortearOpcoes();
      setSucesso(
        `Indicações encerradas! ${res.selecionados.length} opção(ões) sorteada(s) para votação.`,
      );
      await carregarTudo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao sortear opções");
    } finally {
      setOcupadoVotacao(false);
    }
  }

  async function handleEncerrarVotacao() {
    limparMensagens();
    setOcupadoVotacao(true);
    try {
      const res = await api.encerrarVotacao();
      setSucesso(
        res.vencedor
          ? `Votação encerrada! Vencedor: "${res.vencedor.title}" (marcado como EXIBIDO no portfólio).`
          : "Votação encerrada sem votos.",
      );
      await carregarTudo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao encerrar votação");
    } finally {
      setOcupadoVotacao(false);
    }
  }

  // --- Ações do Portfólio / TMDB ---

  async function handleBuscarTmdb(e: React.FormEvent) {
    e.preventDefault();
    if (!buscaTmdb.trim()) return;
    limparMensagens();
    setBuscandoTmdb(true);
    try {
      const res = await api.buscarNoTmdb(buscaTmdb.trim());
      setResultadosTmdb(res.filmes);
      if (res.filmes.length === 0) {
        setErro("Nenhum filme encontrado no TMDB para esta busca.");
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao buscar no TMDB");
    } finally {
      setBuscandoTmdb(false);
    }
  }

  async function handleAdicionarPortfolio(tmdbId: number) {
    limparMensagens();
    setProcessandoFilmeId(tmdbId);
    try {
      const res = await api.adicionarAoPortfolio(tmdbId);
      setSucesso(`"${res.filme.titulo}" adicionado ao portfólio!`);
      await carregarTudo();
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Erro ao adicionar ao portfólio",
      );
    } finally {
      setProcessandoFilmeId(null);
    }
  }

  async function handleRemoverPortfolio(tmdbId: number) {
    limparMensagens();
    setProcessandoFilmeId(tmdbId);
    try {
      const res = await api.removerDoPortfolio(tmdbId);
      setSucesso(`"${res.filme.titulo}" marcado como REMOVIDO.`);
      await carregarTudo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao remover filme");
    } finally {
      setProcessandoFilmeId(null);
    }
  }

  async function handleReativarPortfolio(tmdbId: number) {
    limparMensagens();
    setProcessandoFilmeId(tmdbId);
    try {
      const res = await api.reativarNoPortfolio(tmdbId);
      setSucesso(`"${res.filme.titulo}" reativado como DISPONÍVEL!`);
      await carregarTudo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao reativar filme");
    } finally {
      setProcessandoFilmeId(null);
    }
  }

  // --- Ações da Equipe ---

  async function handlePromover(e: React.FormEvent) {
    e.preventDefault();
    limparMensagens();
    setPromovendo(true);
    try {
      const res = await api.promoverUsuario(emailPromover);
      setSucesso(`${res.usuario.nome} (${res.usuario.email}) agora é organizador!`);
      setEmailPromover("");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao promover usuário");
    } finally {
      setPromovendo(false);
    }
  }

  // --- Ações de Sessões Presenciais & Tickets ---

  async function handleAbrirSessao(e: React.FormEvent) {
    e.preventDefault();
    if (votacaoSessaoId === null) return;
    limparMensagens();
    setOcupadoSessao(true);
    try {
      const res = await api.abrirSessaoPresencial(
        votacaoSessaoId,
        codigoCustom.trim() || undefined,
      );
      setSessaoPresencial(res.sessao);
      setCodigoCustom("");
      setSucesso(
        `Check-in presencial aberto! Código da sessão: ${res.sessao.codigoAcesso}`,
      );
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Erro ao abrir sessão presencial",
      );
    } finally {
      setOcupadoSessao(false);
    }
  }

  async function handleAlternarStatusSessao() {
    if (votacaoSessaoId === null || !sessaoPresencial) return;
    limparMensagens();
    setOcupadoSessao(true);
    try {
      const res = await api.alterarStatusSessaoPresencial(
        votacaoSessaoId,
        !sessaoPresencial.ativa,
      );
      setSessaoPresencial(res.sessao);
      setSucesso(
        res.sessao.ativa
          ? "Check-in presencial reaberto!"
          : "Check-in presencial encerrado.",
      );
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Erro ao atualizar status da sessão",
      );
    } finally {
      setOcupadoSessao(false);
    }
  }

  async function handleRegistrarPresenca(e: React.FormEvent) {
    e.preventDefault();
    if (votacaoSessaoId === null) return;
    limparMensagens();
    setOcupadoSessao(true);
    try {
      const res = await api.registrarPresencaSessao(
        votacaoSessaoId,
        emailPresenca,
      );
      setEmailPresenca("");
      setSucesso(
        `Ticket ${res.ticket.codigoTicket} emitido para ${emailPresenca.trim().toLowerCase()}!`,
      );
      await carregarSessao(votacaoSessaoId);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Erro ao registrar presença",
      );
    } finally {
      setOcupadoSessao(false);
    }
  }

  const idsNoPortfolio = new Set(portfolio.map((f) => f.tmdbId));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Badge variant="brown">
            <Shield />
            Área do Organizador
          </Badge>
        </div>
        <h1 className="text-3xl font-heading tracking-tight">
          Painel de Gestão
        </h1>
        <p className="text-brown">
          Controle o ciclo da votação semanal, faça curadoria do portfólio via
          TMDB e gerencie a equipe.
        </p>
      </div>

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
          <AlertTitle>Ação concluída</AlertTitle>
          <AlertDescription>{sucesso}</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="votacao">
        <TabsList>
          <TabsTrigger value="votacao">Votação Semanal</TabsTrigger>
          <TabsTrigger value="sessoes">Sessões &amp; Tickets</TabsTrigger>
          <TabsTrigger value="portfolio">Curadoria do Portfólio</TabsTrigger>
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
        </TabsList>

        {/* ABA 1: CONTROLE DA VOTAÇÃO */}
        <TabsContent value="votacao" className="flex flex-col gap-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Status da votação atual</CardTitle>
                <CardDescription>
                  Avance as fases da votação conforme o cronograma da semana.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {votacaoAtual ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="neutral" className="font-mono">
                        Votação #{votacaoAtual.id}
                      </Badge>
                      <Badge
                        variant={
                          votacaoAtual.status === "INDICACAO"
                            ? "default"
                            : votacaoAtual.status === "VOTACAO"
                            ? "amber"
                            : "sand"
                        }
                      >
                        {votacaoAtual.status}
                      </Badge>
                    </div>
                    <p className="font-mono text-xs text-brown">
                      Indicados: {votacaoAtual.indicados.length} | Sorteados:{" "}
                      {votacaoAtual.selecionados.length} | Votos:{" "}
                      {votacaoAtual.votos.length}
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <Button
                        disabled={
                          ocupadoVotacao || votacaoAtual.status !== "INDICACAO"
                        }
                        onClick={handleSortear}
                      >
                        <Dices />
                        Encerrar indicações e sortear
                      </Button>
                      <Button
                        variant="brown"
                        disabled={
                          ocupadoVotacao || votacaoAtual.status !== "VOTACAO"
                        }
                        onClick={handleEncerrarVotacao}
                      >
                        <Flag />
                        Encerrar votação
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-brown">
                    Nenhuma votação criada ainda. Crie a primeira ao lado!
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Abrir nova votação semanal</CardTitle>
                <CardDescription>
                  Inicia uma nova rodada na fase de indicações.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleCriarVotacao}
                  className="flex flex-col gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="nSelecionados">
                      Quantidade de opções sorteadas
                    </Label>
                    <Input
                      id="nSelecionados"
                      type="number"
                      min={1}
                      max={20}
                      value={nSelecionados}
                      onChange={(e) => setNSelecionados(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={ocupadoVotacao}>
                    <Plus />
                    Criar nova votação
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Histórico de votações ({historico.length})</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {historico.length === 0 ? (
                <p className="text-sm text-brown">
                  Nenhuma votação registrada ainda.
                </p>
              ) : (
                historico.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-base border-2 border-border bg-background p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-heading">
                        #{v.id}
                      </span>
                      <Badge variant="sand">{v.status}</Badge>
                      {v.vencedor && (
                        <span className="text-sm font-heading">
                          Vencedor: {v.vencedor.title}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-brown">
                      {v.indicados.length} indicados • {v.votos.length} votos
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ABA 2: SESSÕES PRESENCIAIS & TICKETS */}
        <TabsContent value="sessoes" className="flex flex-col gap-6">
          {votacoesElegiveis.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Nenhuma votação encerrada com vencedor</CardTitle>
                <CardDescription>
                  Encerre uma votação semanal com votos registrados para abrir
                  a sessão presencial e distribuir tickets aos participantes.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Selecionar sessão do filme vencedor</CardTitle>
                  <CardDescription>
                    Escolha uma votação encerrada para gerenciar o código de
                    check-in presencial e a lista de presenças.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {votacoesElegiveis.map((v) => (
                    <Button
                      key={v.id}
                      type="button"
                      size="sm"
                      variant={votacaoSessaoId === v.id ? "default" : "neutral"}
                      onClick={() => setVotacaoSessaoId(v.id)}
                    >
                      <Ticket />
                      #{v.id} · {v.vencedor?.title}
                    </Button>
                  ))}
                </CardContent>
              </Card>

              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <KeyRound className="size-5" />
                      Código de check-in presencial
                    </CardTitle>
                    <CardDescription>
                      Projete ou informe este código durante a sessão presencial
                      para que os participantes resgatem o ticket no próprio
                      perfil.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    {sessaoPresencial && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-border bg-sand p-3">
                        <div>
                          <span className="block text-xs text-brown">
                            Código atual
                          </span>
                          <span className="font-mono text-xl font-heading">
                            {sessaoPresencial.codigoAcesso}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              sessaoPresencial.ativa ? "default" : "neutral"
                            }
                          >
                            {sessaoPresencial.ativa ? "Aberto" : "Encerrado"}
                          </Badge>
                          <Button
                            type="button"
                            size="xs"
                            variant="neutral"
                            disabled={ocupadoSessao}
                            onClick={handleAlternarStatusSessao}
                          >
                            {sessaoPresencial.ativa ? "Fechar" : "Reabrir"}
                          </Button>
                        </div>
                      </div>
                    )}

                    <form
                      onSubmit={handleAbrirSessao}
                      className="flex flex-col gap-3"
                    >
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="codigoCustom">
                          Código personalizado (opcional)
                        </Label>
                        <Input
                          id="codigoCustom"
                          placeholder="Deixe vazio para gerar automaticamente"
                          value={codigoCustom}
                          onChange={(e) => setCodigoCustom(e.target.value)}
                          disabled={ocupadoSessao}
                          className="font-mono uppercase"
                        />
                      </div>
                      <Button type="submit" disabled={ocupadoSessao}>
                        <KeyRound />
                        {sessaoPresencial
                          ? "Gerar / atualizar código"
                          : "Abrir check-in presencial"}
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <UserCheck className="size-5" />
                      Registrar presença manual
                    </CardTitle>
                    <CardDescription>
                      Entregue o ticket diretamente informando o e-mail
                      institucional de quem compareceu à exibição.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form
                      onSubmit={handleRegistrarPresenca}
                      className="flex flex-col gap-4"
                    >
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="emailPresenca">
                          E-mail institucional (@unifesp.br)
                        </Label>
                        <Input
                          id="emailPresenca"
                          type="email"
                          placeholder="participante@unifesp.br"
                          value={emailPresenca}
                          onChange={(e) => setEmailPresenca(e.target.value)}
                          disabled={ocupadoSessao}
                          required
                        />
                      </div>
                      <Button type="submit" disabled={ocupadoSessao}>
                        <Ticket />
                        Emitir ticket de presença
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>
                    Participantes com ticket ({participantesSessao.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-2">
                  {participantesSessao.length === 0 ? (
                    <p className="text-sm text-brown">
                      Nenhum participante recebeu ticket para esta sessão ainda.
                    </p>
                  ) : (
                    participantesSessao.map((p) => (
                      <div
                        key={p.ticketId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-base border-2 border-border bg-background p-3"
                      >
                        <Link
                          to={`/perfil/${p.userId}`}
                          className="font-heading text-sm hover:underline"
                        >
                          {p.nome}
                        </Link>
                        <span className="font-mono text-xs text-brown">
                          {p.codigoTicket}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* ABA 3: CURADORIA TMDB / PORTFÓLIO */}
        <TabsContent value="portfolio" className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Adicionar filme via TMDB</CardTitle>
              <CardDescription>
                Busque pelo nome do filme para adicionar com sinopse, data e
                diretor automaticamente.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <form
                onSubmit={handleBuscarTmdb}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <Input
                  placeholder="Ex.: Cidade de Deus, Parasita, Interestelar..."
                  value={buscaTmdb}
                  onChange={(e) => setBuscaTmdb(e.target.value)}
                />
                <Button type="submit" disabled={buscandoTmdb}>
                  <Search />
                  {buscandoTmdb ? "Buscando..." : "Buscar TMDB"}
                </Button>
              </form>

              {resultadosTmdb.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {resultadosTmdb.slice(0, 8).map((filme) => {
                    const jaExiste = idsNoPortfolio.has(filme.id);
                    return (
                      <div
                        key={filme.id}
                        className="flex items-center justify-between gap-3 rounded-base border-2 border-border bg-background p-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-16 w-11 shrink-0 overflow-hidden rounded-base border-2 border-border bg-sand">
                            {filme.poster ? (
                              <img
                                src={filme.poster}
                                alt={filme.titulo}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-brown">
                                <Film className="size-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-heading text-sm">
                              {filme.titulo}
                            </p>
                            <span className="font-mono text-xs text-brown">
                              TMDB #{filme.id}
                            </span>
                          </div>
                        </div>
                        <Button
                          size="xs"
                          disabled={
                            jaExiste || processandoFilmeId === filme.id
                          }
                          onClick={() => handleAdicionarPortfolio(filme.id)}
                        >
                          <Plus />
                          {jaExiste
                            ? "No portfólio"
                            : processandoFilmeId === filme.id
                            ? "..."
                            : "Adicionar"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Filmes no Portfólio ({portfolio.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {portfolio.length === 0 ? (
                <p className="text-sm text-brown">
                  Nenhum filme cadastrado ainda.
                </p>
              ) : (
                portfolio.map((filme) => (
                  <div
                    key={filme.tmdbId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-border bg-background p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {badgePorStatus(filme.status)}
                      <span className="font-heading text-sm">
                        {filme.titulo}
                      </span>
                      <span className="text-xs text-brown">
                        ({filme.diretor ?? "Diretor N/A"})
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {filme.status === "DISPONIVEL" ? (
                        <Button
                          size="xs"
                          variant="neutral"
                          disabled={processandoFilmeId === filme.tmdbId}
                          onClick={() => handleRemoverPortfolio(filme.tmdbId)}
                        >
                          <Trash2 />
                          Remover
                        </Button>
                      ) : (
                        <Button
                          size="xs"
                          variant="sand"
                          disabled={processandoFilmeId === filme.tmdbId}
                          onClick={() => handleReativarPortfolio(filme.tmdbId)}
                        >
                          <RotateCcw />
                          Reativar
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ABA 3: EQUIPE / PROMOVER MEMBRO */}
        <TabsContent value="equipe">
          <Card className="max-w-lg">
            <CardHeader>
              <CardTitle>Promover membro a Organizador</CardTitle>
              <CardDescription>
                Concede permissão para criar/encerrar votações, gerenciar o
                portfólio e promover outros membros.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePromover} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="emailPromover">
                    E-mail institucional do membro (@unifesp.br)
                  </Label>
                  <Input
                    id="emailPromover"
                    type="email"
                    placeholder="membro@unifesp.br"
                    value={emailPromover}
                    onChange={(e) => setEmailPromover(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={promovendo}>
                  <UserCheck />
                  {promovendo ? "Promovendo..." : "Promover a Organizador"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
