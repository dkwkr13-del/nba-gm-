import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig(({ isSsrBuild }) => ({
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
              name: 'audit-source',
              priority: 12,
              includeDependenciesRecursively: false,
              test: /(?:audit[\\/](?:observations|allocations)|src[\\/]data[\\/]sourceBook)\.json|src[\\/]engine[\\/](?:sourceAudit|pickNotes|referenceDesk)\.ts/,
            },
            {
              name: 'careers',
              priority: 10,
              includeDependenciesRecursively: false,
              test: /src[\\/]engine[\\/](personnel|employment|pressDesk|newsWire|wireEvents|wireModel)\.ts/,
            },
            // 웹에서는 선수 성장과 라커룸 기록을 구단 운영 코드와 별도로 캐시한다.
            // 장기 실험용 SSR 번들은 기존 모듈 경계와 해시를 유지한다.
            ...(isSsrBuild
              ? []
              : [
                  {
                    name: 'player-development',
                    priority: 10,
                    includeDependenciesRecursively: false,
                    test: /src[\\/]engine[\\/](?:playerGrowth|rookiePath|developmentLeap|realProfiles|narrativeEngine)\.ts/,
                  },
                ]),
            {
              name: 'simulation',
              includeDependenciesRecursively: false,
              test: /src[\\/](engine|utils)[\\/]/,
            },
            {
              // 실제 선수 원자료를 게임 코드와 별도로 캐시한다.
              name: 'player-profiles',
              test: /NBA_GM[\\/]web[\\/]realdata\.js/,
            },
            {
              name: 'league-data',
              test: /src[\\/]data[\\/](leagueData|openingContracts|openingReview)\.json/,
            },
          ],
        },
      },
    },
  },
}));
