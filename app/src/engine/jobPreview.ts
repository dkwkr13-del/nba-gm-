import type { GameStore } from '../store/gameStore';
import type { openings } from './employment';
import { activeGM } from './personnel';

type Vacancy = ReturnType<typeof openings>[number];

// 평가 순서는 AI 판단에만 쓴다. 화면은 실제 제안과 알려진 공석을 우선한다.
export function publicOpenings(slots: Vacancy[], offered: string[]) {
  const rank = ({ team, open }: Vacancy) => (offered.includes(team) ? 0 : open ? 1 : 2);
  return [...slots]
    .sort((a, b) => rank(a) - rank(b) || a.team.localeCompare(b.team))
    .map(({ team, reason, match, years, salary, previous }) => ({
      team,
      reason,
      match,
      years,
      salary,
      previous: previous?.reason,
    }));
}

type League = Pick<GameStore, 'jobs' | 'teams' | 'currentDate' | 'seasonStartYear' | 'seasonHistory'>;

// 과거 소속팀의 내부 보고서는 이직 후 열 수 없다. 공개 성적과 개인이 직접 겪은 일만 전달한다.
export function compareJobs(s: League, primary: string, other?: string) {
  const j = s.jobs;
  if (!j) return [];
  const me = activeGM(j);
  const contact = (key: string) => {
    const note = j.history[key]?.notes.find((row) => row.date <= s.currentDate);
    return note && { date: note.date, line: note.line };
  };
  const previous = s.seasonHistory
    .filter((v) => v.seasonStartYear < s.seasonStartYear)
    .sort((a, b) => b.seasonStartYear - a.seasonStartYear)
    .slice(0, 3)
    .reverse();
  return [...new Set([primary, other])].flatMap((club) => {
    if (!club) return [];
    const team = s.teams.find((t) => t.id === club),
      post = j.posts[club];
    if (!team || !post) return [];
    const coach = post.coach && j.people[post.coach];
    const players = team.players.filter((p) => !p.isTwoWay);
    const term = me.terms.findLast((t) => t.club === club);
    const offer = j.offers.find(
      (d) => d.team === club && d.person === me.id && d.incumbent === post.gm && d.until >= s.currentDate
    );
    return [
      {
        club,
        name: team.name,
        wins: team.wins,
        losses: team.losses,
        size: players.length,
        young: players.filter((p) => p.age <= 23).length,
        veteran: players.filter((p) => p.age >= 30).length,
        gm: post.gm ? (j.people[post.gm]?.name ?? null) : null,
        coach: coach ? { name: coach.name, contact: contact(coach.id) } : null,
        owner: contact('owner/' + club),
        term: term && {
          start: term.start,
          end: term.end,
          wins: term.wins,
          losses: term.losses,
          titles: term.titles,
        },
        offer: offer && { salary: offer.salary, years: offer.years, until: offer.until },
        recent: previous.map((p) => ({
          year: p.seasonStartYear,
          wins: p.league?.teams?.find((t) => t.id === club)?.wins,
          title: p.championId === club ? '우승' : p.runnerUpId === club ? '준우승' : undefined,
        })),
      },
    ];
  });
}
