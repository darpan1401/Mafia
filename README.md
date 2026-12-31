# Mafia • Social deduction party game

A private role game for 4–15 players and one host. The host is a moderator,
not a player. The host can view every role and private choice, set the Mafia
count and timers, start games, and end discussion or voting. Keep the host
screen private.

Every game assigns roles at random. There is at least one Mafia member, one
Healer, one Police officer and one civilian. The host chooses the Mafia count.
All other player seats become civilians.

## Join and host

1. Deploy the app to HTTPS on Netlify or Vercel. The build command is
   `npm run build` and the publish directory is `public`.
2. Open the site and tap **Host a game**. Keep the tab or installed app open.
   The app reconnects to its room if the host reloads or returns after sharing
   the invitation.
3. Tap **Share room link** or **Copy link** and send that invitation to players.
   Each player opens it, enters a name and taps **Join room**. Players can also
   enter the six-digit room code from **Join code**.
4. Adjust the Mafia count with **+** and **−**. Set discussion and voting
   lengths. The remaining players are assigned as civilians. One Healer and
   one Police officer are added automatically.
5. Tap **Start game**. Roles are randomly assigned for every new game.
   The host can end a discussion or vote early. The vote closes automatically
   when everyone has voted or the timer expires. **End room** closes the
   invitation and removes the saved room.

## Play

1. A room needs at least 4 and at most 15 players. Every player opens
   **Check my role** privately to see their randomly assigned role.
2. The host starts the game and Night begins immediately. A siren and a
   five-second wolf howl play while every connected screen gently pulses. The
   night action lasts exactly 10 seconds.
3. Living Mafia members tap a target from the player list. Their target ticks
   update live for the Mafia team and the moderator. All living Mafia must
   tick the same target within 10 seconds. If anyone misses or chooses a
   different target, everyone survives that night.
4. During the same 10 seconds, the Healer can protect one living player and
   the Police can inspect one other player. The Police learns privately if
   that player is Mafia. A successful heal prevents the attack.
5. When Night ends, a short attack sound plays if someone was killed and all
   screens show a red sweep. The eliminated player's screen stays red and
   read-only. Discussion begins after the night result.
6. The host-selected discussion timer can be ended early. During voting, each
   living player votes once and everyone sees live totals. Voting closes when
   all living players vote, its timer expires, or the host closes it. The
   player with the most votes is eliminated and their role is revealed. A tie
   means nobody is eliminated.
7. The town wins after all Mafia are eliminated. The Mafia win when all
   non-Mafia players are eliminated. **Play again** assigns fresh random roles
   to the same seats.

Sounds begin after a player has interacted with the app. Players can mute or
restore sound from the game header. The sound files are included in the app
for offline play.

## Phone installation

On Android, open the HTTPS site in Chrome and choose **Install app** or
**Add to Home screen** from Chrome's menu. On iPhone or iPad, open the site in
Safari, tap **Share**, then **Add to Home Screen**. Launch it from the new
icon for its standalone, full-screen app window. The app also has an in-game
**Full screen** control where the browser supports it. It adapts to portrait,
landscape, tablet and desktop layouts.

## Offline rooms

Save the HTTPS app on every device before going offline, or send the generated
`Mafia.html` file to each player with Quick Share. Connect the phones to the
same Wi-Fi network or hotspot. The host chooses **Host a game** and
**Pair offline**. Each player also chooses **Pair offline**. Scan the host's
code on the player phone, then scan the player's reply on the host. Repeat for
each player. Local file previews can block camera or script access. Use the
HTTPS app when local files do not work.

## Connection and room recovery

Online invitations use the public PeerJS signaling service and Google STUN.
Game state stays on the host device and each phone connects directly to the
host. These services can receive connection metadata. The app has no TURN
relay, so some networks may require players to use the same Wi-Fi or hotspot.
The host device needs to stay online and its app must remain available during
the game.

A player can reconnect from the same browser and site. The host room resumes
automatically after reload in the same browser tab. The host can also select
**Resume host room**. Using **End room** closes the invitation. A new room
gets a new link.

## Source and build

Screen markup, styling and TypeScript live together in `src/home/`,
`src/lobby/`, `src/pairing/` and `src/table/`. The game rules are in
`src/game.ts`, connection and recovery logic in `src/network.ts`, and audio
cues in `src/audio/`. The Mafia logo and app icon are in `src/home/logo.svg`
and `src/icon.svg`.

Use Node.js 22.18+.

```sh
npm ci
npm run build
npm test
```

The build creates the deployable app in `public/` and the optional
standalone `Mafia.html` file. Netlify and Vercel deployment settings are
already included.

Browser checks use local Chrome. Run `node tests/browser.mjs` for the room,
role, sound, night, vote and red elimination flows. `SEATS=15` tests a full
room and `ONLINE=1` checks an online invitation. Run
`node --experimental-strip-types tests/pwa.mjs` against a local server to
check PWA installation, offline launch and responsive layouts.
