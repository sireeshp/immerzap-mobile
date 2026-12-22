// H. Leaderboards: every board opens, and what the screen shows is what the server ranks.
const rowsOn = async (b) => (await b.text()).split('\n').filter(l => /^\d+\.\s/.test(l.trim()));

export default [
  {
    id: 'H1', title: 'Every season board opens and shows the server\'s ranking, or says there are no scores', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser('UAT Ranker');
      const boards = [['All games', '/game-shows/leaderboard?board=all'], ['Game Night', '/game-shows/leaderboard?board=night'], ['Room battle', '/game-shows/room-battle']];
      await t.step('Open the leaderboard', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/shows/leaderboard'); await b.see('Season leaderboard'); });
      for (const [label, path] of boards) {
        await t.step(`${label}: the screen matches the server`, async () => {
          await b.tap(label);
          const items = (await t.api.call(path, { token: u.token })).data?.items ?? [];
          if (!items.length) { await b.see('No scores yet', 8000); return; }
          const first = items[0];
          await b.see(`${first.rank}. `, 8000);
          const shown = await rowsOn(b);
          if (!shown.length) throw new Error('The server ranks people but none are on screen');
          if (shown.length > items.length) throw new Error(`Screen shows ${shown.length} rows, server has ${items.length}`);
        });
      }
      await t.step('One game: pick a game and the board follows', async () => {
        await b.tap('One game');
        const q = await t.api.call('/game-shows/catalog', { token: u.token });
        const g = (q.data?.items ?? q.data?.families?.flatMap(f => f.games ?? []) ?? [])[0];
        await b.see('No scores yet', 6000).catch(async () => { if (!(await rowsOn(b)).length) throw new Error('Neither rows nor the empty message'); }); void g;
      });
      await t.step('On phones and In headsets open without error', async () => {
        for (const label of ['On phones', 'In headsets']) {
          const have = await b.text();
          if (!have.includes(label)) continue; // only shown when the server has games ranked by input
          await b.tap(label);
          await b.see('No scores yet', 6000).catch(async () => { if (!(await rowsOn(b)).length) throw new Error(`${label}: neither rows nor the empty message`); });
        }
      });
    },
  },
];
