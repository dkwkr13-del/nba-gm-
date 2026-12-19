import { describe, expect, it } from 'vitest';
import { getBaseLeagueData } from '../../data/leagueRepository';
import { SAVE_DB_CONFIG } from '../../db';
import { SimulationWorkerClient } from '../../workers/workerClient';

// Load all TypeScript/TSX sources under app/src via Vite-native raw glob (zero node:fs dependency)
const RAW_SOURCES = import.meta.glob('../../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function normalizeRelPath(rawKey: string): string {
  // Keys are relative to src/core/__tests__/
  if (rawKey.startsWith('../../')) return rawKey.slice(6);
  if (rawKey.startsWith('../')) return `core/${rawKey.slice(3)}`;
  if (rawKey.startsWith('./')) return `core/__tests__/${rawKey.slice(2)}`;
  return rawKey.replace(/^\/?src\//, '');
}

function resolveRelativePath(fromFile: string, spec: string): string {
  const parts = fromFile.split('/').slice(0, -1);
  for (const seg of spec.split('/')) {
    if (seg === '.' || seg === '') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

function extractImportSpecifiers(code: string): string[] {
  const specs: string[] = [];
  const staticRe = /(?:from|import)\s+['"]([^'"]+)['"]/g;
  const dynamicRe = /import\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = staticRe.exec(code)) !== null) specs.push(m[1]);
  while ((m = dynamicRe.exec(code)) !== null) specs.push(m[1]);
  return specs;
}

function getAllSourceEntries(): Array<[string, string]> {
  return Object.entries(RAW_SOURCES)
    .map(([k, v]): [string, string] => [normalizeRelPath(k), v])
    .filter(([rel]) => !rel.includes('/__tests__/'));
}

function getTopLayer(relPath: string): string {
  return relPath.split('/')[0] ?? '';
}

describe('Master Roadmap Step 1: 7-Layer Unidirectional Clean Architecture & Save Compatibility Guard', () => {
  const entries = getAllSourceEntries();

  it('enforces strict 7-layer unidirectional dependencies: types <- data/db/utils <- core <- workers <- state <- ui', () => {
    const violations: string[] = [];

    // Allowed target top-level folders per layer (strictly unidirectional!)
    const allowedTargets: Record<string, Set<string>> = {
      types: new Set(['types']),
      utils: new Set(['types', 'utils']),
      data: new Set(['types', 'data']),
      db: new Set(['types', 'db']),
      core: new Set(['types', 'utils', 'core']),
      workers: new Set(['types', 'utils', 'data', 'db', 'core', 'workers']),
      state: new Set(['types', 'utils', 'data', 'db', 'core', 'workers', 'state']),
      ui: new Set(['types', 'utils', 'state', 'ui', 'assets']),
    };

    for (const [rel, code] of entries) {
      const fromLayer = getTopLayer(rel);
      const allowed = allowedTargets[fromLayer];
      if (!allowed) continue;

      for (const spec of extractImportSpecifiers(code)) {
        if (spec.startsWith('.')) {
          const targetPath = resolveRelativePath(rel, spec);
          const toLayer = getTopLayer(targetPath);
          if (!allowed.has(toLayer)) {
            violations.push(`${rel} (${fromLayer}) -> ${spec} (resolved: ${targetPath} [${toLayer}])`);
          }
        } else {
          // Package-level purity guards
          if ((fromLayer === 'types' || fromLayer === 'core' || fromLayer === 'workers' || fromLayer === 'db' || fromLayer === 'data') && (spec === 'react' || spec === 'react-dom' || spec === 'zustand' || spec === 'lucide-react')) {
            violations.push(`${rel} (${fromLayer}) imports forbidden UI/store package '${spec}'`);
          }
          if (fromLayer === 'state' && (spec === 'react' || spec === 'react-dom' || spec === 'lucide-react')) {
            violations.push(`${rel} (state) imports forbidden React/UI package '${spec}'`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
    expect(entries.filter(([rel]) => rel.startsWith('ui/')).length).toBeGreaterThanOrEqual(55);
    expect(entries.filter(([rel]) => rel.startsWith('core/')).length).toBeGreaterThanOrEqual(64);
  });

  it('guarantees src/core/** is 100% pure data I/O (0 DOM, 0 window/document/localStorage, 0 fetch, 0 JSON)', () => {
    const violations: string[] = [];
    const forbiddenPatterns: Array<[string, RegExp]> = [
      ['window.*', /\bwindow\./],
      ['document.*', /\bdocument\./],
      ['localStorage', /\blocalStorage\b/],
      ['sessionStorage', /\bsessionStorage\b/],
      ['navigator.*', /\bnavigator\./],
      ['HTMLElement', /\bHTMLElement\b/],
      ['fetch()', /\bfetch\s*\(/],
      ['static JSON import', /\.json['"]/],
    ];

    for (const [rel, code] of entries) {
      if (!rel.startsWith('core/')) continue;
      for (const [label, regex] of forbiddenPatterns) {
        if (regex.test(code)) {
          violations.push(`${rel} contains forbidden pure-core token: ${label}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('guarantees 0 circular dependencies inside src/core/**', () => {
    const coreFiles = entries.filter(([rel]) => rel.startsWith('core/') && !rel.endsWith('/index.ts') && rel !== 'core/index.ts');
    const fileSet = new Set(coreFiles.map(([rel]) => rel));
    const adj = new Map<string, string[]>();

    for (const [rel, code] of coreFiles) {
      const deps: string[] = [];
      for (const spec of extractImportSpecifiers(code)) {
        if (!spec.startsWith('.')) continue;
        const resolved = resolveRelativePath(rel, spec);
        const candidate = resolved.endsWith('.ts') ? resolved : `${resolved}.ts`;
        if (fileSet.has(candidate)) deps.push(candidate);
      }
      adj.set(rel, deps);
    }

    const visiting = new Set<string>();
    const visited = new Set<string>();
    const cycles: string[] = [];

    function dfs(node: string, stack: string[]) {
      visiting.add(node);
      stack.push(node);
      for (const next of adj.get(node) ?? []) {
        if (visiting.has(next)) {
          const idx = stack.indexOf(next);
          cycles.push([...stack.slice(idx), next].join(' -> '));
        } else if (!visited.has(next)) {
          dfs(next, stack);
        }
      }
      stack.pop();
      visiting.delete(node);
      visited.add(node);
    }

    for (const node of fileSet) {
      if (!visited.has(node)) dfs(node, []);
    }

    expect(cycles).toEqual([]);
  });

  it('verifies all 5 core domain folders (match, cba, ai, schedule-draft, analytics), workers, db, and IndexedDB v1 save compatibility', async () => {
    const expectedCoreDomains = ['match', 'cba', 'ai', 'schedule-draft', 'analytics'];
    for (const domain of expectedCoreDomains) {
      const count = entries.filter(([rel]) => rel.startsWith(`core/${domain}/`) && !rel.endsWith('/index.ts')).length;
      expect(count).toBeGreaterThanOrEqual(9);
    }

    // Verify all 7 architectural layers exist
    for (const layer of ['types', 'data', 'db', 'core', 'workers', 'state', 'ui']) {
      expect(entries.some(([rel]) => rel.startsWith(`${layer}/`))).toBe(true);
    }

    // Verify IndexedDB save compatibility constants remain untouched
    expect(SAVE_DB_CONFIG.dbName).toBe('nba-gm-2026-db');
    expect(SAVE_DB_CONFIG.dbVersion).toBe(1);
    expect(SAVE_DB_CONFIG.storeName).toBe('saves');

    // Verify background simulation worker client protocol works in headless fallback mode
    const client = new SimulationWorkerClient();
    const health = await client.ping();
    expect(health.ready).toBe(true);
    expect(health.architecture).toBe('7-layer-unidirectional');
    expect(health.supportedLodModes).toEqual(['FAST_SIM', 'FULL_LOG', 'LIVE_2D']);

    const league = getBaseLeagueData();
    const slice = await client.buildViewSlice({
      currentDate: '2026-10-20',
      season: league.meta.season,
      teams: league.teams,
      schedule: [],
    });
    expect(slice.totalTeams).toBe(30);
    expect(slice.teamSummaries.length).toBe(30);

    const simRes = await client.simulateSingleGame({
      gameId: 'worker-smoke-1',
      date: '2026-10-20',
      homeTeam: league.teams[0],
      awayTeam: league.teams[1],
      lodMode: 'FAST_SIM',
    });
    expect(simRes.lodMode).toBe('FAST_SIM');
    expect(simRes.result.homeScore).toBeGreaterThan(50);
    expect(simRes.result.awayScore).toBeGreaterThan(50);
    client.terminate();
  });
});
