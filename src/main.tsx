import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { I18nProvider } from './i18n';
import './i18n/bridge';
import { HelmetProvider } from 'react-helmet-async';

createRoot(document.getElementById("root")!).render(
	<HelmetProvider>
		<I18nProvider>
			<App />
		</I18nProvider>
	</HelmetProvider>
);
