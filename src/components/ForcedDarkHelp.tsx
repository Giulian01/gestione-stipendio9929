import React, { useState } from 'react';
import { isFirstUse, markSeen } from '../utils/firstUse';

const SEEN_ID = 'colori-samsung';

/** Samsung Internet può ricolorare le pagine per conto suo, e una pagina non può impedirlo. */
export const isSamsungInternet = () => /SamsungBrowser/i.test(navigator.userAgent);

export const ForcedDarkSteps: React.FC = () => (
  <>
    Se i colori sono spenti, li sta cambiando Samsung Internet. Aprilo, vai in Impostazioni,
    Visualizzazione e scorrimento pagine Web, Modalità scura, e spegni la modalità scura forzata per
    i contenuti web. I nomi possono cambiare un po&apos; da una versione all&apos;altra.
  </>
);

/** Avviso in Home, solo su quel browser e finché non viene chiuso. */
export const ForcedDarkHelp: React.FC = () => {
  const [visible, setVisible] = useState(() => isSamsungInternet() && isFirstUse(SEEN_ID));
  if (!visible) return null;
  return (
    <section aria-label="Colori spenti" className="sec">
      <p>
        <ForcedDarkSteps />
      </p>
      <button
        type="button"
        onClick={() => {
          markSeen(SEEN_ID);
          setVisible(false);
        }}
        className="btn-2 mt-3"
      >
        Ho capito
      </button>
    </section>
  );
};
