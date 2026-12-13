import type { CBAConfig, Player } from '../types/game';

export function formatMoney(amount: number): string {
  return '$' + Math.round(amount).toLocaleString('en-US');
}

export function formatMillions(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
}

export function formatMillionsShort(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
}

export function getOvrTier(ovr: number): 'gold' | 'blue' | 'green' | 'muted' {
  if (ovr >= 90) return 'gold';
  if (ovr >= 80) return 'blue';
  if (ovr >= 73) return 'green';
  return 'muted';
}

export interface CapTierInfo {
  label: string;
  tone: 'green' | 'sky' | 'amber' | 'orange' | 'red';
  detail: string;
}

export function getCapTier(payroll: number, cba: CBAConfig, apron = payroll): CapTierInfo {
  if (apron > cba.secondApron) {
    return {
      label: '2nd Apron 초과',
      tone: 'red',
      detail: `2nd Apron 대비 +${formatMillions(apron - cba.secondApron)}`,
    };
  }
  if (apron > cba.firstApron) {
    return {
      label: '1st Apron 초과',
      tone: 'orange',
      detail: `2nd Apron까지 ${formatMillions(cba.secondApron - apron)} 여유`,
    };
  }
  if (payroll >= cba.luxuryTax) {
    return {
      label: '럭셔리 택스 납부',
      tone: 'amber',
      detail: `1st Apron까지 ${formatMillions(cba.firstApron - apron)} 여유`,
    };
  }
  if (payroll >= cba.salaryCap) {
    return {
      label: '소프트캡 초과 (비납세)',
      tone: 'sky',
      detail: `택스 라인까지 ${formatMillions(cba.luxuryTax - payroll)} 여유`,
    };
  }
  return {
    label: '캡 스페이스 보유',
    tone: 'green',
    detail: `캡 공간 ${formatMillions(cba.salaryCap - payroll)}`,
  };
}

export function computeTeamOvr(players: Player[]): number {
  const std = players
    .filter((p) => !p.isTwoWay)
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 8);
  if (std.length === 0) return 65;
  return Math.round(std.reduce((acc, p) => acc + p.ovr, 0) / std.length);
}

export function formatKoreanDate(isoDate: string): string {
  const d = new Date(isoDate + 'T12:00:00Z');
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const dow = days[d.getUTCDay()];
  return `${y}.${m}.${day} (${dow})`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
