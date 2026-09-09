import { NavLink } from "react-router-dom";

// 1. Tipagem para receber os dados do usuário logado
export interface User {
  id: string;
  name: string;
  avatarUrl?: string;
  initials: string;
  role?: string;
}

interface SidebarProps {
  loggedUser?: User;
}

export const Sidebar = ({ loggedUser }: SidebarProps) => {
  // Se houver um usuário logado real, usa ele. Caso contrário, exibe um estado de "Convidado/Não logado" em vez de chutar um nome fixo.
  const currentUser = loggedUser || {
    id: "guest",
    name: "Usuário",
    initials: "US",
    role: "Sessão Convidada"
  };

  return (
    <div
      className="d-flex flex-column flex-shrink-0 p-3 text-white bg-dark"
      style={{
        width: "280px",
        height: "100vh", 
        position: "sticky", 
        top: 0, 
        overflowY: "auto", 
      }}
    >
      <a
        href="/"
        className="d-flex align-items-center mb-3 mb-md-0 me-md-auto text-white text-decoration-none"
      >
        <i className="bi bi-diagram-3-fill fs-3 me-2 text-primary"></i>
        {/* Título alterado para Engenharia de Processos com quebra de linha */}
        <span className="fs-5 fw-bold lh-sm">
          Engenharia de<br />Processos
        </span>
      </a>
      <hr />
      
      <ul className="nav nav-pills flex-column mb-auto gap-2">
        {/* Kanban movido para o topo da lista */}
        <li className="nav-item">
          <NavLink
            to="/kanban"
            className={({ isActive }: { isActive: boolean }) =>
              `nav-link text-white ${isActive ? "bg-primary fw-bold shadow-sm" : ""}`
            }
          >
            <i className="bi bi-kanban me-2"></i> Kanban de Tarefas
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/"
            className={({ isActive }: { isActive: boolean }) =>
              `nav-link text-white ${isActive ? "bg-primary fw-bold shadow-sm" : ""}`
            }
          >
            <i className="bi bi-speedometer2 me-2"></i> Dashboard
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/indicadores"
            className={({ isActive }: { isActive: boolean }) =>
              `nav-link text-white ${isActive ? "bg-primary fw-bold shadow-sm" : ""}`
            }
          >
            <i className="bi bi-graph-up-arrow me-2"></i> Indicadores
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/gabaritos"
            className={({ isActive }: { isActive: boolean }) =>
              `nav-link text-white ${isActive ? "bg-primary fw-bold shadow-sm" : ""}`
            }
          >
            <i className="bi bi-tools me-2"></i> Gabaritos
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/instrucoes"
            className={({ isActive }: { isActive: boolean }) =>
              `nav-link text-white ${isActive ? "bg-primary fw-bold shadow-sm" : ""}`
            }
          >
            <i className="bi bi-file-earmark-richtext me-2"></i> Instruções (ITs)
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/cronoanalise"
            className={({ isActive }: { isActive: boolean }) =>
              `nav-link text-white ${isActive ? "bg-primary fw-bold shadow-sm" : ""}`
            }
          >
            <i className="bi bi-stopwatch me-2"></i> Cronoanálise
          </NavLink>
        </li>
      </ul>
      
      {/* Container flexível para jogar o rodapé para o final */}
      <div className="mt-auto">
        <hr className="opacity-25" />
        
        {/* Identificação da Empresa */}
        <div className="d-flex align-items-center mb-3 px-2 text-white text-opacity-75">
          <i className="bi bi-buildings fs-5 me-2"></i>
          <strong style={{ fontSize: "0.9rem", letterSpacing: "0.5px" }}>Enterprise</strong>
        </div>

        {/* Card do Usuário Logado Integrado */}
        <div 
          className="d-flex align-items-center gap-3 p-2 rounded-3 transition-all cursor-pointer" 
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(255, 255, 255, 0.1)' }}
          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'}
          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.05)'}
        >
          {currentUser.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              className="rounded-circle shadow-sm"
              style={{ width: '38px', height: '38px', objectFit: 'cover' }}
            />
          ) : (
            <div
              className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold shadow-sm flex-shrink-0"
              style={{ width: '38px', height: '38px', fontSize: '0.9rem' }}
            >
              {currentUser.initials}
            </div>
          )}
          
          <div className="d-flex flex-column overflow-hidden w-100">
            <span className="fw-bold text-white text-truncate" style={{ fontSize: '0.85rem', lineHeight: '1.2' }} title={currentUser.name}>
              {currentUser.name}
            </span>
            <span className="text-white text-opacity-50 text-truncate fw-medium mt-1" style={{ fontSize: '0.65rem', lineHeight: '1' }}>
              {currentUser.role}
            </span>
          </div>
          
          {/* Ícone de engrenagem interativo */}
          <i className="bi bi-gear-fill ms-auto text-white text-opacity-50 small hover-text-opacity-100 transition-all pe-1"></i>
        </div>
      </div>
    </div>
  );
};