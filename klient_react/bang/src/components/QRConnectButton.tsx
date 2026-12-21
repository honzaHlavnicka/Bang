import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useTranslation } from 'react-i18next';
import css from "../styles/global.module.css";
import { useDialog } from '../modules/DialogContext';

function QRCodeDialogBody({ gameUrl, onClose }: { gameUrl: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(gameUrl, { width: 200, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [gameUrl]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
      <div
        style={{
          backgroundColor: '#ffffff',
          padding: '12px',
          borderRadius: '10px',
          display: 'inline-block',
        }}
      >
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt="QR Code"
            style={{ width: '200px', height: '200px', display: 'block' }}
          />
        ) : (
          <div style={{ width: '200px', height: '200px' }} />
        )}
      </div>
      <button onClick={onClose} className={css.button}>
        {t('Zavřít')}
      </button>
    </div>
  );
}

const QRConnectButton = ({ code }: { code: string | null }) => {
  const { i18n, t } = useTranslation();
  const { openDialog, closeDialog } = useDialog();

  const lang = i18n.language || 'cs';
  const origin = typeof window !== 'undefined' && window.location.origin
    ? window.location.origin
    : 'https://bang.honzaa.cz';

  const gameUrl = `${origin}/${lang}?code=${code}&utm_source=bang&utm_medium=qr_code&utm_campaign=connect`;

  if (!code) return null;

  const handleOpenQR = () => {
    openDialog({
      type: "JSX",
      notClosable: false,
      dialogHeader: t('Připoj se naskenováním!'),
      data: {
        content: <QRCodeDialogBody gameUrl={gameUrl} onClose={() => closeDialog()} />,
      },
    });
  };

  return (
    <div>
      <button onClick={handleOpenQR} className={css.button}>
        {t('Zobrazit QR kód')}
      </button>
    </div>
  );
};

export default QRConnectButton;
