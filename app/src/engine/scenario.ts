import type { PersistedGameSnapshot } from '../types/game';

export interface StartScene {
  snapshot: PersistedGameSnapshot;
  tab: 'draft' | 'news' | 'schedule' | 'office' | 'standings' | 'finance' | 'dev' | 'fa' | 'inbox';
  panel?: 'world' | 'archive' | 'lottery' | 'audit' | 'question' | 'correction';
}

export interface Scene extends Omit<StartScene, 'snapshot'> {
  key: string;
  team: string;
  date: string;
  bytes: number;
  title: string;
  summary: string;
  actions: string[];
  image: string;
}

// 활성 장면 한 개만 풀어 읽는다. 특히 50시즌 보관본의 압축 전 크기를 먼저 확인한다.
export async function decodeScenario(
  meta: Pick<Scene, 'key' | 'team' | 'date' | 'bytes'>,
  encoded: string
): Promise<PersistedGameSnapshot> {
  if (typeof DecompressionStream === 'undefined')
    throw new Error('압축 해제를 지원하는 최신 브라우저에서 열어주세요.');
  if (!encoded || !Number.isSafeInteger(meta.bytes) || meta.bytes <= 0 || meta.bytes > 180_000_000)
    throw new Error('장면의 저장 크기를 확인하세요.');
  const binary = atob(encoded);
  const compressed = new Uint8Array(binary.length);
  for (let i = 0; i < compressed.length; i++) compressed[i] = binary.charCodeAt(i);
  const input = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const data = new Uint8Array(meta.bytes);
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await input.read();
      if (done) break;
      if (size + value.byteLength > data.byteLength) {
        await input.cancel();
        throw new Error('장면이 지정한 크기를 초과합니다.');
      }
      data.set(value, size);
      size += value.byteLength;
    }
  } finally {
    input.releaseLock();
  }
  if (size !== meta.bytes) throw new Error('장면 파일이 끝까지 내려받아지지 않았습니다.');
  const game = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data)) as PersistedGameSnapshot;
  if (
    game?.meta?.userTeamId !== meta.team ||
    game.meta.currentDate !== meta.date ||
    game.state?.userTeamId !== meta.team ||
    game.state.currentDate !== meta.date ||
    !Array.isArray(game.state?.teams) ||
    game.state.teams.length !== 30 ||
    new Set(game.state.teams.map((t) => t.id)).size !== 30 ||
    !game.state.teams.some((t) => t.id === meta.team)
  )
    throw new Error('체험 장면의 구단 또는 날짜가 일치하지 않습니다.');
  return game;
}
