import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Navbar } from "@/components/Navbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AuthProvider } from "@/context/AuthContext";
import { CadastroPage } from "@/pages/CadastroPage";
import { LoginPage } from "@/pages/LoginPage";
import { PortfolioPage } from "@/pages/PortfolioPage";

function EmConstrucao({ titulo }: { titulo: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
      </CardHeader>
      <CardContent className="text-brown">
        Página em construção para a próxima etapa.
      </CardContent>
    </Card>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
            <Routes>
              <Route
                path="/"
                element={<EmConstrucao titulo="Votação da Semana" />}
              />
              <Route path="/portfolio" element={<PortfolioPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/cadastro" element={<CadastroPage />} />
              <Route
                path="/admin"
                element={<EmConstrucao titulo="Painel do Organizador" />}
              />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
