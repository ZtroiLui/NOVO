import * as React from "react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  Pencil,
  Save,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { api, type TicketDTO } from "@/api/client";
import { AvatarUsuario } from "@/components/AvatarUsuario";
import { JornalLista } from "@/components/JornalLista";
import { TicketCard } from "@/components/TicketCard";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { useAuth } from "@/context/AuthContext";
import { prepararFotoPerfil } from "@/lib/fotoPerfil";
import { usePaginaJornal } from "@/lib/usePaginaJornal";

function Perfil({ id }: { id: number }) {
  const { usuario, atualizarUsuario } = useAuth();
  const buscar = React.useCallback(
    (antes?: number) => api.obterPerfilJornal(id, antes),
    [id],
  );
  const pagina = usePaginaJornal(buscar);
  const perfil = pagina.dados?.perfil;

  const [tickets, setTickets] = React.useState<TicketDTO[]>([]);
  const [carregandoTickets, setCarregandoTickets] = React.useState(true);
  const [erroTickets, setErroTickets] = React.useState<string | null>(null);

  const [codigoSessao, setCodigoSessao] = React.useState("");
  const [resgatando, setResgatando] = React.useState(false);
  const [erroResgate, setErroResgate] = React.useState<string | null>(null);
  const [sucessoResgate, setSucessoResgate] = React.useState<string | null>(
    null,
  );

  // Estado da edição de nome e foto de perfil
  const [editandoPerfil, setEditandoPerfil] = React.useState(false);
  const [novoNome, setNovoNome] = React.useState("");
  const [novaFoto, setNovaFoto] = React.useState<string | null | undefined>(
    undefined,
  );
  const [preparandoFoto, setPreparandoFoto] = React.useState(false);
  const [salvandoPerfil, setSalvandoPerfil] = React.useState(false);
  const [erroPerfil, setErroPerfil] = React.useState<string | null>(null);
  const [sucessoPerfil, setSucessoPerfil] = React.useState<string | null>(null);
  const inputFotoRef = React.useRef<HTMLInputElement>(null);

  function abrirEdicaoPerfil() {
    if (!perfil) return;
    setNovoNome(perfil.nome);
    setNovaFoto(undefined);
    setErroPerfil(null);
    setSucessoPerfil(null);
    setEditandoPerfil(true);
  }

  function cancelarEdicaoPerfil() {
    setEditandoPerfil(false);
    setNovaFoto(undefined);
    setErroPerfil(null);
  }

  async function handleSelecionarFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    setErroPerfil(null);
    setPreparandoFoto(true);
    try {
      const dataUrl = await prepararFotoPerfil(arquivo);
      setNovaFoto(dataUrl);
    } catch (err) {
      setErroPerfil(
        err instanceof Error ? err.message : "Erro ao preparar foto de perfil.",
      );
    } finally {
      setPreparandoFoto(false);
    }
  }

  async function handleSalvarPerfil(e: React.FormEvent) {
    e.preventDefault();
    if (!perfil || salvandoPerfil || preparandoFoto) return;

    const nomeLimpo = novoNome.trim();
    if (!nomeLimpo) {
      setErroPerfil("Informe um nome válido.");
      return;
    }

    const dados: { nome?: string; fotoPerfil?: string | null } = {};
    if (nomeLimpo !== perfil.nome) {
      dados.nome = nomeLimpo;
    }
    if (novaFoto !== undefined) {
      dados.fotoPerfil = novaFoto;
    }

    if (dados.nome === undefined && dados.fotoPerfil === undefined) {
      setEditandoPerfil(false);
      return;
    }

    setErroPerfil(null);
    setSalvandoPerfil(true);
    try {
      const res = await api.atualizarPerfil(dados);
      atualizarUsuario(res.usuario);
      await pagina.carregar();
      setEditandoPerfil(false);
      setNovaFoto(undefined);
      setSucessoPerfil("Perfil atualizado com sucesso!");
    } catch (err) {
      setErroPerfil(
        err instanceof Error ? err.message : "Erro ao atualizar perfil.",
      );
    } finally {
      setSalvandoPerfil(false);
    }
  }

  const carregarTickets = React.useCallback(async () => {
    setCarregandoTickets(true);
    setErroTickets(null);
    try {
      const res = await api.listarTicketsUsuario(id);
      setTickets(res.tickets);
    } catch (err) {
      setErroTickets(
        err instanceof Error ? err.message : "Erro ao carregar tickets.",
      );
    } finally {
      setCarregandoTickets(false);
    }
  }, [id]);

  React.useEffect(() => {
    void carregarTickets();
  }, [carregarTickets]);

  async function handleResgatar(e: React.FormEvent) {
    e.preventDefault();
    if (!codigoSessao.trim() || resgatando) return;
    setErroResgate(null);
    setSucessoResgate(null);
    setResgatando(true);
    try {
      const res = await api.resgatarTicket(codigoSessao);
      setTickets((atuais) => [res.ticket, ...atuais]);
      setCodigoSessao("");
      setSucessoResgate(
        `Ticket de "${res.ticket.filme.titulo}" adicionado à sua coleção!`,
      );
    } catch (err) {
      setErroResgate(
        err instanceof Error ? err.message : "Erro ao resgatar ticket.",
      );
    } finally {
      setResgatando(false);
    }
  }

  const ehProprioPerfil = usuario?.id === id;

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-6">
      <Link
        to="/jornal"
        className="inline-flex w-fit items-center gap-2 text-sm font-heading hover:underline"
      >
        <ArrowLeft className="size-4" /> Jornal
      </Link>

      {perfil && (
        <>
          <Card className="overflow-hidden gap-0 py-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border bg-main px-6 py-4">
              <span className="font-mono text-xs uppercase">
                {ehProprioPerfil ? "Meu perfil" : "Perfil de cinéfilo"} ·
                Filmático
              </span>
              {ehProprioPerfil && !editandoPerfil && (
                <Button
                  type="button"
                  size="xs"
                  variant="neutral"
                  onClick={abrirEdicaoPerfil}
                >
                  <Pencil />
                  Editar perfil
                </Button>
              )}
            </div>
            <CardContent className="flex flex-col gap-5 p-6">
              <div className="flex flex-wrap items-center gap-4">
                <AvatarUsuario
                  userId={perfil.id}
                  nome={perfil.nome}
                  fotoAtualizadaEm={perfil.fotoPerfilAtualizadaEm}
                  previewSrc={editandoPerfil ? novaFoto : undefined}
                  tamanho="lg"
                  className="shadow-shadow"
                />
                <div className="min-w-0 flex-1">
                  <h1 className="break-words text-3xl font-heading">
                    {perfil.nome}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <Badge
                      variant={
                        perfil.papel === "organizador" ? "brown" : "sand"
                      }
                    >
                      {perfil.papel}
                    </Badge>
                    <Badge variant="default" className="font-mono">
                      <Ticket className="size-3.5" />
                      {tickets.length}{" "}
                      {tickets.length === 1 ? "ticket" : "tickets"}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-xs text-brown">
                      <Calendar className="size-4" /> Desde{" "}
                      {new Intl.DateTimeFormat("pt-BR", {
                        dateStyle: "medium",
                      }).format(new Date(perfil.criadoEm))}
                    </span>
                  </div>
                </div>
              </div>

              {sucessoPerfil && !editandoPerfil && (
                <Alert variant="warm">
                  <CheckCircle2 />
                  <AlertDescription>{sucessoPerfil}</AlertDescription>
                </Alert>
              )}

              {ehProprioPerfil && editandoPerfil && (
                <form
                  onSubmit={handleSalvarPerfil}
                  className="flex flex-col gap-4 rounded-base border-2 border-border bg-sand p-4"
                >
                  {erroPerfil && (
                    <Alert variant="destructive">
                      <AlertCircle />
                      <AlertDescription>{erroPerfil}</AlertDescription>
                    </Alert>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="nomePerfil">Nome de exibição</Label>
                    <Input
                      id="nomePerfil"
                      value={novoNome}
                      onChange={(e) => setNovoNome(e.target.value)}
                      maxLength={80}
                      disabled={salvandoPerfil}
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <Label>Foto de perfil</Label>
                    <input
                      ref={inputFotoRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      hidden
                      onChange={handleSelecionarFoto}
                      disabled={salvandoPerfil || preparandoFoto}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="neutral"
                        disabled={salvandoPerfil || preparandoFoto}
                        onClick={() => inputFotoRef.current?.click()}
                      >
                        <Camera />
                        {preparandoFoto ? "Preparando..." : "Escolher foto"}
                      </Button>
                      {(perfil.fotoPerfilAtualizadaEm ||
                        (novaFoto !== undefined && novaFoto !== null)) &&
                        novaFoto !== null && (
                          <Button
                            type="button"
                            size="sm"
                            variant="neutral"
                            disabled={salvandoPerfil || preparandoFoto}
                            onClick={() => setNovaFoto(null)}
                          >
                            <Trash2 />
                            Remover foto
                          </Button>
                        )}
                    </div>
                    <p className="text-xs text-brown">
                      A imagem é ajustada automaticamente para formato quadrado
                      (JPEG até 120 KB).
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="neutral"
                      disabled={salvandoPerfil}
                      onClick={cancelarEdicaoPerfil}
                    >
                      <X />
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={salvandoPerfil || preparandoFoto}
                    >
                      <Save />
                      {salvandoPerfil ? "Salvando..." : "Salvar alterações"}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-col gap-4">
            <div className="border-b-2 border-border pb-2">
              <h2 className="flex items-center gap-2 text-xl font-heading">
                <Ticket className="size-5" />
                Tickets de Sessões Presenciais ({tickets.length})
              </h2>
              <p className="text-sm text-brown">
                Ingressos colecionados ao participar das exibições presenciais
                dos filmes vencedores.
              </p>
            </div>

            {ehProprioPerfil && (
              <Card size="sm" className="bg-sand">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    Registrar presença com código da sessão
                  </CardTitle>
                  <CardDescription>
                    Informe o código exibido durante a sessão presencial do
                    filme vencedor para receber seu ticket.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {erroResgate && (
                    <Alert variant="destructive">
                      <AlertCircle />
                      <AlertDescription>{erroResgate}</AlertDescription>
                    </Alert>
                  )}
                  {sucessoResgate && (
                    <Alert variant="warm">
                      <CheckCircle2 />
                      <AlertDescription>{sucessoResgate}</AlertDescription>
                    </Alert>
                  )}
                  <form
                    onSubmit={handleResgatar}
                    className="flex flex-col gap-2 sm:flex-row sm:items-end"
                  >
                    <div className="flex flex-1 flex-col gap-1.5">
                      <Label htmlFor="codigoSessao">Código da sessão</Label>
                      <Input
                        id="codigoSessao"
                        placeholder="Ex.: CINE-1-A7B2"
                        value={codigoSessao}
                        onChange={(e) => setCodigoSessao(e.target.value)}
                        disabled={resgatando}
                        className="font-mono uppercase"
                        required
                      />
                    </div>
                    <Button type="submit" disabled={resgatando}>
                      <Ticket />
                      {resgatando ? "Validando..." : "Resgatar ticket"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}

            {erroTickets && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{erroTickets}</AlertDescription>
              </Alert>
            )}

            {carregandoTickets ? (
              <div className="h-28 animate-pulse rounded-base border-2 border-border bg-sand shadow-shadow" />
            ) : tickets.length === 0 ? (
              <Card size="sm" className="bg-sand">
                <CardContent className="flex items-center gap-3 text-sm text-brown">
                  <Ticket className="size-5 shrink-0" />
                  Nenhum ticket obtido ainda. Participe de uma sessão presencial
                  do filme vencedor!
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {tickets.map((ticket) => (
                  <TicketCard key={ticket.id} ticket={ticket} />
                ))}
              </div>
            )}
          </div>

          <div className="border-b-2 border-border pb-2">
            <h2 className="text-xl font-heading">Atividade no Jornal</h2>
            <p className="text-sm text-brown">
              Publicações e respostas, das mais recentes às mais antigas.
            </p>
          </div>
        </>
      )}

      <JornalLista
        {...pagina}
        vazio="Nenhuma publicação ou resposta no Jornal ainda."
      />
    </section>
  );
}

export function PerfilPage() {
  const { id } = useParams();
  const numero = Number(id);
  if (!Number.isSafeInteger(numero) || numero <= 0 || numero > 2147483647) {
    return (
      <p>
        Perfil inválido.{" "}
        <Link to="/jornal" className="underline">
          Voltar ao Jornal
        </Link>
      </p>
    );
  }
  return <Perfil key={numero} id={numero} />;
}
