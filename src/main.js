import './styles/main.css';
import { GameApp } from './game/gameApp.js';

window.addEventListener('DOMContentLoaded', () => {
  const app = new GameApp();
  app.start();
  // Useful hook for automated verification in tests
  window.__MPJ_APP__ = app;
});
