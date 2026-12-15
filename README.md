<p align="center">
  <a href="https://aiwithamman.github.io/rarebit/"><img src="assets/banner.svg" alt="Rarebit. A rabbit in a mining helmet digs from the grass to the center of the Earth." width="100%"></a>
</p>

<h3 align="center">Give a right answer nobody else would think of</h3>

<p align="center">
  Seven questions a day, 25 seconds each.<br>
  Obvious answers scratch the grass. Rare ones dig to the center of the Earth.
</p>

<p align="center">
  <a href="https://aiwithamman.github.io/rarebit/"><img src="assets/play.svg" alt="Play Rarebit" width="240"></a>
</p>

<p align="center">Free, in your browser, on a computer or a phone. No account needed.</p>

<br>

<p align="center">
  <img src="assets/screens.svg" alt="Rarebit on a computer and on two phones" width="100%">
</p>

## The rarer it is, the deeper you dig

Say the question is **"Name a fruit."** All six of these are right, but they don't dig the same hole:

<p align="center">
  <img src="assets/tiers.svg" alt="Apple is Grass, 10 points. Mango is Topsoil, 25. Papaya is Clay, 45. Durian is Bedrock, 65. Tamarind is Fossil, 85. Cloudberry is a Rarebit, 100." width="100%">
</p>

Seven Rarebits in one day takes you all the way down: 6,371 km.

- **Wrong guesses only cost time.** Close misspellings get a "did you mean?"
- **One daily hole.** Everyone gets the same seven questions.
- **Practice** as much as you like. It doesn't touch your streak.
- **Your burrow** keeps every Rarebit you've ever found.
- **Leaderboard and crews.** Race everyone, or start a private board and share the code with friends.

## Run it yourself

There's nothing to install or build.

```bash
git clone https://github.com/AiWithAmman/rarebit.git
cd rarebit
python -m http.server 8000
```

Then open http://localhost:8000.

| File | What's in it |
| --- | --- |
| `js/data.js` | 116 questions and their ranked answers |
| `js/engine.js` | Daily puzzle, answer checking, saving |
| `js/scene.js` | The tunnel and the rabbit, drawn on canvas |
| `js/extras.js` | Sound, player names, leaderboard |
| `js/main.js` | Screens and game flow |

Plain HTML, CSS and JavaScript. The leaderboard runs on Supabase.

## Privacy

Your answers and streak stay in your browser. If you join the leaderboard, it stores a name the game picks for you, a scrambled ID, your crew code and your daily scores. You can leave and delete all of it from inside the game.

## Credits

Rarity is an estimate, not a live count of players. It blends:

- [Banks & Connell (2022)](https://osf.io/jgcu6/) category production norms, CC BY 4.0, combined with the sources below and turned into tiers
- Battig & Montague (1969) category norms, via the WordPools R package by Michael Friendly
- English Wikipedia page views, December 2026
- The wordfreq Python package

Fonts are Bagel Fat One and Onest, both under the [SIL Open Font License](css/FONT-LICENSES.txt).
