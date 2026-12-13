import type { PersistedGameSnapshot, SaveSlotMeta, Team } from '../types/game';

// 저장 완료 뒤 목록에 필요한 것은 해당 슬롯의 표지만이다.
export function replaceSlot(list: SaveSlotMeta[], slotId: number, meta?: SaveSlotMeta) {
  const next = list.filter((item) => item.slotId !== slotId);
  if (meta) next.push(meta);
  return next.sort((a, b) => a.slotId - b.slotId);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

// 이전 버전의 선택 필드는 loadFromSlot에서 복구한다. 가져오기로 기존 커리어를
// 교체하기 전에 화면에 쓰는 표지와 팀·선수 등 공통 필수 구조부터 확인한다.
export function parseBackup(json: string, slotId: number, league: Pick<Team, 'id'>[]): PersistedGameSnapshot {
  if (!Number.isInteger(slotId) || slotId < 1 || slotId > 5)
    throw new Error('수동 슬롯만 선택할 수 있습니다.');
  const backup = JSON.parse(json) as PersistedGameSnapshot;
  const info = backup?.meta,
    s = backup?.state;
  if (
    !info ||
    !s ||
    ![
      info.saveName,
      info.season,
      info.currentDate,
      info.gamePhase,
      info.userTeamId,
      info.userTeamName,
      info.teamRecord,
      info.timestamp,
    ].every(text) ||
    !Number.isFinite(info.payroll) ||
    info.currentDate !== s.currentDate ||
    info.userTeamId !== s.userTeamId ||
    info.season !== s.season ||
    info.gamePhase !== s.gamePhase ||
    !/^\d{4}-\d{2}-\d{2}$/.test(s.currentDate) ||
    new Date(s.currentDate).toISOString().slice(0, 10) !== s.currentDate ||
    !Array.isArray(s.teams) ||
    s.teams.length !== league.length ||
    !Array.isArray(s.freeAgents) ||
    !Array.isArray(s.logs) ||
    (s.schedule != null && !Array.isArray(s.schedule))
  )
    throw new Error('저장 날짜와 구단 정보를 확인하세요.');
  const missing = new Set(league.map((t) => t.id));
  if (!missing.has(s.userTeamId)) throw new Error('소속 구단이 없습니다.');
  const playerIds = new Set<string>();
  for (const team of s.teams) {
    if (
      !missing.delete(team?.id) ||
      !text(team.name) ||
      !Array.isArray(team.players) ||
      !Number.isFinite(team.payroll)
    )
      throw new Error('구단이 없거나 중복되었습니다.');
    for (const player of team.players) {
      if (
        !text(player?.id) ||
        playerIds.has(player.id) ||
        !text(player.name) ||
        !Number.isFinite(player.salary) ||
        !player.ratings
      )
        throw new Error('선수 정보가 누락되거나 중복되었습니다.');
      playerIds.add(player.id);
    }
  }
  if (s.freeAgents.some((f) => !text(f?.id) || !text(f.name) || !f.ratings))
    throw new Error('FA 명단을 확인하세요.');
  return { meta: { ...info, slotId }, state: s };
}
