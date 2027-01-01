import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { formatRoomCodeDisplay } from '@eleitochess/shared';
import { BiIcon } from '../components/BiIcon.tsx';

interface InviteModalProps {
  roomId: string;
  roomName: string;
  hasPassword: boolean;
  onClose: () => void;
}

export const InviteModal: React.FC<InviteModalProps> = ({
  roomId,
  roomName,
  hasPassword,
  onClose,
}) => {
  const code = formatRoomCodeDisplay(roomId);
  const inviteUrl = `${window.location.origin}/m/${roomId}`;
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(inviteUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [inviteUrl]);

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 2200);
    } catch {
      setCopied('Copie manualmente');
    }
  };

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <BiIcon name="qr-code" /> Convidar para {roomName}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <BiIcon name="x-lg" />
          </button>
        </div>

        <div className="modal-body stack-md text-center">
          <div className="invite-code-hero">
            <small className="muted-text">CÓDIGO DA MESA (5 CARACTERES)</small>
            <div className="invite-code-big mono">
              {hasPassword ? <BiIcon name="lock" fill /> : null} {code}
            </div>
            {hasPassword && (
              <small className="muted-text">Lembre-se de passar a senha da mesa ao amigo.</small>
            )}
          </div>

          {qrDataUrl && (
            <div className="qr-frame">
              <img src={qrDataUrl} alt={`QR Code para mesa ${code}`} width={200} height={200} />
              <small className="muted-text">Aponte a câmera do celular para entrar direto</small>
            </div>
          )}

          <div className="row-wrap gap-sm">
            <button
              type="button"
              className="btn btn-primary flex-1"
              onClick={() => copy(inviteUrl, 'Link copiado!')}
            >
              <BiIcon name="link-45deg" /> Copiar Link
            </button>
            <button
              type="button"
              className="btn btn-secondary flex-1"
              onClick={() => copy(code, `Código ${code} copiado!`)}
            >
              <BiIcon name="key" fill /> Copiar Código
            </button>
            {canShare && (
              <button
                type="button"
                className="btn btn-ghost flex-1"
                onClick={() => {
                  void navigator.share({
                    title: `EleitoChess — Mesa ${code}`,
                    text: `Vem jogar xadrez comigo! Código: ${code}`,
                    url: inviteUrl,
                  });
                }}
              >
                <BiIcon name="share" fill /> Enviar
              </button>
            )}
          </div>

          {copied && <div className="info-banner">{copied}</div>}
        </div>
      </div>
    </div>
  );
};
