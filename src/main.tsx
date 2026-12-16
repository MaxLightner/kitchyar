import { installDiagnostics } from './utils/diagnostics';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

installDiagnostics();
// Never block the main editor on the optional cutting engine.
createRoot(document.getElementById('root')!).render(<App />);
