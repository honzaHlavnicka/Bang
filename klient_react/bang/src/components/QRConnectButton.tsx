import { useTranslation } from 'react-i18next';
import css from "../styles/global.module.css";
import { useDialog } from '../modules/DialogContext';

const QRConnectButton = ({ code }: { code: string | null }) => {
  const { i18n, t } = useTranslation();
  const { openDialog, closeDialog } = useDialog();

  const lang = i18n.language || 'cs';
  const origin = typeof window !== 'undefined' && window.location.origin
    ? window.location.origin
    : 'https://bang.honzaa.cz';

  const gameUrl = `${origin}/${lang}?code=${code}&utm_source=bang&utm_medium=qr_code&utm_campaign=connect`;
  const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(gameUrl)}`;

  if (!code) return null;

  const handleOpenQR = () => {
    openDialog({
      type: "JSX",
      notClosable: false,
      dialogHeader: t('Připoj se naskenováním!'),
      data: {
        content: (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                backgroundColor: '#ffffff',
                padding: '12px',
                borderRadius: '10px',
                display: 'inline-block',
              }}
            >
              <img
                src={qrApiUrl}
                alt="QR Code"
                style={{ width: '200px', height: '200px', display: 'block' }}
              />
            </div>
            <button onClick={() => closeDialog()} className={css.button}>
              {t('Zavřít')}
            </button>
          </div>
        ),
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
