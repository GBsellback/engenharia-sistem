import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

window.addEventListener('error', (e) => {
  if (e.message && e.message.includes('ResizeObserver loop')) {
    e.stopImmediatePropagation();
    return;
  }
  const root = document.getElementById('root');
  if(root) root.innerHTML = `<div style="color:red; padding:2rem; z-index: 9999; position: relative;"><h1>Global Error</h1><pre>${e.error?.stack || e.message}</pre></div>`;
});

window.addEventListener('unhandledrejection', (e) => {
  const root = document.getElementById('root');
  if(root) root.innerHTML += `<div style="color:red; padding:2rem; z-index: 9999; position: relative;"><h1>Unhandled Promise</h1><pre>${e.reason?.stack || e.reason}</pre></div>`;
});

import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
