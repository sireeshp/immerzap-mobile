/** Game shows inside the match dialog: the list, one game, a room, the maker, the boards. The route says which. */
import { useContext } from 'react';
import { SheetContext } from '@/components/sheetContext';
import Shows from '../../app/shows/index';
import ShowGame from '../../app/shows/[gameId]';
import ShowRoom from '../../app/shows/room/[code]';
import Create from '../../app/shows/create';
import Mine from '../../app/shows/mine';
import Community from '../../app/shows/community';
import Results from '../../app/shows/results';
import Stats from '../../app/shows/stats';
import Leaderboard from '../../app/shows/leaderboard';
import Daily from '../../app/shows/daily';

export default function ShowsSheet() {
  const route = useContext(SheetContext)?.params.route ?? '/shows';
  const sub = /^\/shows\/(room\/)?([^/?]+)?/.exec(route);
  if (sub?.[1]) return <ShowRoom />;
  switch (sub?.[2]) {
    case undefined: return <Shows />;
    case 'create': return <Create />;
    case 'mine': return <Mine />;
    case 'community': return <Community />;
    case 'results': return <Results />;
    case 'stats': return <Stats />;
    case 'leaderboard': return <Leaderboard />;
    case 'daily': return <Daily />;
    default: return <ShowGame />;
  }
}
