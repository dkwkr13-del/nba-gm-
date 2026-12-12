import { expect, it } from 'vitest';
import league from '../../data/leagueData.json';
import type { Team, CBAConfig, MultiTeamTradeProposal } from '../../types/game';
import { negotiate, atTable, canSign } from '../negotiation';
import { gmStyle, relation, valuationFactor } from '../gmRelations';
import { applyMultiTeamTrade } from '../tradeEngine';

const teams = league.teams as unknown as Team[];
const [bos, bkn, nyk] = teams;
const ctx = { teams, userTeamId: bos.id, currentDate: '2026-10-01', seasonStartYear: 2026, cba: league.cba as CBAConfig };
const offer: MultiTeamTradeProposal = {
  teamIds: [bos.id,bkn.id], pickTransfers: [],
  playerTransfers: [
    { fromTeamId: bos.id, toTeamId: bkn.id, playerId: bos.players.find(p => p.name === 'Derrick White')!.id },
    { fromTeamId: bkn.id, toTeamId: bos.id, playerId: bkn.players.find(p => p.name === 'Julius Randle')!.id },
  ],
};

it('persists a counter and requires a separate matching, unexpired agreement', () => {
  const initial = negotiate(ctx,offer)!;
  expect(bos.tradeTalks).toBeUndefined();
  const talk = atTable(initial[0],[initial[1]],ctx.currentDate).talk!;
  const counter = talk.counter!.proposal;
  expect(counter.pickTransfers[0].round).toBe('2R');
  expect(canSign({...ctx,teams:initial},counter)).toBe(false);
  const agreed = negotiate({...ctx,teams:JSON.parse(JSON.stringify(initial))},counter)!;
  const state = {...ctx,teams:agreed};
  expect(canSign(state,{...counter,playerTransfers:[...counter.playerTransfers].reverse()})).toBe(true);
  expect(canSign(state,offer)).toBe(false);
  expect(canSign({...state,currentDate:'2026-10-05'},counter)).toBe(false);
  expect(canSign({...state,currentDate:'2027-02-10'},counter)).toBe(false);
  const stale = structuredClone(agreed);
  stale[0].players = stale[0].players.filter(p => p.id !== offer.playerTransfers[0].playerId);
  expect(canSign({...ctx,teams:stale},counter)).toBe(false);
  const picks = structuredClone(agreed);
  picks[0].picks.secondRound[counter.pickTransfers[0].year] = 'Own 2R + PHI 2R';
  expect(canSign({...ctx,teams:picks},counter)).toBe(false);
  const result = applyMultiTeamTrade(agreed,counter,ctx.currentDate,'2026-27',false);
  const [a,b] = result.teams;
  expect(relation(a,b)).toEqual(relation(b,a));
  expect(relation(a,b)).toMatchObject({trust:5,deals:1});
  expect(relation(a,b).history).toHaveLength(3);
  expect(canSign({...ctx,teams:result.teams},counter)).toBe(false);
});

it('remembers repeated offers across reopened sessions, loses trust and enforces patience', () => {
  let next = teams;
  for (let i=0; i<gmStyle(bkn).patience; i++) {
    next = negotiate({...ctx,teams:next},{...offer,teamIds:[bkn.id,bos.id]})!;
  }
  const [a,b] = next;
  expect(relation(a,b).trust).toBeLessThan(0);
  expect(valuationFactor(b,[a],[],1,0)).toBeLessThan(valuationFactor(bkn,[bos],[],1,0));
  expect(negotiate({...ctx,teams:next,currentDate:'2026-10-02'},offer)).toBeUndefined();
  const reopened = negotiate({...ctx,teams:next,currentDate:'2026-10-03'},offer)!;
  expect(relation(reopened[0],reopened[1]).history[0].text).toContain('조건 반복');
});

it('gets two independent GM replies and writes all three pairs on a three-way deal', () => {
  const clubs = [bos,bkn,nyk].map(t => ({...t,picks:{...t.picks,secondRound:{'2027':'Own 2R'}}}));
  const proposal: MultiTeamTradeProposal = {
    teamIds: clubs.map(t => t.id), playerTransfers: [],
    pickTransfers: clubs.map((t,i) => ({year:'2027',round:'2R',desc:'Own 2R',
      fromTeamId:t.id,toTeamId:clubs[(i+1)%3].id})),
  };
  const next = negotiate({...ctx,teams:clubs},proposal)!;
  const talk = atTable(next[0],next.slice(1),ctx.currentDate).talk!;
  expect(Object.keys(talk.replies)).toHaveLength(2);
  expect(gmStyle(bkn).profile).not.toBe(gmStyle(nyk).profile);
  expect(talk.replies[bkn.id]).not.toBe(talk.replies[nyk.id]);
  expect(canSign({...ctx,teams:next},proposal)).toBe(false);
  const counter = talk.counter!.proposal;
  const agreed = negotiate({...ctx,teams:next},counter)!;
  expect(canSign({...ctx,teams:agreed},counter)).toBe(true);
  const done = applyMultiTeamTrade(agreed,counter,ctx.currentDate,'2026-27',false).teams;
  for (const a of done) for (const b of done) if (a !== b) expect(relation(a,b).deals).toBe(1);
});
