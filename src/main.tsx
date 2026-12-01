import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './contexts/AuthContext';
import { ReviewsProvider } from './contexts/ReviewsContext';
import { ContactMessagesProvider } from './contexts/ContactMessagesContext';
import { CartProvider } from './contexts/CartContext';
import GlobalNavigation from './components/GlobalNavigation';
import { GlobalToastHost } from './components/common/Toast';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <ReviewsProvider>
        <ContactMessagesProvider>
          <CartProvider><App /><GlobalNavigation /><GlobalToastHost /></CartProvider>
        </ContactMessagesProvider>
      </ReviewsProvider>
    </AuthProvider>
  </StrictMode>,
);


