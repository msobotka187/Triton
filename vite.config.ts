import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';

// Browsers allow the microphone only on localhost or over HTTPS, so listening
// on a tablet needs `npm run dev:https`. Its certificate is self-signed.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'https' ? [basicSsl()] : [],
}));
