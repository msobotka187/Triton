# Triton

**Learn to read sheet music on your own piano.** Triton shows you a note, you play it, and it hears whether you got it right.

![A song in dark mode, with its sheet music above an on-screen piano](docs/trainer.png)

- **Hears your real piano** through the microphone, even one a little out of tune, once calibrated
- **30 melodies**, from *Twinkle, Twinkle* to *Für Elise*, in up to 30 major and minor keys
- **Only pitch counts.** Take your time: rhythm is shown, and judged only if you choose *Perform*
- **Three ways to practise:** it waits for the right note, follows you freely, or keeps the tempo and rates you
- **No piano around?** Play the one on the screen, or hide it for a real test
- **Private.** Nothing you play goes to the internet

![The song menu in light mode, with the first notes of each song](docs/menu.png)

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/msobotka187/Triton.git
cd Triton
npm install
npm run dev
```

Open http://localhost:5173, pick a song and press **Use my piano**.

**On a tablet:** join the same Wi-Fi, run `npm run dev:https` and open the `Network` address it prints. The browser warns about the certificate once; continue.

## More

[How to use it](docs/guide.md) · [Development](docs/development.md) · [Credits](docs/credits.md)

[MIT License](LICENSE). Piano samples: Salamander Grand Piano by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
