# The Traitors • Phone party game

An original social deduction game for 4–15 players and one moderator. A full
game needs 16 screens, including the host’s device. The host can see every
role, hand and vote, so keep that screen private.

## Host a game online

1. Open the deployed HTTPS site, enter your name and tap **Host a game**.
2. Tap **Share room link** or **Copy link** to invite the group. Nearby players
   can scan the code under **Show invite QR**.
3. Each player opens the link, enters their name and taps **Join room**.
   They can also open the site and select **Join code** to enter the six-digit
   room code. Installation is optional. A localhost link only works on the
   device running the site.
4. Use **+** and **−** to choose the number of traitors. The remaining players
   are civilians. Tap **Shuffle & deal** to assign roles at random.
5. Keep the host tab open and the device awake. **Exit** saves the room so
   the host can select **Resume host room** later. **End room** deletes
   the saved room and expires its invitation. The old link still opens the
   app, but players can no longer join that room. Each new room has a new link.

Share the link and code only with your group. Online invitations and
reconnections need internet access. The app uses the public PeerJS signaling
service and Google STUN to establish direct WebRTC connections. These services
may receive connection metadata. Some mobile networks block direct connections.
Since the app has no TURN relay, try a shared Wi-Fi network or hotspot in that case.

## Play offline

1. Before going offline, save the HTTPS app on every device or transfer
   `Moonfort.html` to each player using Quick Share or another offline method.
   Open the file in a browser. Some file viewers block JavaScript. If local
   files do not work on a device, use the previously saved web app.
2. Connect all devices to the same Wi-Fi network or hotspot. Mobile data is
   optional. The host phone can provide the hotspot if it allows local connections.
3. The host enters a name and selects **Host a game**, then **Pair offline**.
   The player enters a name and selects **Pair offline**.
4. The player scans the host’s QR code inside the app. The host taps
   **Scan player reply** and scans the code on the player’s screen.
   Use the in-app scanner for both steps. If camera access is unavailable,
   take a photo of the other device’s QR code and select the photo in the app.
5. Repeat both scans for each player. Choose the traitor count and tap
   **Shuffle & deal**. Keep the host tab in the foreground and the phone awake.
   No APK, terminal, Python installation or separate server is required.

## How to play

- Tap **Peek at my role** in private, then hide it again. Traitors can see
  their teammates. The moderator does not vote.
- Each player starts with three cards. Turn order changes randomly each round.
  Draw a fourth card, then select one of the four. **Play card** applies its
  effect. **Discard** places it face down in the discard pile. Keep the other
  three cards. The discard pile is reshuffled when the deck runs out.
- Public events take effect immediately and stay in the log. Give everyone
  time to read the event before tapping **Continue & draw**. Open **How to play**
  for a list of card effects.
- At Council, discuss your suspicions and vote secretly. The player with the
  most votes is eliminated and their role is revealed. At night, traitors
  secretly vote for a civilian to attack. A Ward can block the attack.
  A tie in either vote means nobody is eliminated. Eliminated players can watch.
- Civilians win by banking four coins per starting player or eliminating every
  traitor. Traitors win when they equal or outnumber the remaining civilians.
  **Play again** keeps everyone’s seat.

## Troubleshooting

- Rejoin using the same browser and the same site or local file path. Switching
  browsers, clearing storage or using private browsing can prevent seat recovery.
  After a reload, the host can select **Resume host room**. The invite becomes
  active again when the host connects. Players can reuse the link. During a game,
  the host can also open **Reconnect a player**.
- The host can take a missing player’s turn or select **Close voting early** to
  count the votes already received. Creating a new room replaces the saved room.
- If a QR code is hard to read, increase screen brightness and fit the entire
  code in the camera frame. If pairing fails, cancel on both devices and try
  again with a fresh code. Check VPN settings, network isolation, local network
  permissions, WebRTC restrictions and the hotspot’s device limit. The number
  of simultaneous connections depends on the phones and network.

## Deploy on Netlify or Vercel

Connect the Git repository, use the project root as the base directory,
run `npm run build` and publish `public/`. The repository includes
`netlify.toml` and `vercel.json`. For a manual static deployment, upload the
contents of `public/` or extract `Moonfort-PWA.zip` and upload its contents.

## Source files

Edit files in `src/`. Each screen has separate HTML, CSS and TypeScript files.
For example, the hand uses `hand/hand.html`, `hand/hand.css` and `hand/hand.ts`.

| Location in src | Purpose |
| --- | --- |
| `home/` | Main menu, name entry, room code and instructions |
| `pairing/` | QR scanner and invitations |
| `lobby/` | Role counts and dealing controls |
| `hand/` | Cards and target selection |
| `table/` | Vault, votes, events, results and player list |
| `index.html`, `style.css`, `main.ts` | Application entry points |
| `game.ts`, `network.ts`, `sw.ts` | Game rules, connections and offline caching |

The build uses `src/home/logo.svg` for the home screen, game header and PWA
icons. The project retains the Moonfort filenames for existing saves and
offline sharing.

In HTML templates, `data-show` controls visibility, `data-action` identifies
a click handler, `data-bind` supplies React props and `slot` inserts dynamic
content. The matching TypeScript file defines these bindings. `ui.ts` converts
templates into React elements.

## Build and test

The app uses React Native Web and React DOM. To rebuild, use Node.js 22.18+
and npm.

```sh
npm ci
npm run build
npm test
```

Keep `public/index.html` with its supporting files. The build compiles
TypeScript into `public/app.js` and generates the standalone `Moonfort.html`
for offline sharing. Rebuilding overwrites generated files.

Set `CHROME` to your Chromium executable and run `node tests/browser.mjs`.
Set `SEATS=15` to test a full room or `BASE` to test a locally hosted site.
Use `ONLINE=1` with internet access to test PeerJS signaling. The offline
pairing test uses QR screenshots to simulate camera input.

Run `node --experimental-strip-types tests/table.mjs` to test events,
Torch target selection, voting and the lobby reset.
