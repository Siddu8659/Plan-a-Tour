import React, { useEffect } from 'react';

const GA4: React.FC = () => {
  useEffect(() => {
    const id = import.meta.env.VITE_GA4_ID as string | undefined;
    if (!id) return;

    // Inject gtag script
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(s);

    const inline = document.createElement('script');
    inline.innerHTML = `window.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\n gtag('js', new Date());\n gtag('config', '${id}', { anonymize_ip: true });`;
    document.head.appendChild(inline);

    return () => {
      document.head.removeChild(s);
      document.head.removeChild(inline);
    };
  }, []);

  return null;
};

export default GA4;
