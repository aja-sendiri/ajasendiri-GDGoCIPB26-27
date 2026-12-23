import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { NuqsAdapter } from 'nuqs/adapters/react-router/v8';
import { AuthProvider } from '@/context/AuthContext';
import './global.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <NuqsAdapter
        defaultOptions={{
          history: 'replace',
          shallow: true,
          clearOnDefault: true,
        }}
      >
        <AuthProvider>
          <App />
        </AuthProvider>
      </NuqsAdapter>
    </BrowserRouter>
  </StrictMode>,
);
