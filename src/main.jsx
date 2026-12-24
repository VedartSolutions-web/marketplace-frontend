import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import { ToastProvider } from './components/UI.jsx';
import './styles.css';
import { watchTables } from './lib/tableLabels.js';
import { startTranslator } from './lib/i18n.js';

// Phone layout: tables become cards with a column name beside each value.
watchTables(document.body);
// Translate the panel into the chosen language (nothing happens for English).
startTranslator();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>,
);