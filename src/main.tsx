import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initializeTheme } from './stores/themeStore';

initializeTheme();

createRoot(document.getElementById('root')!).render(<App />);
