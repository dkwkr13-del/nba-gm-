/** 30구단 전체를 홈·원정으로 교차해 같은 시드에서 공격 4개와 수비 4개를 비교한다. */
import { cloneInitialTeams } from '../src/engine/openingReview';
import { ensureTeamStaff } from '../src/engine/frontOfficeEngine';
import { preparePlayer } from '../src/engine/playerGrowth';
import { createLiveMatchSession, liveMatchToGameResult, simLiveToEnd } from '../src/engine/liveMatchEngine';
import { addDaysIso } from '../src/utils/format';
import type { TeamTactics } from '../src/types/game';

const cycles = Number(process.argv[2] ?? 4),
  seed = Number(process.argv[3] ?? 29017);
if (!Number.isInteger(cycles) || cycles < 1 || !Number.isSafeInteger(seed) || seed < 0 || seed > 4294967295)
  throw new Error('전체 대진 반복 횟수와 시드를 확인하세요.');
const check = process.argv.includes('--check');
const offenses = ['balanced', 'motion', 'paint_attack', 'pace_space'] as const;
const defenses = ['man', 'press', 'drop', 'switch_all'] as const;
const teams = cloneInitialTeams().map((t) =>
  ensureTeamStaff({
    ...t,
    wins: 0,
    losses: 0,
    players: t.players.map((p) => preparePlayer({ ...p, injury: null, loadManagement: 'normal' })),
  })
);
const clubs = teams.map((t) => {
  const sorted = t.players
    .filter((p) => !p.isTwoWay)
    .sort((a, b) => b.ovr - a.ovr || a.id.localeCompare(b.id, 'en'));
  const big = sorted.filter((p) => /PF|C/.test(p.pos)).slice(0, 3);
  if (big.length !== 3 || sorted.length < 8) throw new Error(t.id + ' 평가 인원 부족');
  const movement =
    big.reduce((s, p) => s + p.developmentProfile!.skills.spd + p.developmentProfile!.skills.lat, 0) / 6;
  const spacing = sorted.slice(0, 8).reduce((s, p) => s + p.developmentProfile!.skills.three, 0) / 8;
  return [t.id, movement, spacing];
});
function game(
  h: number,
  a: number,
  key: number,
  defense: TeamTactics['defense'],
  offense: TeamTactics['offense']
) {
  const home = { ...teams[h], tactics: { offense: 'balanced', defense, pace: 'normal' } as TeamTactics };
  const away = { ...teams[a], tactics: { offense, defense: 'man', pace: 'normal' } as TeamTactics };
  const raw = simLiveToEnd(
    createLiveMatchSession({
      gameId: 'coverage-' + key,
      date: addDaysIso('2026-10-21', key % 163),
      seed: key,
      userTeamId: home.id,
      homeTeam: home,
      awayTeam: away,
      mode: 'schedule',
      isPreseason: false,
      isPlayoff: false,
      countsForStandings: true,
    })
  );
  const result = liveMatchToGameResult(raw);
  const attempts = raw.shots.filter((s) => s.teamId === away.id);
  const sum = (key: 'fga' | 'tpa' | 'tov' | 'fta' | 'ftm') => result.awayBox.reduce((n, p) => n + p[key], 0);
  const r = [result.homeScore, result.awayScore, sum('tov'), 0, 0, 0, 0, 0, 0, sum('fta'), sum('ftm')];
  for (const s of attempts) {
    const zone =
      s.points === 3 ? 7 : /덩크|레이업|풋백/.test(s.shotType) ? 3 : /점퍼/.test(s.shotType) ? 5 : 0;
    if (!zone) throw new Error('새 슛 유형 ' + s.shotType);
    r[zone]++;
    if (s.made) r[zone + 1]++;
  }
  if (
    attempts.length !== sum('fga') ||
    r[7] !== sum('tpa') ||
    r[1] !== r[4] * 2 + r[6] * 2 + r[8] * 3 + r[10]
  )
    throw new Error('슛 기록 합산 오류 ' + key + ' ' + away.id + ' ' + r.join(',') + ' FGA ' + sum('fga'));
  return r;
}
const pairs = [];
for (let c = 0; c < cycles; c++) {
  for (let h = 0; h < 30; h++)
    for (let a = 0; a < 30; a++) {
      if (h === a || (check && a !== (h + 1) % 30)) continue;
      const key = (seed + pairs.length * 104729) >>> 0;
      const conditions = offenses.map((offense) =>
        defenses.map((defense) => game(h, a, key, defense, offense))
      );
      pairs.push([h, a, key, conditions]);
    }
}
console.log(JSON.stringify({ seed, cycles, clubs, offenses, defenses, pairs }));
