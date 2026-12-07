import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './contexts/AuthContext';
import { ReviewsProvider } from './contexts/ReviewsContext';
import { ContactMessagesProvider } from './contexts/ContactMessagesContext';
import { CartProvider } from './contexts/CartContext';
import GlobalNavigation from './components/GlobalNavigation';
import { GlobalToastHost } from './components/common/Toast';
import ErrorBoundary from './components/common/ErrorBoundary';
import { installGlobalErrorListeners } from './utils/clientErrorReporter';
import './i18n';
import '@fontsource/vazirmatn/arabic-400.css';
import '@fontsource/vazirmatn/arabic-500.css';
import '@fontsource/vazirmatn/arabic-700.css';
import '@fontsource/vazirmatn/arabic-800.css';
import '@fontsource/vazirmatn/latin-400.css';
import '@fontsource/vazirmatn/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/playfair-display/latin-400.css';
import '@fontsource/playfair-display/latin-600.css';
import '@fontsource/anta/latin-400.css';
import './index.css';

installGlobalErrorListeners();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <ReviewsProvider>
          <ContactMessagesProvider>
            <CartProvider><App /><GlobalNavigation /><GlobalToastHost /></CartProvider>
          </ContactMessagesProvider>
        </ReviewsProvider>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);


