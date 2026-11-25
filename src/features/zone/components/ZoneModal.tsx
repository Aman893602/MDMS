import type { ReactNode } from "react";

interface ZoneModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

function ZoneModal({ title, subtitle, onClose, children }: ZoneModalProps) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="zone-modal" role="dialog" aria-modal="true" aria-labelledby="zone-modal-title">
      <button type="button" className="modal-close" onClick={onClose} aria-label="Close dialog">×</button>
      <div className="modal-heading"><span className="modal-mark">ϟ</span><div><h2 id="zone-modal-title">{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>
      {children}
    </section>
  </div>;
}

export default ZoneModal;
