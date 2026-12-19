import { describe, expect, it } from 'vitest';
import { getBaseLeagueData, getLeagueDataSummary } from '../../data/leagueRepository';
import { getDialogueEngineModeLabel } from '../../services/llmDialogueGateway';
import { useGameStore } from '../../store/gameStore';

// Vite-native static raw source glob (works regardless of cwd, zero @types/node dependency!)
const ALL_SOURCE_FILES = import.meta.glob('../../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function normalizeRelPath(rawKey: string): string {
  if (rawKey.startsWith('../../')) return rawKey.slice(6);
  if (rawKey.startsWith('../')) return `engine/${rawKey.slice(3)}`;
  if (rawKey.startsWith('./')) return `engine/__tests__/${rawKey.slice(2)}`;
  return rawKey;
}

function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function resolveRelativeTsPath(fromRel: string, spec: string): string {
  const fromParts = fromRel.split('/').slice(0, -1);
  for (const part of spec.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') fromParts.pop();
    else fromParts.push(part);
  }
  const joined = fromParts.join('/');
  return joined.endsWith('.ts') ? joined : `${joined}.ts`;
}

describe('Phase 46: UI-Engine Decoupling, 5-Domain Modularization & Save Compatibility Guard', () => {
  const entries = Object.entries(ALL_SOURCE_FILES).map(([k, v]) => ({
    rel: normalizeRelPath(k),
    raw: v,
  }));

  it('enforces ZERO direct UI (components/**) -> Engine (engine/**) imports', () => {
    const uiFiles = entries.filter((e) => e.rel.startsWith('components/'));
    expect(uiFiles.length).toBeGreaterThanOrEqual(56);

    const violations: string[] = [];
    for (const file of uiFiles) {
      const code = stripComments(file.raw);
      if (/from\s+['"][^'"]*engine\//.test(code)) {
        violations.push(file.rel);
      }
    }
    expect(violations).toEqual([]);
  });

  it('enforces ZERO DOM, browser storage, fetch, React, Store, or static JSON data imports inside pure Engine modules', () => {
    const engineFiles = entries.filter(
      (e) => e.rel.startsWith('engine/') && !e.rel.includes('/__tests__/')
    );
    expect(engineFiles.length).toBeGreaterThanOrEqual(64);

    const forbiddenPatterns: { label: string; regex: RegExp }[] = [
      { label: 'react import', regex: /from\s+['"]react['"]/ },
      { label: 'components import', regex: /from\s+['"][^'"]*components\// },
      { label: 'store import', regex: /from\s+['"][^'"]*store\// },
      { label: 'static data import', regex: /from\s+['"][^'"]*data\// },
      { label: 'window access', regex: /\bwindow\./ },
      { label: 'document access', regex: /\bdocument\./ },
      { label: 'localStorage/sessionStorage', regex: /\b(localStorage|sessionStorage)\b/ },
      { label: 'navigator access', regex: /\bnavigator\./ },
      { label: 'HTMLElement reference', regex: /\bHTMLElement\b/ },
      { label: 'network fetch call', regex: /\bfetch\s*\(/ },
    ];

    const violations: string[] = [];
    for (const file of engineFiles) {
      const code = stripComments(file.raw);
      for (const rule of forbiddenPatterns) {
        if (rule.regex.test(code)) {
          violations.push(`${file.rel} -> ${rule.label}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('enforces ZERO Store -> Components imports and ZERO circular dependencies across engine domain modules', () => {
    const storeFiles = entries.filter((e) => e.rel.startsWith('store/'));
    const storeViolations: string[] = [];
    for (const file of storeFiles) {
      const code = stripComments(file.raw);
      if (/from\s+['"][^'"]*components\//.test(code)) {
        storeViolations.push(file.rel);
      }
    }
    expect(storeViolations).toEqual([]);

    // Acyclic DAG check across all pure engine files (excluding barrel index.ts)
    const engineFiles = entries.filter(
      (e) =>
        e.rel.startsWith('engine/') &&
        !e.rel.includes('/__tests__/') &&
        !e.rel.endsWith('index.ts')
    );
    const engineSet = new Set(engineFiles.map((e) => e.rel));
    const adj = new Map<string, string[]>();

    for (const file of engineFiles) {
      const code = stripComments(file.raw);
      const deps: string[] = [];
      for (const m of code.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
        const resolved = resolveRelativeTsPath(file.rel, m[1]);
        if (engineSet.has(resolved)) {
          deps.push(resolved);
        }
      }
      adj.set(file.rel, deps);
    }

    const visiting = new Set<string>();
    const visited = new Set<string>();
    const cycles: string[] = [];

    const dfs = (node: string) => {
      visiting.add(node);
      for (const dep of adj.get(node) ?? []) {
        if (visiting.has(dep)) {
          cycles.push(`${node} -> ${dep}`);
        } else if (!visited.has(dep)) {
          dfs(dep);
        }
      }
      visiting.delete(node);
      visited.add(node);
    };

    for (const node of adj.keys()) {
      if (!visited.has(node)) dfs(node);
    }
    expect(cycles).toEqual([]);
  });

  it('verifies all 5 domain directories, Data Repository, Service Facades, and legacy save compatibility', async () => {
    const requiredPrefixes = [
      'engine/match/',
      'engine/cba/',
      'engine/ai/',
      'engine/analytics/',
      'services/',
      'data/',
      'store/',
      'components/match/',
      'components/cba/',
      'components/ai/',
      'components/analytics/',
      'components/shared/',
    ];
    for (const prefix of requiredPrefixes) {
      const count = entries.filter((e) => e.rel.startsWith(prefix)).length;
      expect(count, `Expected files under domain prefix: ${prefix}`).toBeGreaterThan(0);
    }

    // Verify Data Layer repository
    const summary = getLeagueDataSummary();
    expect(summary.teamCount).toBe(30);
    expect(summary.rosteredPlayerCount).toBeGreaterThan(450);
    expect(getBaseLeagueData().cba.salaryCap).toBeGreaterThan(150_000_000);

    // Verify LLM gateway works safely in pure Node (no window)
    const mode = getDialogueEngineModeLabel({
      enabled: false,
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      endpoint: '',
    });
    expect(mode.mode).toBe('local');

    // Verify Save DB schema & store initialization backward compatibility
    const saveLoadEntry = entries.find((e) => e.rel === 'store/saveLoad.ts');
    expect(saveLoadEntry).toBeDefined();
    expect(saveLoadEntry!.raw).toContain("const DB_NAME = 'nba-gm-2026-db'");
    expect(saveLoadEntry!.raw).toContain('const DB_VERSION = 1');

    await useGameStore.getState().selectTeam('LAL');
    const st = useGameStore.getState();
    expect(st.userTeamId).toBe('LAL');
    expect(st.teams.length).toBe(30);
  });
});
