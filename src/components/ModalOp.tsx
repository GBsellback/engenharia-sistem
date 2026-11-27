import React from 'react';
import { ModalWrapper } from './ModalWrapper';
import { DatePickerField } from './DatePickerField';

export interface OP {
  id: number;
  lote: string;
  descricao: string;
  referencia: string;
  data_solicitacao: string;
  status: string;
}

interface ModalOpProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (e: React.FormEvent, formOp: Partial<OP>) => void;
  opEditando: OP | null;
  formOp: Partial<OP>;
  setFormOp: (form: Partial<OP>) => void;
}

export const ModalOp: React.FC<ModalOpProps> = ({
  isOpen, onClose, onSave, opEditando, formOp, setFormOp
}) => {
  return (
    <ModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      className="modal-content bg-white border-0 shadow-lg rounded-4 hc-form-modal overflow-hidden"
      style={{ width: '100%', maxWidth: '640px', animation: 'slideDownControl 0.2s ease-out' }}
    >
      <div className="px-4 py-3 d-flex align-items-center justify-content-between bg-white" style={{ borderBottom: '1px solid #cbd5e1' }}>
        <div className="d-flex align-items-center gap-3">
          <div
            className="d-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#2563eb' }}
          >
            <i className="bi bi-clipboard2-check fs-5"></i>
          </div>
          <div>
            <h5 className="mb-0 fw-bold" style={{ color: '#0f172a', fontSize: '1.1rem' }}>
              {opEditando ? 'Editar Ordem de Produção (OP)' : 'Nova Ordem de Produção (OP)'}
            </h5>
            <span style={{ color: '#475569', fontSize: '0.8rem', fontWeight: 500 }}>
              {opEditando ? `OP #${opEditando.id} · Lote ${opEditando.lote || '-'}` : 'Cadastre o lote, referência e descrição da OP'}
            </span>
          </div>
        </div>
        <button type="button" className="btn-close shadow-none" onClick={onClose} aria-label="Fechar"></button>
      </div>

      <div className="modal-body p-4">
        <form onSubmit={(e) => onSave(e, formOp)} id="formOp">
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label">Lote *</label>
              <input
                type="text"
                className="form-control tabular-nums"
                required
                placeholder="Ex: LOTE-2026-01"
                value={formOp.lote || ''}
                onChange={e => setFormOp({ ...formOp, lote: e.target.value })}
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Referência</label>
              <input
                type="text"
                className="form-control tabular-nums"
                placeholder="Código / referência do item"
                value={formOp.referencia || ''}
                onChange={e => setFormOp({ ...formOp, referencia: e.target.value })}
              />
            </div>
            <div className="col-12">
              <label className="form-label">Descrição *</label>
              <textarea
                className="form-control"
                rows={3}
                required
                placeholder="Descreva o produto ou serviço da OP..."
                value={formOp.descricao || ''}
                onChange={e => setFormOp({ ...formOp, descricao: e.target.value })}
              ></textarea>
            </div>
            <div className="col-md-6">
              <label className="form-label">Data Solicitação *</label>
              <DatePickerField
                value={formOp.data_solicitacao}
                onChange={(strDate) => setFormOp({ ...formOp, data_solicitacao: strDate })}
                required={true}
                allowClear={false}
                placeholder="dd/mm/aaaa"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Status</label>
              <select
                className="form-select cursor-pointer"
                value={formOp.status}
                onChange={e => setFormOp({ ...formOp, status: e.target.value })}
              >
                <option value="Pendente">Pendente</option>
                <option value="Em Andamento">Em Andamento</option>
                <option value="Finalizado">Finalizado</option>
              </select>
            </div>
          </div>
        </form>
      </div>

      <div
        className="px-4 py-3 d-flex align-items-center justify-content-end gap-2"
        style={{ backgroundColor: '#f8fafc', borderTop: '1px solid #cbd5e1' }}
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
          form="formOp"
          className="btn btn-primary px-4 py-2 rounded-3 fw-bold shadow-sm d-inline-flex align-items-center gap-2"
          style={{ fontSize: '0.84rem' }}
        >
          <i className="bi bi-floppy-fill"></i>
          {opEditando ? 'Salvar Alterações' : 'Salvar OP'}
        </button>
      </div>
    </ModalWrapper>
  );
};
