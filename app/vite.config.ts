import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/,
            },
            {
              name: 'vendor-icons',
              test: /node_modules[\\/]lucide-react[\\/]/,
            },
            {
              name: 'league-data',
              test: /src[\\/]data[\\/]leagueData\.json/,
            },
            {
              name: 'core-match',
              test: /src[\\/]core[\\/]match[\\/]/,
            },
            {
              name: 'core-cba',
              test: /src[\\/]core[\\/]cba[\\/]/,
            },
            {
              name: 'core-ai',
              test: /src[\\/]core[\\/]ai[\\/]/,
            },
            {
              name: 'core-schedule-draft',
              test: /src[\\/]core[\\/]schedule-draft[\\/]/,
            },
            {
              name: 'core-analytics',
              test: /src[\\/]core[\\/]analytics[\\/]/,
            },
          ],
        },
      },
    },
  },
});
