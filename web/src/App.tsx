import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Navbar } from "@/components/Navbar";
import { AuthProvider } from "@/context/AuthContext";
import { AdminPage } from "@/pages/AdminPage";
import { CadastroPage } from "@/pages/CadastroPage";
import { LoginPage } from "@/pages/LoginPage";
import { PortfolioPage } from "@/pages/PortfolioPage";
import { VotacaoPage } from "@/pages/VotacaoPage";

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
            <Routes>
              <Route path="/" element={<VotacaoPage />} />
              <Route path="/portfolio" element={<PortfolioPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/cadastro" element={<CadastroPage />} />
              <Route path="/admin" element={<AdminPage />} />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
