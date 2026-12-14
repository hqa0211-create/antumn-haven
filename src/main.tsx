import { render } from 'preact';
import { App } from './app/App';
import { installErrorOverlay } from './platform/errorOverlay';
import { installTouchGuards } from './platform/iosGuards';
import './ui/styles/global.css';

installErrorOverlay();
installTouchGuards();

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app root element');
render(<App />, root);

if (import.meta.env.PROD) {
  void import('./platform/serviceWorker').then((m) => m.registerServiceWorker());
}
