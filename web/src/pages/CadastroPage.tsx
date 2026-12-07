import { AlertCircle, UserPlus } from "lucide-react";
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

export function CadastroPage() {
  const { cadastrar } = useAuth();
  const navigate = useNavigate();

  const [nome, setNome] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [senha, setSenha] = React.useState("");
  const [erro, setErro] = React.useState<string | null>(null);
  const [enviando, setEnviando] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    if (!email.trim().toLowerCase().endsWith("@unifesp.br")) {
      setErro("Informe um e-mail institucional válido (@unifesp.br).");
      return;
    }

    setEnviando(true);
    try {
      await cadastrar(nome, email, senha);
      navigate("/");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao criar conta");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Criar conta de Membro</CardTitle>
          <CardDescription>
            Exclusivo para estudantes e comunidade acadêmica (@unifesp.br).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {erro && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertTitle>Erro no cadastro</AlertTitle>
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="nome">Nome completo</Label>
              <Input
                id="nome"
                type="text"
                placeholder="Ex.: Maria Silva"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="email">E-mail institucional (@unifesp.br)</Label>
              <Input
                id="email"
                type="email"
                placeholder="maria.silva@unifesp.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="senha">Senha (mínimo 6 caracteres)</Label>
              <Input
                id="senha"
                type="password"
                placeholder="••••••"
                minLength={6}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
              />
            </div>

            <Button type="submit" disabled={enviando} className="mt-2 w-full">
              <UserPlus />
              {enviando ? "Cadastrando..." : "Criar conta"}
            </Button>

            <p className="text-center text-sm text-brown">
              Já possui cadastro?{" "}
              <Link to="/login" className="font-heading underline">
                Fazer login
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
