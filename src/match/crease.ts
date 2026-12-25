/** Who is batting and bowling right now, from the match's current players. Providers differ in how they name the batting role, so it goes by status and by the striker ids first. */
import { isOver, type MatchExperience, type Player } from './api';

export function atCrease(d: MatchExperience): { batters: Player[]; bowler?: Player; battingTeamId?: string; bowlingTeamId?: string } {
  if (isOver(d.match.status)) return { batters: [] };
  const cp = d.currentPlayers;
  const all = cp?.players ?? [];
  const ids = [cp?.strikerId, cp?.nonStrikerId].filter(Boolean) as string[];
  const isBat = (p: Player) => p.battingStatus === 'at_crease' || ids.includes(p.playerId) || (!!p.isActive && /bat/i.test(p.role ?? '') && !ids.length);
  const batters = all.filter(isBat).map(p => ({ ...p, isStriker: p.isStriker ?? p.playerId === cp?.strikerId })).sort((a, b) => Number(!!b.isStriker) - Number(!!a.isStriker));
  const bowler = all.find(p => p.playerId === cp?.bowlerId);
  return { batters, bowler, battingTeamId: batters[0]?.teamId, bowlingTeamId: bowler?.teamId };
}
