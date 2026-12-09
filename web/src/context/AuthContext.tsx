import * as React from "react";
import {
  api,
  lerTokenSalvo,
  salvarToken,
  type Usuario,
} from "@/api/client";

interface AuthContextValue {
  usuario: Usuario | null;
  carregando: boolean;
  login(email: string, senha: string): Promise<void>;
  cadastrar(nome: string, email: string, senha: string): Promise<void>;
  logout(): Promise<void>;
  atualizarUsuario(usuario: Usuario): void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = React.useState<Usuario | null>(null);
  const [carregando, setCarregando] = React.useState(true);

  React.useEffect(() => {
    const token = lerTokenSalvo();
    if (!token) {
      setCarregando(false);
      return;
    }

    api
      .obterMe()
      .then((res) => setUsuario(res.usuario))
      .catch(() => {
        salvarToken(null);
        setUsuario(null);
      })
      .finally(() => setCarregando(false));
  }, []);

  async function login(email: string, senha: string) {
    const res = await api.login(email, senha);
    salvarToken(res.token);
    setUsuario(res.usuario);
  }

  async function cadastrar(nome: string, email: string, senha: string) {
    await api.cadastrar(nome, email, senha);
    await login(email, senha);
  }

  async function logout() {
    try {
      await api.logout();
    } catch {
      // ignora caso a sessão já tenha expirado
    } finally {
      salvarToken(null);
      setUsuario(null);
    }
  }

  function atualizarUsuario(novoUsuario: Usuario) {
    setUsuario(novoUsuario);
  }

  return (
    <AuthContext.Provider
      value={{ usuario, carregando, login, cadastrar, logout, atualizarUsuario }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider");
  }
  return ctx;
}
