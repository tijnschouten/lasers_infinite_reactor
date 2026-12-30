# LASERS // Infinite Reactor

**[Speel in je browser](https://tijnschouten.github.io/lasers_infinite_reactor/)** · [Originele spelbestanden](https://github.com/tijnschouten/lasers_infinite_reactor/tree/d768c3ff190d228f0c3cf9df6ebfeb92a8dea837) · [English](README.md)

Ik wilde [Strata](https://github.com/Niko1221/Strata) eens uitproberen met een model van het [Franse Mistral AI](https://mistral.ai/news/mistral-5/), lokaal op mijn game-pc. Reasoning effort stond op **high**. Dit was letterlijk de eerste prompt die ik na installatie intypte.

> Make an incremental game with LASERS! Make it procedurally generated, addictive and extreme

Dat was alles. Ik heb geen vervolgprompts gegeven. De game die je hier kunt spelen is wat er bij die eerste poging uitkwam.

[![De reactor vuurt in sector 6 op inkomende doelen. Rechts staan de upgrades.](docs/gameplay.png)](https://tijnschouten.github.io/lasers_infinite_reactor/)

## Wat me verraste

Ik vroeg om lasers. Het model bedacht er ook een reden bij om af en toe te stoppen met schieten. Je laser raakt oververhit, maar terwijl hij afkoelt tikt de tijd voor je combo door. En als je het tabblad sluit, verdienen je geschutstorens nog tot twee uur lang energie voor je.

De [code die de sectoren genereert](game.js#L200) bewaart een startwaarde in je opgeslagen spel. Probeer je een sector opnieuw, dan beginnen de vijanden in dezelfde opstelling. Kies je voor **Overclock**, dan krijg je een nieuwe startwaarde.

Het hele spel past in [drie bestanden](https://github.com/tijnschouten/lasers_infinite_reactor/commit/d768c3ff190d228f0c3cf9df6ebfeb92a8dea837). De browser tekent het speelveld, maakt de geluidseffecten en slaat je voortgang lokaal op. De spelbestanden zijn ongewijzigd. De README, de screenshot en de publicatie via GitHub Pages kwamen er achteraf bij.

## Mijn opstelling

| Onderdeel | Configuratie |
|---|---|
| Model | [Mistral 5 NemoChonk Nano](https://docs.mistral.ai/models/mistral-5-nano) |
| Kwantisatie | [`GSQ-RCO-IQ3_S`](https://huggingface.co/ISTA-DASLab/NemoChonk-Nano-95B-A7B-Preview-GSQ-RCO-GGUF) |
| Reasoning effort | High |
| Videokaart | NVIDIA GeForce RTX 3090 |
| Processor | AMD Ryzen 5 5600 |
| Werkgeheugen | 64 GB |

## Zo speel je

Vernietig alle doelen voordat ze de reactor bereiken. Houd ingedrukt en sleep om te richten, of houd de **spatiebalk** ingedrukt om automatisch op het dichtstbijzijnde doel te schieten. Laat los om af te koelen. Met **P** pauzeer je het spel en met **M** zet je het geluid aan of uit.

Je begint met 30 J. Voor 25 J kun je meteen **Beam Output** kopen om je laser sterker te maken. Vanaf sector 5 kun je met **Overclock** opnieuw beginnen met een permanente schadebonus.

Wil je offline spelen? Download de repository als zipbestand, pak het uit en open `index.html` in je browser. Je hebt hiervoor geen Strata of AI-model nodig.
