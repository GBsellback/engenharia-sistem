import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';

import { Sidebar } from './components/Sidebar';
import { Gabaritos } from './pages/Gabaritos';
import { Indicadores } from './pages/Indicadores';
import { Kanban, User } from './pages/Kanban';
import { Compras } from './pages/Compras';
import { MelhoriasProcesso } from './pages/MelhoriasProcesso';
import { ProjetosMelhoria } from './pages/ProjetosMelhoria';
import { ContextMenuProvider } from './components/ContextMenu';


// Componente App Principal
export default function App() {
  const [loggedUser, setLoggedUser] = useState<User | null>(null);

  // Controle de Telas (Login vs Cadastro)
  const [isRegistering, setIsRegistering] = useState(false);
  const [loading, setLoading] = useState(false);
  const [systemMessage, setSystemMessage] = useState({ text: "", type: "" });

  // Estados dos Formulários
  const [loginData, setLoginData] = useState({ user: "", pass: "" });
  const [regData, setRegData] = useState({ name: "", initials: "", pass: "", sectorCode: "" });

  // ==========================================
  // FUNÇÃO DE LOGIN (Conectada ao BD)
  // ==========================================
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setSystemMessage({ text: "", type: "" });

    console.log("📤 Enviando requisição de login com:", loginData);

    try {
      const response = await fetch("http://localhost:3000/api/users/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });

      if (!response.ok) throw new Error("Credenciais inválidas.");

      const userData = await response.json();
      console.log("📥 Dados do usuário logado recebidos com sucesso:", userData);
      try {
        const perUserRaw = localStorage.getItem(`agross_user_profile_meta_${userData.id}`);
        if (perUserRaw) {
          const meta = JSON.parse(perUserRaw);
          setLoggedUser({ ...userData, ...meta });
          return;
        }
      } catch {
        // ignore
      }
      setLoggedUser(userData);
    } catch (error) {
      console.error("⚠️ Falha no login do front-end");
      setSystemMessage({ text: "Usuário ou senha incorretos.", type: "danger" });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // FUNÇÃO DE CADASTRO (Protegida por Chave)
  // ==========================================
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setSystemMessage({ text: "", type: "" });

    try {
      const response = await fetch("http://localhost:3000/api/users/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(regData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Erro ao criar conta.");
      }

      setSystemMessage({ text: "Conta criada com sucesso! Faça o login.", type: "success" });
      setIsRegistering(false); // Volta para a tela de login
      setRegData({ name: "", initials: "", pass: "", sectorCode: "" });
    } catch (error: any) {
      setSystemMessage({ text: error.message, type: "danger" });
    } finally {
      setLoading(false);
    }
  };

  const toasterElement = (
    <Toaster
      position="bottom-right"
      gutter={10}
      containerStyle={{ zIndex: 99999, bottom: 24, right: 24 }}
      toastOptions={{
        duration: 4000,
        style: {
          fontSize: '0.9rem',
          fontWeight: 500,
          borderRadius: '12px',
          backgroundColor: '#ffffff',
          color: '#1e293b',
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
          border: '1px solid #e2e8f0',
          padding: '12px 16px'
        },
        success: {
          style: {
            borderLeft: '4px solid #10b981',
          },
          iconTheme: {
            primary: '#10b981',
            secondary: '#ffffff',
          },
        },
        error: {
          style: {
            borderLeft: '4px solid #ef4444',
          },
          iconTheme: {
            primary: '#ef4444',
            secondary: '#ffffff',
          },
        }
      }}
    />
  );

  // =======================================================
  // PORTÃO DE ENTRADA: Renderiza Login ou Cadastro
  // =======================================================
  if (!loggedUser) {
    return (
      <div className="vh-100 w-100 d-flex align-items-center justify-content-center" style={{ backgroundColor: '#0f172a' }}>
        {toasterElement}
        <div className="card border-0 shadow-lg rounded-4 overflow-hidden transition-all" style={{ width: '100%', maxWidth: '420px', animation: 'slideDownControl 0.3s ease-out' }}>

          <div className="p-4 text-center" style={{ backgroundColor: '#1e293b' }}>
            <h4 className="fw-bold text-white mb-0 d-flex align-items-center justify-content-center gap-2">
              <i className="bi bi-box-seam text-primary"></i> Enterprise
            </h4>
            <div className="text-white opacity-75 small mt-1">Engenharia de Processos</div>
          </div>

          <div className="p-4 p-md-5 bg-white position-relative">

            {systemMessage.text && (
              <div className={`alert alert-${systemMessage.type} py-2 px-3 small fw-bold mb-4 d-flex align-items-center gap-2`} style={{ fontSize: '0.8rem' }}>
                <i className={`bi ${systemMessage.type === 'danger' ? 'bi-exclamation-triangle-fill' : 'bi-check-circle-fill'}`}></i>
                {systemMessage.text}
              </div>
            )}

            {!isRegistering ? (
              /* --- FORMULÁRIO DE LOGIN --- */
              <form onSubmit={handleLogin}>
                <div className="mb-3">
                  <label className="text-muted fw-bold small text-uppercase mb-2">Usuário</label>
                  <div className="position-relative">
                    <i className="bi bi-person position-absolute text-muted" style={{ top: '50%', left: '12px', transform: 'translateY(-50%)' }}></i>
                    <input
                      type="text"
                      autoComplete="off"
                      name="no-autofill-user"
                      className="form-control ps-5 py-2 bg-light border-secondary border-opacity-25"
                      placeholder="Iniciais ou nome"
                      value={loginData.user}
                      onChange={(e) => setLoginData({ ...loginData, user: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="mb-4">
                  <label className="text-muted fw-bold small text-uppercase mb-2">Senha</label>
                  <div className="position-relative">
                    <i className="bi bi-lock position-absolute text-muted" style={{ top: '50%', left: '12px', transform: 'translateY(-50%)' }}></i>
                    <input
                      type="password"
                      className="form-control ps-5 py-2 bg-light border-secondary border-opacity-25"
                      placeholder="••••••••"
                      value={loginData.pass}
                      onChange={(e) => setLoginData({ ...loginData, pass: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <button type="submit" disabled={loading} className="btn btn-primary w-100 fw-bold py-2 rounded-3 shadow-sm mb-3">
                  {loading ? 'Validando...' : 'Acessar Sistema'} <i className="bi bi-arrow-right ms-1"></i>
                </button>

                <div className="text-center">
                  <span className="text-muted small">Não possui acesso? </span>
                  <span className="text-primary fw-bold small cursor-pointer text-decoration-underline" onClick={() => { setIsRegistering(true); setSystemMessage({ text: "", type: "" }); }}>
                    Criar conta
                  </span>
                </div>
              </form>
            ) : (
              /* --- FORMULÁRIO DE CADASTRO RESTREITO --- */
              <form onSubmit={handleRegister}>
                <div className="row g-2 mb-3">
                  <div className="col-8">
                    <label className="text-muted fw-bold small text-uppercase mb-2">Nome Completo</label>
                    <input
                      type="text"
                      className="form-control py-2 bg-light border-secondary border-opacity-25"
                      placeholder="Ex: João Silva"
                      value={regData.name}
                      onChange={(e) => setRegData({ ...regData, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-4">
                    <label className="text-muted fw-bold small text-uppercase mb-2">Iniciais</label>
                    <input
                      type="text"
                      className="form-control py-2 bg-light border-secondary border-opacity-25 text-center text-uppercase"
                      placeholder="JS"
                      maxLength={3}
                      value={regData.initials}
                      onChange={(e) => setRegData({ ...regData, initials: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="text-muted fw-bold small text-uppercase mb-2">Criar Senha</label>
                  <input
                    type="password"
                    className="form-control py-2 bg-light border-secondary border-opacity-25"
                    placeholder="••••••••"
                    value={regData.pass}
                    onChange={(e) => setRegData({ ...regData, pass: e.target.value })}
                    required
                  />
                </div>

                <div className="mb-4">
                  <label className="text-primary fw-bold small text-uppercase mb-2">
                    <i className="bi bi-key-fill me-1"></i> Chave de Liberação do Setor
                  </label>
                  <input
                    type="password"
                    className="form-control py-2 bg-primary bg-opacity-10 border-primary border-opacity-50 text-dark fw-bold"
                    placeholder="Solicite ao seu gestor"
                    value={regData.sectorCode}
                    onChange={(e) => setRegData({ ...regData, sectorCode: e.target.value })}
                    required
                  />
                </div>

                <button type="submit" disabled={loading} className="btn btn-success w-100 fw-bold py-2 rounded-3 shadow-sm mb-3">
                  {loading ? 'Cadastrando...' : 'Registrar Usuário'}
                </button>

                <div className="text-center">
                  <i className="bi bi-arrow-left me-1 text-secondary"></i>
                  <span className="text-secondary fw-bold small cursor-pointer hover-text-dark" onClick={() => { setIsRegistering(false); setSystemMessage({ text: "", type: "" }); }}>
                    Voltar para o Login
                  </span>
                </div>
              </form>
            )}

          </div>
        </div>
      </div>
    );
  }

  // =======================================================
  // SISTEMA LIBERADO: Renderiza as rotas e o Menu Lateral
  // =======================================================
  return (
    <BrowserRouter>
      <ContextMenuProvider>
        <div
          className="d-flex flex h-screen w-screen overflow-hidden bg-slate-50"
          style={{ height: '100vh', width: '100vw', overflow: 'hidden', backgroundColor: '#f8fafc' }}
        >
          {toasterElement}

          <Sidebar
            loggedUser={loggedUser}
            onUpdateUser={(updatedUser: any) =>
              setLoggedUser(
                updatedUser
                  ? { ...updatedUser, avatarUrl: updatedUser.avatarUrl ?? '' }
                  : null
              )
            }
          />

          <main
            className="flex-grow-1 d-flex flex-column flex-1 min-w-0 flex flex-col h-full overflow-x-hidden transition-all duration-300 ease-in-out"
            style={{
              flex: 1,
              minWidth: 0,
              maxWidth: '100%',
              height: '100vh',
              overflowX: 'hidden',
              overflowY: 'auto',
              backgroundColor: '#f8fafc',
              transition: 'all 0.3s ease-in-out',
            }}
          >
            <Routes>
              <Route path="/" element={<Navigate to="/kanban" replace />} />
              <Route path="/kanban" element={<Kanban loggedUser={loggedUser} />} />
              <Route path="/gabaritos" element={<Gabaritos />} />
              <Route path="/indicadores" element={<Indicadores />} />
              <Route path="/compras" element={<Compras />} />
              <Route path="/melhorias-processo" element={<MelhoriasProcesso />} />
              <Route path="/projetos-melhoria" element={<ProjetosMelhoria />} />
              <Route path="*" element={<Navigate to="/kanban" replace />} />
            </Routes>
          </main>
        </div>
      </ContextMenuProvider>
    </BrowserRouter>
  );
}