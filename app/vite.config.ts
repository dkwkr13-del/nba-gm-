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
              name: 'engine-core',
              test: /src[\\/]engine[\\/](matchEngine|liveMatchEngine|playoffs|playoffTacticsEngine|schedule|nbaCupEngine|allStarEngine|awardsEngine|recordsEngine|progressionEngine|medicalEngine|advancedAnalyticsEngine|leagueBalanceAuditEngine)\.ts/,
            },
            {
              name: 'engine-frontoffice',
              test: /src[\\/]engine[\\/](tradeEngine|aiTradeEngine|deadlineMarketEngine|gmTendencyEngine|freeAgencyEngine|contractEngine|draftTradeEngine|scoutingEngine|offseasonEngine|expansionEngine|businessEngine|frontOfficeEngine|gmCareerEngine|commissionerEngine|settingsEngine|analyticsDevEngine)\.ts/,
            },
            {
              name: 'engine-media',
              test: /src[\\/]engine[\\/](newsEngine|narrativeEngine|inboxEngine)\.ts/,
            },
          ],
        },
      },
    },
  },
});
