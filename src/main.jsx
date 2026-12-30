import { createRoot } from 'react-dom/client';
import '@fontsource/lalezar/latin-400.css';
import '@fontsource-variable/figtree/index.css';
import './ui/styles.css';
import { App } from './ui/App.jsx';

createRoot(document.getElementById('root')).render(<App />);
