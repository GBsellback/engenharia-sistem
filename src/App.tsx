import { BrowserRouter, Routes, Route } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';


import { Sidebar } from './components/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { Gabaritos } from './pages/Gabaritos';
import { Indicadores } from './pages/Indicadores';
import { Kanban } from './pages/Kanban';

export default function App() {
  return (
    <BrowserRouter>
      {/* Removemos o width: 100vw daqui, pois o index.css já cuida disso sem criar barra de rolagem */}
      <div className="d-flex" style={{ minHeight: '100vh' }}>
        
        {/* Menu Lateral Fixo */}
        <Sidebar />

        {/* Área de Conteúdo */}
        <div className="flex-grow-1 bg-light" style={{ minHeight: '100vh', overflowY: 'auto' }}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/gabaritos" element={<Gabaritos />} />
            <Route path="/instrucoes" element={<div className="p-5"><h3>Tela de Instruções (ITs)</h3><p>Em desenvolvimento...</p></div>} />
            <Route path="/cronoanalise" element={<div className="p-5"><h3>Tela de Cronoanálise</h3><p>Em desenvolvimento...</p></div>} />
            <Route path="/indicadores" element={<Indicadores />} />
            <Route path="/kanban" element={<Kanban />} />
          </Routes>
        </div>

      </div>
    </BrowserRouter>
  );
}