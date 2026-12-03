import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { NavLink } from "react-router-dom";
import toast from "react-hot-toast";

export interface User {
  id: string | number;
  name: string;
  avatarUrl?: string;
  initials?: string;
  role?: string;
  avatarColor?: string | null;
}

interface SidebarProps {
  loggedUser?: User | null;
  onUpdateUser?: (updatedUser: any) => void;
}

const AVATAR_COLOR_PRESETS = [
  { id: "blue", label: "Azul Royal", value: "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)", swatch: "#2563eb" },
  { id: "teal", label: "Esmeralda / Teal", value: "linear-gradient(135deg, #14b8a6 0%, #0f766e 100%)", swatch: "#0d9488" },
  { id: "indigo", label: "Índigo", value: "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)", swatch: "#4f46e5" },
  { id: "violet", label: "Roxo", value: "linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)", swatch: "#7c3aed" },
  { id: "pink", label: "Rosa / Fúcsia", value: "linear-gradient(135deg, #ec4899 0%, #be185d 100%)", swatch: "#db2777" },
  { id: "amber", label: "Laranja", value: "linear-gradient(135deg, #f59e0b 0%, #b45309 100%)", swatch: "#ea580c" },
  { id: "cyan", label: "Ciano", value: "linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)", swatch: "#0891b2" },
  { id: "slate", label: "Grafite", value: "linear-gradient(135deg, #475569 0%, #1e293b 100%)", swatch: "#334155" },
];

export const Sidebar = ({ loggedUser, onUpdateUser }: SidebarProps) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("agross_sidebar_collapsed");
      if (saved !== null) return saved === "true";
      return typeof window !== "undefined" && window.innerWidth < 1024;
    } catch {
      return false;
    }
  });

  const [isSmallScreen, setIsSmallScreen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 1024 : false
  );

  useEffect(() => {
    const handleResize = () => {
      const small = window.innerWidth < 1024;
      setIsSmallScreen((prev) => {
        if (!prev && small) {
          setIsCollapsed(true);
        }
        return small;
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("agross_sidebar_collapsed", String(isCollapsed));
    } catch {
      // ignore storage errors
    }
    const t1 = setTimeout(() => window.dispatchEvent(new Event("resize")), 100);
    const t2 = setTimeout(() => window.dispatchEvent(new Event("resize")), 310);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isCollapsed]);

  const storedMeta = (() => {
    try {
      const id = loggedUser?.id || "gb";
      const raw =
        localStorage.getItem(`agross_user_profile_meta_${id}`) ||
        localStorage.getItem("agross_user_profile_meta_active");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const currentUser: User = {
    id: loggedUser?.id ?? storedMeta?.id ?? "gb",
    name: loggedUser?.name || storedMeta?.name || "GB",
    initials: loggedUser?.initials || storedMeta?.initials || "GB",
    role: loggedUser?.role || storedMeta?.role || "Engenharia",
    avatarUrl: loggedUser?.avatarUrl ?? storedMeta?.avatarUrl ?? "",
    avatarColor: loggedUser?.avatarColor || storedMeta?.avatarColor || AVATAR_COLOR_PRESETS[0].value,
  };

  // Estados do Modal de Configuração de Perfil
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profileForm, setProfileForm] = useState({
    name: currentUser.name,
    initials: currentUser.initials || "GB",
    role: currentUser.role || "Engenharia",
    avatarUrl: currentUser.avatarUrl || "",
    avatarColor: currentUser.avatarColor || AVATAR_COLOR_PRESETS[0].value,
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const openProfileModal = () => {
    setProfileForm({
      name: currentUser.name,
      initials: currentUser.initials || "GB",
      role: currentUser.role || "Engenharia",
      avatarUrl: currentUser.avatarUrl || "",
      avatarColor: currentUser.avatarColor || AVATAR_COLOR_PRESETS[0].value,
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
    setShowPasswordSection(false);
    setIsProfileModalOpen(true);
  };

  useEffect(() => {
    if (!isProfileModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsProfileModalOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isProfileModalOpen]);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("http://localhost:3000/api/upload", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error("Falha no upload");
      const data = await res.json();
      if (data?.url) {
        setProfileForm((prev) => ({ ...prev, avatarUrl: data.url }));
        toast.success("Foto carregada! Clique em Salvar Perfil para confirmar.");
      }
    } catch (err) {
      console.error("Erro ao enviar foto de perfil:", err);
      toast.error("Não foi possível enviar a imagem para o servidor.");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = profileForm.name.trim();
    const cleanInitials = profileForm.initials.trim().toUpperCase().slice(0, 3);
    const cleanRole = profileForm.role.trim() || "Engenharia";

    if (!cleanName || !cleanInitials) {
      toast.error("Preencha o Nome Completo e as Iniciais.");
      return;
    }

    if (showPasswordSection && (profileForm.newPassword || profileForm.confirmPassword)) {
      if (!profileForm.currentPassword) {
        toast.error("Informe sua senha atual para alterar a senha.");
        return;
      }
      if (profileForm.newPassword.length < 4) {
        toast.error("A nova senha deve ter pelo menos 4 caracteres.");
        return;
      }
      if (profileForm.newPassword !== profileForm.confirmPassword) {
        toast.error("A confirmação da nova senha não confere.");
        return;
      }
    }

    setSavingProfile(true);
    try {
      const payload: Record<string, any> = {
        name: cleanName,
        initials: cleanInitials,
        role: cleanRole,
        avatarUrl: profileForm.avatarUrl,
        avatarColor: profileForm.avatarColor,
      };
      if (showPasswordSection && profileForm.newPassword) {
        payload.currentPassword = profileForm.currentPassword;
        payload.newPassword = profileForm.newPassword;
      }

      let updatedFromServer: Partial<User> = {};
      try {
        const res = await fetch(`http://localhost:3000/api/users/${currentUser.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          updatedFromServer = await res.json();
        } else if (res.status === 401 || res.status === 409 || res.status === 400) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "Não foi possível validar os dados informados.");
        }
        // Se retornar 404 (ex: servidor backend não reiniciado após nova rota), prossegue com sincronização local + Kanban
      } catch (fetchErr: any) {
        if (
          fetchErr?.message &&
          (fetchErr.message.includes("senha") ||
            fetchErr.message.includes("iniciais") ||
            fetchErr.message.includes("obrigatórios") ||
            fetchErr.message.includes("validar"))
        ) {
          throw fetchErr;
        }
        console.warn("Aviso: rota PUT /api/users/:id indisponível ou servidor sem restart; aplicando sincronização direta.", fetchErr);
      }

      const finalUser: User = {
        ...currentUser,
        ...updatedFromServer,
        name: cleanName,
        initials: cleanInitials,
        role: cleanRole,
        avatarUrl: profileForm.avatarUrl,
        avatarColor: profileForm.avatarColor,
      };

      try {
        const metaStr = JSON.stringify({
          id: finalUser.id,
          name: cleanName,
          initials: cleanInitials,
          role: cleanRole,
          avatarUrl: profileForm.avatarUrl,
          avatarColor: profileForm.avatarColor,
        });
        localStorage.setItem(`agross_user_profile_meta_${finalUser.id}`, metaStr);
        localStorage.setItem("agross_user_profile_meta_active", metaStr);
      } catch {
        // ignore storage errors
      }

      if (onUpdateUser) {
        onUpdateUser(finalUser);
      }
      window.dispatchEvent(new CustomEvent("agross:user-updated", { detail: finalUser }));
      toast.success("Configurações de perfil atualizadas com sucesso!");
      setIsProfileModalOpen(false);
    } catch (err: any) {
      toast.error(err.message || "Não foi possível salvar as alterações.");
    } finally {
      setSavingProfile(false);
    }
  };

  const navItems = [
    { to: "/kanban", label: "Kanban de Tarefas", icon: "bi-kanban" },
    { to: "/indicadores", label: "Indicadores", icon: "bi-graph-up" },
    { to: "/gabaritos", label: "Gabaritos", icon: "bi-tools" },
    { to: "/compras", label: "Compras e OPs", icon: "bi-cart3" },
    { to: "/melhorias-processo", label: "Melhorias de Processo", icon: "bi-lightbulb" },
    { to: "/projetos-melhoria", label: "Projetos de Infraestrutura", icon: "bi-building" },
  ];

  const handleLogout = () => {
    if (onUpdateUser) {
      onUpdateUser(null);
    }
  };

  const toggleDrawer = () => {
    setIsCollapsed((prev) => !prev);
  };

  const userInitials = currentUser.initials
    ? currentUser.initials.trim().toUpperCase().slice(0, 3)
    : "GB";

  const isOverlayOpen = isSmallScreen && !isCollapsed;

  return (
    <>
      {/* Spacer para telas pequenas (< 1024px) quando a gaveta abre como overlay */}
      {isOverlayOpen && (
        <div
          className="flex-shrink-0"
          style={{ width: "72px", height: "100vh" }}
          aria-hidden="true"
        />
      )}

      {/* Backdrop escurecido com blur em telas pequenas (< 1024px) quando a gaveta está aberta */}
      {isOverlayOpen && (
        <div
          className="backdrop-blur-sm"
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.45)",
            backdropFilter: "blur(3px)",
            zIndex: 1140,
            animation: "fadeIn 0.2s ease-out",
          }}
          onClick={() => setIsCollapsed(true)}
        />
      )}

      <aside
        className={`d-flex flex-column flex-shrink-0 shrink-0 text-white transition-[width] duration-300 ease-in-out ${isCollapsed ? "w-[72px] sidebar-drawer-collapsed" : "w-64 sidebar-drawer-expanded"
          }`}
        style={{
          width: isCollapsed ? "72px" : "256px",
          height: "100vh",
          position: isOverlayOpen ? "fixed" : "relative",
          top: 0,
          left: 0,
          backgroundColor: "#0b132b",
          borderRight: "1px solid rgba(255, 255, 255, 0.08)",
          padding: isCollapsed ? "1.25rem 0.6rem" : "1.25rem 1rem",
          zIndex: isOverlayOpen ? 1150 : 105,
          transition:
            "width 0.3s cubic-bezier(0.4, 0, 0.2, 1), padding 0.3s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.3s ease",
          boxShadow: isOverlayOpen ? "10px 0 30px rgba(0, 0, 0, 0.35)" : "none",
          userSelect: "none",
        }}
      >
        <style>{`
          .sidebar-nav-item {
            transition: background-color 0.18s ease-in-out, color 0.18s ease-in-out, padding 0.25s ease;
            position: relative;
            white-space: nowrap;
          }
          .sidebar-nav-item:hover {
            background-color: rgba(255, 255, 255, 0.08) !important;
            color: #ffffff !important;
          }
          .sidebar-logout-btn:hover {
            color: #ef4444 !important;
            background-color: rgba(239, 68, 68, 0.15) !important;
          }
          .sidebar-user-card {
            cursor: pointer;
            transition: background-color 0.18s ease, border-color 0.18s ease, transform 0.15s ease;
          }
          .sidebar-user-card:hover {
            background-color: rgba(255, 255, 255, 0.1) !important;
            border-color: rgba(255, 255, 255, 0.22) !important;
          }
          .sidebar-user-card:hover .sidebar-user-gear {
            opacity: 1 !important;
            color: #60a5fa !important;
          }
          .sidebar-single-toggle-btn {
            position: absolute;
            top: 24px;
            right: -12px;
            width: 24px;
            height: 24px;
            border-radius: 9999px;
            background-color: #ffffff;
            border: 1px solid #e2e8f0;
            box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
            color: #475569;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            z-index: 20;
            padding: 0;
            transition: color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
          }
          .sidebar-single-toggle-btn:hover {
            color: #2563eb;
            border-color: #93c5fd;
            box-shadow: 0 3px 10px rgba(37, 99, 235, 0.22);
          }
          /* Tooltip elegante à direita quando recolhido */
          .sidebar-drawer-collapsed [data-tooltip]:hover::after {
            content: attr(data-tooltip);
            position: absolute;
            left: calc(100% + 14px);
            top: 50%;
            transform: translateY(-50%);
            background-color: #0f172a;
            color: #ffffff;
            font-size: 0.78rem;
            font-weight: 600;
            padding: 6px 12px;
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            box-shadow: 0 8px 20px rgba(15, 23, 42, 0.35);
            white-space: nowrap;
            z-index: 2500;
            pointer-events: none;
          }
          .sidebar-drawer-collapsed [data-tooltip]:hover::before {
            content: "";
            position: absolute;
            left: calc(100% + 8px);
            top: 50%;
            transform: translateY(-50%);
            border-width: 5px 6px 5px 0;
            border-style: solid;
            border-color: transparent #0f172a transparent transparent;
            z-index: 2501;
            pointer-events: none;
          }
        `}</style>

        {/* Botão Único de Recolhimento na Borda Direita */}
        <button
          type="button"
          className="sidebar-single-toggle-btn -right-3 top-6 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-sm text-slate-600 hover:text-blue-600 flex items-center justify-center z-20"
          onClick={toggleDrawer}
          title={isCollapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
          aria-label={isCollapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
        >
          <i
            className="bi bi-chevron-left"
            style={{
              fontSize: "0.75rem",
              lineHeight: 1,
              display: "inline-block",
              transform: isCollapsed ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 0.3s ease",
            }}
          ></i>
        </button>

        {/* Cabeçalho / Logo (Transição Anti-Flicker sem quebra de linha) */}
        <div
          className="d-flex align-items-center mb-4"
          style={{
            paddingLeft: isCollapsed ? "5px" : "8px",
            transition: "padding 0.3s ease",
            overflow: "hidden",
          }}
        >
          <div
            className="rounded-3 bg-primary d-flex align-items-center justify-content-center shadow-sm flex-shrink-0"
            style={{ width: "38px", height: "38px" }}
          >
            <i className="bi bi-diagram-3-fill fs-5 text-white"></i>
          </div>

          <div
            className="d-flex flex-column lh-sm whitespace-nowrap overflow-hidden transition-opacity duration-200"
            style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              opacity: isCollapsed ? 0 : 1,
              maxWidth: isCollapsed ? "0px" : "180px",
              marginLeft: isCollapsed ? "0px" : "12px",
              transition: "opacity 0.2s ease, max-width 0.28s ease, margin-left 0.28s ease",
              pointerEvents: isCollapsed ? "none" : "auto",
            }}
          >
            <span className="fw-bold text-white" style={{ fontSize: "0.98rem", letterSpacing: "-0.2px" }}>
              Engenharia de
            </span>
            <span className="text-primary fw-bold" style={{ fontSize: "0.85rem" }}>
              Processos
            </span>
          </div>
        </div>

        {/* Navegação Principal */}
        <ul className="nav nav-pills flex-column mb-auto gap-1">
          {navItems.map((item) => (
            <li key={item.to} className="nav-item">
              <NavLink
                to={item.to}
                data-tooltip={item.label}
                onClick={() => {
                  if (isSmallScreen && !isCollapsed) {
                    setIsCollapsed(true);
                  }
                }}
                className={({ isActive }: { isActive: boolean }) =>
                  `nav-link d-flex align-items-center rounded-3 sidebar-nav-item ${isActive
                    ? "bg-primary text-white fw-bold shadow-sm"
                    : "text-white text-opacity-75"
                  }`
                }
                style={{
                  fontSize: "0.88rem",
                  height: "42px",
                  padding: isCollapsed ? "0 13px" : "0 12px",
                  justifyContent: "flex-start",
                  overflow: "visible",
                }}
              >
                <i
                  className={`bi ${item.icon} fs-6 flex-shrink-0 d-inline-flex align-items-center justify-content-center`}
                  style={{ width: "22px" }}
                ></i>
                <span
                  className="whitespace-nowrap overflow-hidden transition-opacity duration-200"
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    opacity: isCollapsed ? 0 : 1,
                    maxWidth: isCollapsed ? "0px" : "180px",
                    marginLeft: isCollapsed ? "0px" : "10px",
                    transition: "opacity 0.18s ease, max-width 0.28s ease, margin-left 0.28s ease",
                  }}
                >
                  {item.label}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Rodapé / Empresa e Usuário */}
        <div className="mt-auto pt-3" style={{ borderTop: "1px solid rgba(255, 255, 255, 0.08)" }}>
          {/* Identificação da Empresa */}
          <div
            data-tooltip="Agross do Brasil"
            className="d-flex align-items-center mb-3 text-white text-opacity-75 position-relative"
            style={{
              paddingLeft: isCollapsed ? "13px" : "8px",
              height: "24px",
              transition: "padding 0.3s ease",
            }}
          >
            <i
              className="bi bi-buildings fs-6 text-white text-opacity-50 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
              style={{ width: "22px" }}
            ></i>
            <span
              className="fw-semibold small whitespace-nowrap overflow-hidden transition-opacity duration-200"
              style={{
                fontSize: "0.82rem",
                letterSpacing: "0.3px",
                whiteSpace: "nowrap",
                overflow: "hidden",
                opacity: isCollapsed ? 0 : 1,
                maxWidth: isCollapsed ? "0px" : "170px",
                marginLeft: isCollapsed ? "0px" : "8px",
                transition: "opacity 0.18s ease, max-width 0.28s ease, margin-left 0.28s ease",
              }}
            >
              Enterprise
            </span>
          </div>

          {/* Card do Usuário (Gatilho de Configurações de Perfil) */}
          <div
            role="button"
            tabIndex={0}
            data-tooltip="Configurações de Perfil"
            title={isCollapsed ? undefined : "Configurações de Perfil"}
            onClick={openProfileModal}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openProfileModal();
              }
            }}
            className={`d-flex align-items-center rounded-3 sidebar-user-card position-relative ${isCollapsed ? "flex-column justify-content-center gap-2 py-2 px-1" : "justify-content-between p-2"
              }`}
            style={{
              backgroundColor: "rgba(255, 255, 255, 0.04)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              cursor: "pointer",
            }}
          >
            <div
              className="d-flex align-items-center position-relative min-w-0"
              style={{ overflow: isCollapsed ? "visible" : "hidden" }}
            >
              {currentUser.avatarUrl && !currentUser.avatarUrl.includes("ui-avatars.com") ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  className="rounded-circle shadow-sm flex-shrink-0"
                  style={{ width: "34px", height: "34px", objectFit: "cover", border: "2px solid rgba(255, 255, 255, 0.22)" }}
                />
              ) : (
                <div
                  className="rounded-circle text-white d-flex align-items-center justify-content-center fw-bold shadow-sm flex-shrink-0"
                  style={{
                    width: "34px",
                    height: "34px",
                    fontSize: "0.82rem",
                    background: currentUser.avatarColor || "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)",
                    border: "2px solid rgba(255, 255, 255, 0.2)",
                    boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
                  }}
                >
                  {userInitials}
                </div>
              )}

              <div
                className="d-flex flex-column whitespace-nowrap overflow-hidden transition-opacity duration-200"
                style={{
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  opacity: isCollapsed ? 0 : 1,
                  maxWidth: isCollapsed ? "0px" : "130px",
                  marginLeft: isCollapsed ? "0px" : "8px",
                  transition: "opacity 0.18s ease, max-width 0.28s ease, margin-left 0.28s ease",
                }}
              >
                <span
                  className="fw-bold text-white text-truncate d-flex align-items-center gap-1.5"
                  style={{ fontSize: "0.82rem", lineHeight: "1.2" }}
                >
                  <span className="text-truncate">{currentUser.name}</span>
                  <i
                    className="bi bi-gear-fill sidebar-user-gear"
                    style={{
                      fontSize: "0.68rem",
                      opacity: 0.55,
                      transition: "opacity 0.18s ease, color 0.18s ease",
                    }}
                  ></i>
                </span>
                <span
                  className="text-white text-opacity-50 text-truncate"
                  style={{ fontSize: "0.7rem", lineHeight: "1.15" }}
                >
                  {currentUser.role || "Engenharia"}
                </span>
              </div>
            </div>

            <button
              type="button"
              data-tooltip="Sair / Encerrar Sessão"
              className={`btn btn-sm text-white text-opacity-50 sidebar-logout-btn border-0 p-1 rounded-2 d-flex align-items-center justify-content-center transition-all position-relative flex-shrink-0 ${isCollapsed ? "" : "ms-1"
                }`}
              title={isCollapsed ? undefined : "Sair / Encerrar Sessão"}
              onClick={(e) => {
                e.stopPropagation();
                handleLogout();
              }}
              style={{ width: "28px", height: "28px" }}
            >
              <i className="bi bi-box-arrow-right fs-6"></i>
            </button>
          </div>
        </div>
      </aside>

      {/* MODAL GLOBAL DE CONFIGURAÇÃO DE PERFIL */}
      {isProfileModalOpen &&
        createPortal(
          <div
            className="app-modal-backdrop"
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 23, 42, 0.55)",
              backdropFilter: "blur(4px)",
              zIndex: 2200,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "16px",
              boxSizing: "border-box",
            }}
            onClick={() => setIsProfileModalOpen(false)}
          >
            <div
              className="card border-0 shadow-lg d-flex flex-column app-adaptive-modal"
              style={{
                width: "min(94vw, 650px)",
                maxWidth: "650px",
                maxHeight: "calc(100dvh - 32px)",
                borderRadius: "16px",
                backgroundColor: "#ffffff",
                overflow: "hidden",
                animation: "slideDownControl 0.2s ease-out",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* CABEÇALHO */}
              <div
                className="app-modal-header"
                style={{
                  padding: "16px 24px",
                  borderBottom: "1px solid #e2e8f0",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  backgroundColor: "#ffffff",
                  flexShrink: 0,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div
                    style={{
                      width: "38px",
                      height: "38px",
                      borderRadius: "10px",
                      backgroundColor: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      color: "#2563eb",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "18px",
                      flexShrink: 0,
                    }}
                  >
                    <i className="bi bi-person-gear"></i>
                  </div>
                  <div>
                    <h5
                      className="fw-bold text-dark mb-0"
                      style={{ fontSize: "1.05rem", lineHeight: 1.25 }}
                    >
                      Configurações de Perfil
                    </h5>
                    <div
                      className="text-muted"
                      style={{ fontSize: "0.78rem", marginTop: "2px", lineHeight: 1.2 }}
                    >
                      Personalize sua identidade visual no Kanban, cargo e credenciais de segurança.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setIsProfileModalOpen(false)}
                  aria-label="Fechar"
                ></button>
              </div>

              {/* CORPO DO FORMULÁRIO ADAPTATIVO */}
              <form
                onSubmit={handleSaveProfile}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: "1 1 auto",
                  minHeight: 0,
                  overflow: "hidden",
                  margin: 0,
                }}
              >
                <div
                  className="app-modal-body app-modal-scroll"
                  style={{
                    padding: "18px 24px",
                    backgroundColor: "#ffffff",
                    display: "flex",
                    flexDirection: "column",
                    gap: "16px",
                    flex: "1 1 auto",
                    minHeight: 0,
                    overflowY: "auto",
                  }}
                >
                  {/* BLOCO 1: AVATAR & IDENTIDADE VISUAL */}
                  <div
                    style={{
                      backgroundColor: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: "12px",
                      padding: "14px 16px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "16px",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                      <div
                        style={{ position: "relative", cursor: "pointer", flexShrink: 0 }}
                        onClick={() => fileInputRef.current?.click()}
                        title="Clique para alterar a foto de perfil"
                      >
                        {profileForm.avatarUrl && !profileForm.avatarUrl.includes("ui-avatars.com") ? (
                          <img
                            src={profileForm.avatarUrl}
                            alt={profileForm.name}
                            style={{
                              width: "56px",
                              height: "56px",
                              borderRadius: "50%",
                              objectFit: "cover",
                              border: "2px solid #ffffff",
                              boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                              display: "block",
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: "56px",
                              height: "56px",
                              borderRadius: "50%",
                              background: profileForm.avatarColor || AVATAR_COLOR_PRESETS[0].value,
                              color: "#ffffff",
                              fontWeight: 700,
                              fontSize: (profileForm.initials || "GB").trim().length > 2 ? "15px" : "18px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              border: "2px solid #ffffff",
                              boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                              letterSpacing: "0.4px",
                            }}
                          >
                            {(profileForm.initials || "GB").trim().toUpperCase().slice(0, 3)}
                          </div>
                        )}
                        <span
                          style={{
                            position: "absolute",
                            right: "-2px",
                            bottom: "-2px",
                            width: "20px",
                            height: "20px",
                            borderRadius: "50%",
                            backgroundColor: "#ffffff",
                            border: "1px solid #cbd5e1",
                            boxShadow: "0 1px 3px rgba(15,23,42,0.14)",
                            color: "#2563eb",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "10px",
                          }}
                        >
                          <i className="bi bi-camera-fill"></i>
                        </span>
                      </div>

                      <div>
                        <div
                          style={{
                            fontSize: "0.9rem",
                            fontWeight: 700,
                            color: "#0f172a",
                            lineHeight: 1.2,
                          }}
                        >
                          {profileForm.name || "Colaborador"}
                        </div>
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "#64748b",
                            marginTop: "2px",
                          }}
                        >
                          {profileForm.role || "Engenharia"} · Badge{" "}
                          <strong style={{ color: "#334155" }}>
                            {(profileForm.initials || "GB").trim().toUpperCase().slice(0, 3)}
                          </strong>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "6px" }}>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={handleAvatarFileChange}
                          />
                          <button
                            type="button"
                            disabled={uploadingAvatar}
                            onClick={() => fileInputRef.current?.click()}
                            style={{
                              padding: "4px 10px",
                              fontSize: "11px",
                              fontWeight: 600,
                              borderRadius: "8px",
                              border: "1px solid #e2e8f0",
                              backgroundColor: "#ffffff",
                              color: "#475569",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "5px",
                              boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                            }}
                          >
                            <i className="bi bi-camera" style={{ color: "#2563eb" }}></i>
                            <span>{uploadingAvatar ? "Enviando..." : "Foto de Perfil"}</span>
                          </button>
                          {profileForm.avatarUrl && !profileForm.avatarUrl.includes("ui-avatars.com") && (
                            <button
                              type="button"
                              onClick={() => setProfileForm((prev) => ({ ...prev, avatarUrl: "" }))}
                              style={{
                                padding: "4px 10px",
                                fontSize: "11px",
                                fontWeight: 600,
                                borderRadius: "8px",
                                border: "1px solid #fecaca",
                                backgroundColor: "#fef2f2",
                                color: "#dc2626",
                                cursor: "pointer",
                              }}
                            >
                              Usar Iniciais
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* SELETOR DE COR DO AVATAR */}
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px" }}>
                      <span
                        style={{
                          fontSize: "10.5px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          color: "#64748b",
                        }}
                      >
                        Cor do Avatar nos Cards
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        {AVATAR_COLOR_PRESETS.map((preset) => {
                          const isSelected = profileForm.avatarColor === preset.value;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              title={preset.label}
                              onClick={() =>
                                setProfileForm((prev) => ({
                                  ...prev,
                                  avatarColor: preset.value,
                                  avatarUrl: "",
                                }))
                              }
                              style={{
                                width: "24px",
                                height: "24px",
                                borderRadius: "50%",
                                background: preset.value,
                                border: "none",
                                boxShadow: isSelected
                                  ? `0 0 0 2px #ffffff, 0 0 0 4px ${preset.swatch}`
                                  : "0 1px 3px rgba(15, 23, 42, 0.18)",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: "#ffffff",
                                padding: 0,
                                transition: "all 0.15s ease",
                                transform: isSelected ? "scale(1.08)" : "scale(1)",
                              }}
                            >
                              {isSelected && <i className="bi bi-check2" style={{ fontSize: "12px", fontWeight: 900 }}></i>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* BLOCO 2: DADOS DE IDENTIDADE (ALINHAMENTO PERFEITO EM 1 LINHA) */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1.4fr 0.7fr 1.3fr",
                      gap: "14px",
                      alignItems: "end",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <label
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                          color: "#64748b",
                          display: "flex",
                          alignItems: "center",
                          gap: "5px",
                          marginBottom: "6px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <i className="bi bi-person-badge" style={{ color: "#64748b" }}></i>
                        <span>Nome de Exibição</span>
                      </label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        value={profileForm.name}
                        onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                        placeholder="Ex: Gabriel Silva"
                        style={{
                          height: "38px",
                          padding: "0 12px",
                          fontSize: "0.86rem",
                          fontWeight: 700,
                          color: "#0f172a",
                          borderRadius: "10px",
                          border: "1px solid #e2e8f0",
                          backgroundColor: "#ffffff",
                          boxShadow: "0 1px 2px rgba(15, 23, 42, 0.03)",
                        }}
                      />
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <label
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                          color: "#64748b",
                          display: "flex",
                          alignItems: "center",
                          gap: "5px",
                          marginBottom: "6px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <i className="bi bi-type" style={{ color: "#64748b" }}></i>
                        <span>Iniciais</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={3}
                        className="form-control text-center text-uppercase"
                        value={profileForm.initials}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, initials: e.target.value.toUpperCase() })
                        }
                        placeholder="GB"
                        style={{
                          height: "38px",
                          padding: "0 12px",
                          fontSize: "0.86rem",
                          fontWeight: 800,
                          color: "#0f172a",
                          borderRadius: "10px",
                          border: "1px solid #e2e8f0",
                          backgroundColor: "#ffffff",
                          letterSpacing: "1px",
                          boxShadow: "0 1px 2px rgba(15, 23, 42, 0.03)",
                        }}
                      />
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <label
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                          color: "#64748b",
                          display: "flex",
                          alignItems: "center",
                          gap: "5px",
                          marginBottom: "6px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <i className="bi bi-briefcase" style={{ color: "#64748b" }}></i>
                        <span>Cargo / Setor</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        value={profileForm.role}
                        onChange={(e) => setProfileForm({ ...profileForm, role: e.target.value })}
                        placeholder="Ex: Engenharia"
                        style={{
                          height: "38px",
                          padding: "0 12px",
                          fontSize: "0.86rem",
                          fontWeight: 600,
                          color: "#0f172a",
                          borderRadius: "10px",
                          border: "1px solid #e2e8f0",
                          backgroundColor: "#ffffff",
                          boxShadow: "0 1px 2px rgba(15, 23, 42, 0.03)",
                        }}
                      />
                    </div>
                  </div>

                  {/* BLOCO 3: ACESSO & SEGURANÇA (SEÇÃO RECOLHÍVEL COMPACTA) */}
                  <div
                    style={{
                      backgroundColor: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: "12px",
                      padding: "14px 16px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <div
                          style={{
                            width: "32px",
                            height: "32px",
                            borderRadius: "8px",
                            backgroundColor: "#ffffff",
                            border: "1px solid #e2e8f0",
                            color: "#475569",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "14px",
                          }}
                        >
                          <i className="bi bi-shield-lock-fill"></i>
                        </div>
                        <div>
                          <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#0f172a" }}>
                            Acesso & Segurança ·{" "}
                            <span style={{ color: "#2563eb" }}>
                              @{(profileForm.initials || currentUser.initials || currentUser.name).toLowerCase()}
                            </span>
                          </div>
                          <div style={{ fontSize: "0.73rem", color: "#64748b" }}>
                            Credencial autenticada no módulo Engenharia de Processos
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowPasswordSection((prev) => !prev)}
                        style={{
                          padding: "6px 14px",
                          fontSize: "12px",
                          fontWeight: 600,
                          borderRadius: "8px",
                          border: `1px solid ${showPasswordSection ? "#93c5fd" : "#cbd5e1"}`,
                          backgroundColor: showPasswordSection ? "#eff6ff" : "#ffffff",
                          color: showPasswordSection ? "#1d4ed8" : "#334155",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        <i className={`bi ${showPasswordSection ? "bi-chevron-up" : "bi-key-fill"}`}></i>
                        <span>{showPasswordSection ? "Ocultar Senha" : "Alterar Senha"}</span>
                      </button>
                    </div>

                    {showPasswordSection && (
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                          gap: "10px",
                          marginTop: "12px",
                          paddingTop: "12px",
                          borderTop: "1px solid #e2e8f0",
                        }}
                      >
                        <div>
                          <label
                            className="text-muted fw-bold mb-1 text-uppercase d-block"
                            style={{ fontSize: "0.66rem", letterSpacing: "0.4px" }}
                          >
                            Senha Atual
                          </label>
                          <input
                            type="password"
                            className="form-control"
                            placeholder="••••••••"
                            value={profileForm.currentPassword}
                            onChange={(e) =>
                              setProfileForm({ ...profileForm, currentPassword: e.target.value })
                            }
                            style={{
                              height: "36px",
                              padding: "0 10px",
                              fontSize: "0.82rem",
                              borderRadius: "8px",
                              border: "1px solid #e2e8f0",
                              backgroundColor: "#ffffff",
                            }}
                          />
                        </div>
                        <div>
                          <label
                            className="text-muted fw-bold mb-1 text-uppercase d-block"
                            style={{ fontSize: "0.66rem", letterSpacing: "0.4px" }}
                          >
                            Nova Senha
                          </label>
                          <input
                            type="password"
                            className="form-control"
                            placeholder="Mín. 4 caracteres"
                            value={profileForm.newPassword}
                            onChange={(e) =>
                              setProfileForm({ ...profileForm, newPassword: e.target.value })
                            }
                            style={{
                              height: "36px",
                              padding: "0 10px",
                              fontSize: "0.82rem",
                              borderRadius: "8px",
                              border: "1px solid #e2e8f0",
                              backgroundColor: "#ffffff",
                            }}
                          />
                        </div>
                        <div>
                          <label
                            className="text-muted fw-bold mb-1 text-uppercase d-block"
                            style={{ fontSize: "0.66rem", letterSpacing: "0.4px" }}
                          >
                            Confirmar Nova Senha
                          </label>
                          <input
                            type="password"
                            className="form-control"
                            placeholder="Repita a senha"
                            value={profileForm.confirmPassword}
                            onChange={(e) =>
                              setProfileForm({ ...profileForm, confirmPassword: e.target.value })
                            }
                            style={{
                              height: "36px",
                              padding: "0 10px",
                              fontSize: "0.82rem",
                              borderRadius: "8px",
                              border: "1px solid #e2e8f0",
                              backgroundColor: "#ffffff",
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* RODAPÉ */}
                <div
                  className="app-modal-footer"
                  style={{
                    padding: "14px 24px",
                    borderTop: "1px solid #e2e8f0",
                    backgroundColor: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexShrink: 0,
                  }}
                >
                  <span style={{ fontSize: "0.75rem", color: "#64748b", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <i className="bi bi-check2-circle text-success"></i>
                    <span>Sincronização imediata com a Sidebar e cards do Kanban</span>
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <button
                      type="button"
                      onClick={() => setIsProfileModalOpen(false)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "8px 16px",
                        borderRadius: "10px",
                        border: "1px solid #cbd5e1",
                        backgroundColor: "#ffffff",
                        color: "#475569",
                        fontSize: "12.5px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        padding: "8px 18px",
                        borderRadius: "10px",
                        border: "none",
                        backgroundColor: "#2563eb",
                        color: "#ffffff",
                        fontSize: "12.5px",
                        fontWeight: 600,
                        boxShadow: "0 1px 3px rgba(37, 99, 235, 0.25)",
                        cursor: "pointer",
                      }}
                    >
                      <i className="bi bi-check2-all" style={{ fontSize: "14px", lineHeight: 1 }}></i>
                      <span>{savingProfile ? "Salvando..." : "Salvar Perfil"}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};