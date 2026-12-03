import React from 'react';
import { ModalWrapper } from './ModalWrapper';
import { DatePickerField } from './DatePickerField';

export interface Compra {
  id: number;
  data_solicitacao: string;
  oc_enviada: string;
  descricao: string;
  setor_destino: string;
  data_envio_aprovacao: string;
  data_aprovacao: string;
  data_oc_recebida: string;
  status: string;
}

interface ModalCompraProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (e: React.FormEvent, formCompra: Partial<Compra>) => void;
  compraEditando: Compra | null;
  formCompra: Partial<Compra>;
  setFormCompra: (form: Partial<Compra>) => void;
}

export const ModalCompra: React.FC<ModalCompraProps> = ({
  isOpen, onClose, onSave, compraEditando, formCompra, setFormCompra
}) => {
  const handleDataSolicitacao = (strDate: string) => {
    setFormCompra({ ...formCompra, data_solicitacao: strDate, data_envio_aprovacao: strDate });
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStatus = e.target.value;
    const updates: Partial<Compra> = { status: newStatus };
    const today = new Date().toISOString().split('T')[0];

    if (newStatus === 'Em Aprovação' && !formCompra.data_envio_aprovacao) {
      updates.data_envio_aprovacao = today;
    }
    if (newStatus === 'Aprovada' && !formCompra.data_aprovacao) {
      updates.data_aprovacao = today;
    }
    if (newStatus === 'Concluída' && !formCompra.data_oc_recebida) {
      updates.data_oc_recebida = today;
    }
    setFormCompra({ ...formCompra, ...updates });
  };

  return (
    <ModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      className="modal-content bg-white border-0 shadow-lg rounded-4 hc-form-modal d-flex flex-column overflow-hidden"
      style={{
        width: 'min(94vw, 820px)',
        maxWidth: '820px',
        maxHeight: 'calc(100dvh - 32px)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        animation: 'slideDownControl 0.2s ease-out',
      }}
    >
      <div
        className="app-modal-header px-4 py-3 d-flex align-items-center justify-content-between bg-white flex-shrink-0"
        style={{ borderBottom: '1px solid #cbd5e1', flexShrink: 0 }}
      >
        <div className="d-flex align-items-center gap-3">
          <div
            className="d-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#2563eb' }}
          >
            <i className="bi bi-cart3 fs-5"></i>
          </div>
          <div>
            <h5 className="mb-0 fw-bold" style={{ color: '#0f172a', fontSize: '1.1rem' }}>
              {compraEditando ? 'Editar Solicitação' : 'Nova Solicitação de Compra'}
            </h5>
            <span style={{ color: '#475569', fontSize: '0.8rem', fontWeight: 500 }}>
              {compraEditando ? `Registro #${compraEditando.id} · Controle de OC e aprovações` : 'Preencha os dados para registrar uma nova solicitação'}
            </span>
          </div>
        </div>
        <button type="button" className="btn-close shadow-none" onClick={onClose} aria-label="Fechar"></button>
      </div>

      <div
        className="modal-body app-modal-body app-modal-scroll p-4"
        style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}
      >
        <form onSubmit={(e) => onSave(e, formCompra)} id="formCompra">
          <div className="row g-3">
            {/* Linha 1 */}
            <div className="col-md-3">
              <label className="form-label">Data Solicitação *</label>
              <DatePickerField
                value={formCompra.data_solicitacao}
                onChange={handleDataSolicitacao}
                required={true}
                allowClear={false}
                placeholder="dd/mm/aaaa"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label">OC Gerada</label>
              <input
                type="text"
                className="form-control tabular-nums"
                value={formCompra.oc_enviada || ''}
                onChange={e => setFormCompra({ ...formCompra, oc_enviada: e.target.value })}
                placeholder="Ex: 12345"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label">Data OC Recebida</label>
              <DatePickerField
                value={formCompra.data_oc_recebida}
                onChange={(strDate) => setFormCompra({ ...formCompra, data_oc_recebida: strDate })}
                allowClear={true}
                placeholder="dd/mm/aaaa"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label">Setor Destino</label>
              <input
                type="text"
                className="form-control"
                value={formCompra.setor_destino || ''}
                onChange={e => setFormCompra({ ...formCompra, setor_destino: e.target.value })}
                placeholder="Qual o setor?"
              />
            </div>

            {/* Linha 2 */}
            <div className="col-12">
              <label className="form-label">Descrição *</label>
              <textarea
                className="form-control"
                rows={2}
                required
                value={formCompra.descricao || ''}
                onChange={e => setFormCompra({ ...formCompra, descricao: e.target.value })}
                placeholder="Descreva os detalhes da solicitação..."
              ></textarea>
            </div>

            {/* Linha 3 */}
            <div className="col-md-4">
              <label className="form-label">Data Envio Aprovação</label>
              <DatePickerField
                value={formCompra.data_envio_aprovacao}
                onChange={(strDate) => setFormCompra({ ...formCompra, data_envio_aprovacao: strDate })}
                allowClear={true}
                placeholder="dd/mm/aaaa"
              />
            </div>
            <div className="col-md-4">
              <label className="form-label">Data Aprovação</label>
              <DatePickerField
                value={formCompra.data_aprovacao}
                onChange={(strDate) => setFormCompra({ ...formCompra, data_aprovacao: strDate })}
                allowClear={true}
                placeholder="dd/mm/aaaa"
              />
            </div>
            <div className="col-md-4">
              <label className="form-label">Status Atual</label>
              <select
                className="form-select cursor-pointer"
                value={formCompra.status}
                onChange={handleStatusChange}
              >
                <option value="Pendente">Pendente</option>
                <option value="Em Aprovação">Em Aprovação</option>
                <option value="Aprovada">Aprovada</option>
                <option value="Concluída">Concluída</option>
              </select>
            </div>
          </div>
        </form>
      </div>

      <div
        className="app-modal-footer px-4 py-3 d-flex align-items-center justify-content-end gap-2 flex-shrink-0"
        style={{ backgroundColor: '#f8fafc', borderTop: '1px solid #cbd5e1', flexShrink: 0 }}
      >
        <button
          type="button"
          className="btn bg-white px-4 py-2 rounded-3 fw-bold"
          onClick={onClose}
          style={{ border: '1px solid #cbd5e1', color: '#334155', fontSize: '0.84rem' }}
        >
          Cancelar
        </button>
        <button
          type="submit"
          form="formCompra"
          className="btn btn-primary px-4 py-2 rounded-3 fw-bold shadow-sm d-inline-flex align-items-center gap-2"
          style={{ fontSize: '0.84rem' }}
        >
          <i className="bi bi-floppy-fill"></i>
          {compraEditando ? 'Salvar Alterações' : 'Criar Solicitação'}
        </button>
      </div>
    </ModalWrapper>
  );
};
