import { createRoot } from 'react-dom/client';
import '@xyflow/react/dist/base.css';
import '@fontsource-variable/inter';
import './styles.css';
import App from './App.jsx';
import { useStore } from './store.js';
window.__kanvas = useStore;

createRoot(document.getElementById('root')).render(<App />);
