import '@fontsource/share-tech-mono/latin-400.css';
import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing root element');

// GitHub Pages cannot send frame-ancestors, so refuse to run inside a frame (clickjacking).
if (window.top !== window.self) {
  root.textContent = 'Open Lift Tracker directly, not inside another page.';
} else {
  createRoot(root).render(
    <StrictMode>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </StrictMode>,
  );
}
