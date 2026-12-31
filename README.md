# The Traitors • Phone party game

4–15 players + 1 alag moderator. 15 players ke liye host ko mila kar 16 screens chahiye. Host sabke roles, hands aur votes dekh sakta hai. Uski screen private rakho. Ye original social deduction game hai.

## Netlify ya Vercel par room link

1. Static upload ke liye `Moonfort-PWA.zip` extract karo aur poora extracted folder deploy karo. Source project se deploy karne ke liye build command `npm run build` aur output folder `public` hai. Netlify aur Vercel config project mein hain. Public deployment abhi nahi ki gayi hai.
2. Host apni deployed HTTPS site khole, naam daale aur **Host a game** dabaye. Room link automatically ready hota hai. **Share room link** ya **Copy link** se group ko bhejo. **Show invite QR** bhi available hai.
3. Player link khole, naam daale aur **Join room** dabaye. Install, file download aur code type karna zaroori nahi. Manual **Join code** option bhi hai. Localhost ka URL doosre phone par kaam nahi karega.
4. Host ki tab active rakho. Host **Exit** kare toh saved room ko **Resume host room** se wapas khol sakta hai. **End room** se room aur uski saved copy close ho jaate hain. Purana link app kholega lekin room join nahi hoga. Naya room banane par naya link milega.
5. WebRTC se data direct host aur players ke beech jaata hai. Invite aur reconnect ke liye internet aur public PeerJS signaling service chahiye. Online pairing mein Google STUN use hota hai. In services ko connection metadata mil sakta hai. TURN relay nahi hai, isliye kuch mobile networks par same Wi-Fi ya hotspot ki zarurat pad sakti hai. Link aur code sirf apne group mein share karo.

## Bina internet ke

1. ZIP extract karo. **Moonfort.html** sab phones ko Quick Share ya kisi offline file transfer se bhejo. Browser mein open karo. File preview mein JavaScript block ho sakta hai. Agar local file nahi chalti to neeche wala HTTPS PWA pehle se save karna hoga.
2. Ek hotspot ya Wi-Fi par sabko connect karo. Mobile data zaroori nahi. Host ka phone hotspot bhi ho sakta hai agar uska browser local connection allow kare.
3. Host apna naam daale, **Host a game → Pair offline**. Player apna naam daale, **Pair offline**.
4. Player app ke andar host ka QR scan kare. Player ke phone par reply QR aayega. Host **Scan player reply** dabaye aur woh QR scan kare. Normal camera QR link opener kaam nahi karega. Camera permission nahi mile to doosre phone ke QR ki photo lekar app mein choose karo.
5. Har player ke liye nayi pairing karo. Host +/− se traitors set kare, baaki civilians automatically. **Shuffle & deal** dabao. Roles randomly assign hote hain.
6. Host tab foreground mein aur phone awake rakho. Pairing ke baad host par koi server process, APK, Python ya terminal nahi chahiye.

## Khelne ka tareeka

- **Peek at my role** tap karo aur wapas hide kar do. Traitors ek doosre ko dekh sakte hain. Host game mein vote nahi deta.
- Har round random turn order. Sabko 3 cards. Draw karo, phir ek card tap karo. **Play card** se effect chalega, **Discard** se card chupchaap discard pile mein jayega. Dono mein baaki 3 haath mein rahenge. Deck khatam toh discards reshuffle honge.
- Public event turant apply hota hai aur log mein rehta hai. Sab padh lein phir **Continue & draw**. Cards aur events ki details screen par hain. How to play mein saare card effects hain.
- Council mein discussion ke baad alive players secret vote karte hain. Sabse zyada votes par ek player out aur role reveal. Tie par koi out nahi. Night mein traitors civilian target choose karte hain. Ward attack rok sakta hai. Out players spectators hain.
- Civilians vault mein starting player count × 4 coins bank karke ya sab traitors ko out karke jeetenge. Traitors ki ginti living civilians ke barabar pahunchi toh traitors jeetenge. Play again se seats saved rehti hain.

## Connection issues

- Same browser, same file path ya same site se rejoin karo. Host reload par **Resume host room**. Host online ho toh invite automatically activate hoga. Players same link se rejoin karein. Running game mein **Reconnect a player** kholo. Private browsing, browser switch aur storage clear avoid karo.
- Host missing player ka turn chala sakta hai aur **Close voting early** se received votes par result le sakta hai. Host ka saved room naya room banane par replace hota hai.
- Camera unclear ho toh brightness badhao aur poora QR frame mein rakho. Scan fail ho toh dono sides cancel karke fresh QR banao. VPN, client isolation, WebRTC restrictions, local network permissions ya Android hotspot device limit connection rok sakte hain. Dusra Wi-Fi try karo. 15 players ka actual support hotspot aur phone capacity par depend karega.

## Source files

Home aur game header ka logo `src/home/logo.svg` mein hai. Build isi se PWA icons banata hai. Existing game saves aur offline sharing support ke liye file names Moonfort hi rakhe hain.

Editing ke liye `src/` use karo. Har screen ki layout, styling aur logic usi folder mein alag files mein hain. Example ke liye `src/hand/hand.html`, `src/hand/hand.css` aur `src/hand/hand.ts` dekho.

- `home/` mein main menu, name, code aur instructions hain.
- `pairing/` mein QR scanner aur invite hain.
- `lobby/` mein role counts aur deal controls hain.
- `hand/` mein cards aur target selection hain.
- `table/` mein vault, voting, events, results aur player list hain.
- `index.html`, `style.css` aur `main.ts` app ke entry points hain. `game.ts` rules handle karta hai, `network.ts` connections aur `sw.ts` offline cache.
- HTML templates mein `data-show` visibility, `data-action` button click, `data-bind` React props aur `slot` dynamic content ke liye hai. Inke names matching TypeScript file mein milenge. `ui.ts` templates ko React elements mein convert karta hai.

Build ke baad `public/index.html` ko uske folder mein hi rakho. Browser ke liye TypeScript compile hokar `public/app.js` banti hai. `Moonfort.html` sirf optional single-file offline sharing ke liye generate hoti hai. Generated files manually edit karne par next build changes overwrite kar dega.

## Developer notes

React Native Web + React DOM. Node 22.18+ with npm for rebuilding only. Run `npm ci`, `npm run build`, `npm test`. Build outputs are public/ and Moonfort.html. For browser tests set CHROME to the local Chromium executable and run `node tests/browser.mjs`. SEATS=15 exercises a full room. BASE can point at the static site on localhost. ONLINE=1 tests PeerJS signaling with internet. Camera input is simulated using generated QR screenshots.

Run `node --experimental-strip-types tests/table.mjs` for the event, Torch target, voting and reset browser test.
