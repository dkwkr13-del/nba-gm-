import type { DraftRight } from '../types/game';

export function overseasNote(r: DraftRight['reports'][number]) {
  const parts = [r.club, r.role];
  if (r.gp != null) {
    parts.push(r.gp + '경기');
    if (r.gp && r.totalMin != null) parts.push('평균 ' + (r.totalMin / r.gp).toFixed(1) + '분');
    if (r.missed) parts.push('결장 ' + r.missed + '경기');
  }
  if (r.gp !== 0 && (r.gp != null || !r.injured)) parts.push(r.points.toFixed(1) + '점');
  if (r.injured) parts.push('부상으로 성장 정체');
  else if (r.dominant) parts.push('맹활약');
  return parts.filter(Boolean).join(' · ');
}
