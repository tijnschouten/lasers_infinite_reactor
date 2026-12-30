# LASERS // Infinite Reactor

**[Play in your browser](https://tijnschouten.github.io/lasers_infinite_reactor/)** · [Original game files](https://github.com/tijnschouten/lasers_infinite_reactor/tree/d768c3ff190d228f0c3cf9df6ebfeb92a8dea837) · [Nederlands](README.nl.md)

I wanted to try [Strata](https://github.com/Niko1221/Strata) with a model from [France’s Mistral AI](https://mistral.ai/news/mistral-5/) running locally on my gaming PC. With reasoning effort set to **high**, this was the first prompt I typed after installation.

> Make an incremental game with LASERS! Make it procedurally generated, addictive and extreme

That was the entire brief. I sent no follow-up prompts. The game you can play here is what came out of that first run.

[![A laser firing from the reactor at incoming targets, with the upgrade shop on the right](docs/gameplay.png)](https://tijnschouten.github.io/lasers_infinite_reactor/)

## What surprised me

I asked for lasers. The model also gave me a reason to stop firing. The beam overheats, but the combo timer keeps ticking while it cools. And if I close the tab, my turrets keep earning energy for up to two hours.

The [sector generator](game.js#L200) uses a seed stored in your save. Retry a sector and you get the same opening formation. Overclock the reactor and you get a new seed.

The whole thing fits in [three files](https://github.com/tijnschouten/lasers_infinite_reactor/commit/d768c3ff190d228f0c3cf9df6ebfeb92a8dea837). The browser draws the arena on a canvas, synthesizes the sound effects and stores progress locally. The game files are unchanged. The README, screenshot and GitHub Pages setup came afterwards.

## What I ran

| Component | My setup |
|---|---|
| Model | [Mistral 5 NemoChonk Nano](https://docs.mistral.ai/models/mistral-5-nano) |
| Quantization | [`GSQ-RCO-IQ3_S`](https://huggingface.co/ISTA-DASLab/NemoChonk-Nano-95B-A7B-Preview-GSQ-RCO-GGUF) |
| Reasoning effort | High |
| GPU | NVIDIA GeForce RTX 3090 |
| CPU | AMD Ryzen 5 5600 |
| RAM | 64 GB |

## How to play

Destroy every target before it reaches the reactor. Hold and drag to aim, or hold **Space** to track the nearest target. Release to cool the beam. **P** pauses the game and **M** toggles sound.

You start with 30 J. Spend 25 J on **Beam Output** for a stronger first shot. At sector 5, **Overclock** lets you start over with a permanent damage bonus.

To play offline, download the repository, unzip it and open `index.html` in your browser. The game runs without Strata or a model.
