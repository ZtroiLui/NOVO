import { AlertCircle, LogIn } from "lucide-react";
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = React.useState("");
  const [senha, setSenha] = React.useState("");
  const [erro, setErro] = React.useState<string | null>(null);
  const [enviando, setEnviando] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await login(email, senha);
      navigate("/");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao realizar login");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Entrar no Filmático</CardTitle>
          <CardDescription>
            Use seu e-mail institucional da UNIFESP para participar das votações.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {erro && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertTitle>Não foi possível entrar</AlertTitle>
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="email">E-mail institucional</Label>
              <Input
                id="email"
                type="email"
                placeholder="seu.nome@unifesp.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="senha">Senha</Label>
              <Input
                id="senha"
                type="password"
                placeholder="••••••"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
              />
            </div>

            <Button type="submit" disabled={enviando} className="mt-2 w-full">
              <LogIn />
              {enviando ? "Entrando..." : "Entrar"}
            </Button>

            <p className="text-center text-sm text-brown">
              Ainda não tem conta?{" "}
              <Link to="/cadastro" className="font-heading underline">
                Cadastre-se como membro
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
