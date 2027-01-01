import React, { useState } from 'react';

interface ShareCardModalProps {
  title: string;
  filename: string;
  dataUrl: string;
  onClose: () => void;
}

export const ShareCardModal: React.FC<ShareCardModalProps> = ({
  title,
  filename,
  dataUrl,
  onClose,
}) => {
  const [status, setStatus] = useState<string | null>(null);

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setStatus('✅ Imagem PNG baixada!');
  };

  const handleNativeShare = async () => {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title,
          text: 'Confira meu card no EleitoChess!',
          files: [file],
        });
        setStatus('✅ Compartilhado!');
        return;
      }
      handleDownload();
    } catch {
      // User cancelled native share
    }
  };

  const canShareFiles =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card share-card-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>📸 {title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="modal-body stack-md text-center">
          <div className="share-card-preview-wrap">
            <img src={dataUrl} alt={title} className="share-card-img" />
          </div>

          <div className="row-wrap gap-sm">
            <button type="button" className="btn btn-primary flex-1" onClick={handleDownload}>
              ⬇️ Baixar PNG
            </button>
            {canShareFiles && (
              <button
                type="button"
                className="btn btn-secondary flex-1"
                onClick={() => void handleNativeShare()}
              >
                📤 Enviar no WhatsApp
              </button>
            )}
          </div>

          {status && <div className="info-banner">{status}</div>}
        </div>
      </div>
    </div>
  );
};
