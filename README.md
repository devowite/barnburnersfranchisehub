# Barnburners Franchise Hub

A companion app for **Barnburners** franchise mode. It reads your franchise save and turns it into a full front office: news, stats, analysis, trading cards and more. It only ever reads your saves and never changes your game files.

## Features
- **Home and lineup:** next-game previews with win odds, lines and chemistry, special teams, injury markers
- **League:** standings, leaders, races, playoff simulator, rivalries, analytics, full stats table
- **Deserve to Win meter:** who earned each win by shot quality, not the score
- **Player pages:** career arc, stats split by club, game log, contracts, trades, earnings, injuries, awards, Hall of Fame badges
- **Front office:** cap table, 4-season cap planner, contract talks as a phone-style chat with the agent
- **Free agency:** market prices, who's bidding, offers as a chat with the agent, watchlist
- **Trades:** CPU offers with analysis and counter-offer ideas, league trade history with verdicts, trade finder
- **History:** club records, past seasons, awards, alumni, Hall of Fame voting
- **BNN (Barnburner News Network):** weekly news, power rankings, three stars, contract sagas
- **Trading cards:** earn coins, open packs, seven card levels, team sets
- **Share cards** ready to paste into Discord

## Install (Windows)
1. Download the latest **Barnburners-Franchise-Hub-Setup-x.y.z.exe** from [Releases](../../releases).
2. Run it. Windows may say "Windows protected your PC" because the app isn't signed: click **More info**, then **Run anyway**. No admin rights needed.
3. Open the hub. If it doesn't find your saves on its own, click **Choose folder** and pick your Barnburners save folder (for example `%APPDATA%\Barnburners Full Game`).
4. Play. The hub updates every time the game saves.

The hub's own history is kept in `Documents\Barnburners Franchise Hub` (you can move it in Settings).

### Updating
Close the hub (including from the system tray), then run the new Setup. It installs over the old version and keeps your history, cards and settings.

## Repository layout
- `app/`: the Windows desktop app (Electron)
  - `src/main.js`: window, tray icon, settings
  - `src/watcher.js`: watches `franchise_slot_N.save` and `lineups.cfg` (read-only)
  - `src/store.js`: history files and backups
  - `src/ui/`: the hub itself (`app.js`, `index.html`)
  - `build/installer.nsi`: the installer script
- `web/`: the browser version (open `index.html` and load a save)

## Building
```
cd app
npm install
npm start                                  # run it
npx electron-builder --win dir --x64       # package (then build/installer.nsi with NSIS for the Setup file)
```

## Credits
- Save decompression: [fzstd](https://github.com/101arrowz/fzstd) (MIT)
- Fonts: Sofia Sans and Sofia Sans Extra Condensed (SIL Open Font License)

Not affiliated with the developers of Barnburners. BNN quotes are invented.
