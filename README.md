# Kanvas

![Kanvas](build/screenshot.png)

En lugn, oändlig canvas för AI-agenter, för Windows och Linux (och macOS). Kör Claude Code, Codex, Gemini, Copilot, Ollama och gratismodeller sida vid sida, koppla ihop dem i flöden och låt den inbyggda assistenten bygga om arbetsytan åt dig.

## Funktioner

- **Canvas** – chattar, anteckningar, live-kort, webbsidor, text och ramar som kort. Panorera, zooma, ändra storlek, öppna vad som helst i egen flik.
- **Chattar = agenter** – varje chatt har egen AI, modell, behörighet och instruktioner. Status (*Jobbar 0:12 / Klar · 1m 11s*), aviseringar, `@`-taggar och `/`-färdigheter.
- **Projekt** – en mapp i valvet. Koppla en mapp på datorn så jobbar CLI-agenterna där. "Öppna i VS Code" och "Öppna som terminal" (fortsätter Claude-sessionen).
- **Flöden** – dra pilar mellan kort. *Start*-kort skickar en prompt till alla pilar, pilar kan vara *Skicka direkt*, *Vänta på alla* eller ha en *regel*, och *Välj-kort* låter dig plocka ett alternativ innan det går vidare. Mall: tre skribenter → råd → välj.
- **Fokus** – markera chattar och klicka *Fokus*. Layouter: Rutnät, Scen, Remsa, Vägg.
- **Översikt** – fastnålad första flik med alla agenter och deras senaste svar.
- **Skins** – designtokens som byter allt. 11 inbyggda (Standard, Grafit, Nord, Dracula, Tokyonatt, Mocka …), egna accentfärger, och assistenten kan skapa nya: *"gör hela arbetsytan grå med Apple-känsla"*.
- **Live-kort** – små HTML-appar som assistenten bygger, med sparad data (`kanvas.load()` / `kanvas.save()`).
- **Ctrl+K** – sök i canvasar, chattar (även innehåll), anteckningar och kommandon.
- **Inställningar** – Allmänt, Prestanda (minne/CPU live), Leverantörer, Färdigheter, Assistent, Kortkommandon, Utseende, Anpassa (tillägg och skins).

## AI-källor

| Typ | Källor |
| --- | --- |
| Dina prenumerationer (CLI) | Claude Code, Codex CLI, Gemini CLI, GitHub Copilot CLI, Cursor Agent, Qwen Code, OpenCode |
| Gratis utan inloggning | Pollinations, LLM7 |
| Lokalt | Ollama |
| Gratis nyckel | OpenRouter (`:free`-modeller), Groq, Google AI Studio |
| Egna | Valfritt OpenAI-kompatibelt API, valfritt CLI-kommando |

CLI-agenterna använder din egen inloggning. Logga in en gång i terminalen (`claude`, `codex login`, `gemini` …). Inget går via någon server; nycklar sparas krypterat lokalt.

## Valvet (allt är vanliga filer)

```
Kanvas/
  Mitt projekt/
    Start.canvas          ← JSON Canvas (öppnas även i Obsidian)
    Fokus.focus
    chats/Assistent.chat
    notes/Välkommen.md
    cards/Att göra.html   (+ .data.json)
  skins/                  ← egna skins (JSON)
  skills/                 ← färdigheter (.md), används med /
  .kanvas/                ← appens tillstånd, papperskorg, assistentens filer
```

## Kom igång

```bash
npm install
npm run dev          # utveckling (Vite + Electron)
npm start            # bygg och kör
npm test             # tester
npm run dist:win     # Windows-installerare + portable i release/
npm run dist:linux   # AppImage + .deb i release/
```

På CachyOS/Arch: kör AppImage direkt, eller `npm start`.

## Licens

MIT
