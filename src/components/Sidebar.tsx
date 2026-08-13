import { NavLink } from "react-router-dom";

export const Sidebar = () => {
  return (
    <div
      className="d-flex flex-column flex-shrink-0 p-3 text-white bg-dark"
      style={{
        width: "280px",
        height: "100vh", // Trava a altura exatamente no tamanho do monitor
        position: "sticky", // Faz o menu grudar na tela
        top: 0, // Gruda exatamente no topo
        overflowY: "auto", // Cria uma barra de rolagem interna só pro menu caso a tela seja muito pequena
      }}
    >
      <a
        href="/"
        className="d-flex align-items-center mb-3 mb-md-0 me-md-auto text-white text-decoration-none"
      >
        <i className="bi bi-diagram-3-fill fs-3 me-2 text-primary"></i>
        <span className="fs-5 fw-bold">Engenharia</span>
      </a>
      <hr />
      <ul className="nav nav-pills flex-column mb-auto gap-2">
        <li className="nav-item">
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
            <i className="bi bi-file-earmark-richtext me-2"></i> Instruções
            (ITs)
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
        <li>
          <NavLink
            to="/kanban"
            className={({ isActive }: { isActive: boolean }) =>
              `nav-link text-white ${isActive ? "bg-primary fw-bold shadow-sm" : ""}`
            }
          >
            <i className="bi bi-kanban me-2"></i> Kanban de Tarefas
          </NavLink>
        </li>
      </ul>
      <hr />
      <div className="d-flex align-items-center">
        <i className="bi bi-person-circle fs-4 me-2"></i>
        <strong>Agross do Brasil</strong>
      </div>
    </div>

  );
};
