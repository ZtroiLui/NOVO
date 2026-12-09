import { Clapperboard, LogOut, Newspaper, Shield, UserRound, Vote } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AvatarUsuario } from "@/components/AvatarUsuario";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

export function Navbar() {
  const { usuario, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  function linkAtivo(caminho: string) {
    return location.pathname === caminho;
  }

  return (
    <header className="border-b-2 border-border bg-secondary-background">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-base border-2 border-border bg-main shadow-shadow">
            <Clapperboard className="size-5 text-main-foreground" />
          </div>
          <div>
            <span className="block text-xl font-heading tracking-tight">
              Filmático
            </span>
            <span className="block font-mono text-xs text-brown">
              ICT-UNIFESP
            </span>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-2">
          <Link to="/">
            <Button
              variant={linkAtivo("/") ? "default" : "neutral"}
              size="sm"
            >
              <Vote />
              Votação
            </Button>
          </Link>

          <Link to="/portfolio">
            <Button
              variant={linkAtivo("/portfolio") ? "default" : "neutral"}
              size="sm"
            >
              Portfólio
            </Button>
          </Link>

          <Link to="/jornal">
            <Button
              variant={location.pathname.startsWith("/jornal") ? "default" : "neutral"}
              size="sm"
            >
              <Newspaper />
              Jornal
            </Button>
          </Link>

          {usuario?.papel === "organizador" && (
            <Link to="/admin">
              <Button
                variant={linkAtivo("/admin") ? "default" : "sand"}
                size="sm"
              >
                <Shield />
                Organizador
              </Button>
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-3">
          {usuario ? (
            <>
              <div className="hidden sm:flex items-center gap-2">
                <AvatarUsuario
                  userId={usuario.id}
                  nome={usuario.nome}
                  fotoAtualizadaEm={usuario.fotoPerfilAtualizadaEm}
                  tamanho="sm"
                />
                <span className="text-sm font-heading">{usuario.nome}</span>
                <Badge
                  variant={
                    usuario.papel === "organizador" ? "brown" : "sand"
                  }
                >
                  {usuario.papel}
                </Badge>
              </div>
              <Link to={`/perfil/${usuario.id}`}>
                <Button variant={linkAtivo(`/perfil/${usuario.id}`) ? "default" : "neutral"} size="sm">
                  <UserRound />
                  Meu perfil
                </Button>
              </Link>
              <Button
                variant="neutral"
                size="sm"
                onClick={handleLogout}
                title="Sair da conta"
              >
                <LogOut />
                Sair
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login">
                <Button
                  variant="neutral"
                  size="sm"
                  className={cn(linkAtivo("/login") && "bg-sand")}
                >
                  Entrar
                </Button>
              </Link>
              <Link to="/cadastro">
                <Button size="sm">Cadastrar</Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
