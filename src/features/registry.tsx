import type { ComponentType } from 'react';
import AcademyScreen from './academy';
import AcademyGrantsScreen from './academy_grants';
import AiRoomsScreen from './ai_rooms';
import AnalysisDepthScreen from './analysis_depth';
import AnalystsScreen from './analysts';
import AthleteBackingScreen from './athlete_backing';
import BattlePassScreen from './battle_pass';
import ClansScreen from './clans';
import CoachScreen from './coach';
import TacticsScreen from './tactics';
import CommunityMatchesScreen from './community_matches';
import CrowdScreen from './crowd';
import DebatesScreen from './debates';
import DirectorScreen from './director';
import EngagementScreen from './engagement';
import EsportsMarketsScreen from './esports_markets';
import EsportsTeamsScreen from './esports_teams';
import FogModeScreen from './fog_mode';
import GameRoyaltiesScreen from './game_royalties';
import GiftsScreen from './gifts';
import GoLiveScreen from './go_live';
import LanguageScreen from './language';
import LoungesScreen from './lounges';
import MarketPicksScreen from './market_picks';
import MatchWallScreen from './match_wall';
import MerchDropsScreen from './merch_drops';
import MicroQuestsScreen from './micro_quests';
import MyPlayScreen from './my_play';
import ParallelScreen from './parallel';
import PoolsScreen from './pools';
import PulseScreen from './pulse';
import RegionalPricingScreen from './regional_pricing';
import ReplayPartyScreen from './replay_party';
import ReputationScreen from './reputation';
import ScenariosScreen from './scenarios';
import SeasonPassScreen from './season_pass';
import SeriesScreen from './series';
import SettingsScreen from './settings';
import SportsBuddyScreen from './sports_buddy';
import SwapScreen from './swap';
import VoicePersonasScreen from './voice_personas';

export type FeatureProps = { matchId?: string };

export const FEATURES: Record<string, ComponentType<FeatureProps>> = {
  screen_academy: AcademyScreen,
  screen_academy_grants: AcademyGrantsScreen,
  screen_ai_rooms: AiRoomsScreen,
  screen_analysis_depth: AnalysisDepthScreen,
  screen_analysts: AnalystsScreen,
  screen_athlete_backing: AthleteBackingScreen,
  screen_battle_pass: BattlePassScreen,
  screen_clans: ClansScreen,
  screen_coach: CoachScreen,
  screen_tactics: TacticsScreen,
  screen_community_matches: CommunityMatchesScreen,
  screen_crowd: CrowdScreen,
  screen_debates: DebatesScreen,
  screen_director: DirectorScreen,
  screen_engagement: EngagementScreen,
  screen_esports_markets: EsportsMarketsScreen,
  screen_esports_teams: EsportsTeamsScreen,
  screen_fog_mode: FogModeScreen,
  screen_game_royalties: GameRoyaltiesScreen,
  screen_gifts: GiftsScreen,
  screen_go_live: GoLiveScreen,
  screen_language: LanguageScreen,
  screen_lounges: LoungesScreen,
  screen_market_picks: MarketPicksScreen,
  screen_match_wall: MatchWallScreen,
  screen_merch_drops: MerchDropsScreen,
  screen_micro_quests: MicroQuestsScreen,
  screen_my_play: MyPlayScreen,
  screen_parallel: ParallelScreen,
  screen_pools: PoolsScreen,
  screen_pulse: PulseScreen,
  screen_regional_pricing: RegionalPricingScreen,
  screen_replay_party: ReplayPartyScreen,
  screen_reputation: ReputationScreen,
  screen_scenarios: ScenariosScreen,
  screen_season_pass: SeasonPassScreen,
  screen_series: SeriesScreen,
  screen_settings: SettingsScreen,
  screen_sports_buddy: SportsBuddyScreen,
  screen_swap: SwapScreen,
  screen_voice_personas: VoicePersonasScreen,
};
