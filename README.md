# Väv

![Väv](build/screenshot.png)

En lugn, oändlig canvas för AI-agenter, för Windows och Linux (och macOS). Kör Claude Code, Codex, Gemini, Copilot, Ollama och gratismodeller sida vid sida, koppla ihop dem i flöden och låt den inbyggda assistenten bygga om arbetsytan åt dig.

## Funktioner

- **Canvas** – chattar, anteckningar, live-kort, webbsidor, text och ramar som kort. Panorera, zooma, ändra storlek, öppna vad som helst i egen flik.
- **Chattar = agenter** – varje chatt har egen AI, modell, behörighet och instruktioner. Status (*Jobbar 0:12 / Klar · 1m 11s*), aviseringar, `@`-taggar och `/`-färdigheter.
- **Projekt** – en mapp i valvet. Koppla en mapp på datorn så jobbar CLI-agenterna där. "Öppna i VS Code" och "Öppna som terminal" (fortsätter Claude-sessionen).
- **Flöden** – dra pilar mellan kort. *Start*-kort skickar en prompt till alla pilar, pilar kan vara *Skicka direkt*, *Vänta på alla* eller ha en *regel*, och *Välj-kort* låter dig plocka ett alternativ innan det går vidare. Mall: tre skribenter → råd → välj.
- **Fokus** – markera chattar och klicka *Fokus*. Layouter: Rutnät, Scen, Remsa, Vägg.
- **Översikt** – fastnålad första flik med alla agenter och deras senaste svar.
- **Skins** – designtokens som byter allt. 11 inbyggda (Standard, Grafit, Nord, Dracula, Tokyonatt, Mocka …), egna accentfärger, och assistenten kan skapa nya: *"gör hela arbetsytan grå med Apple-känsla"*.
- **Live-kort** – små HTML-appar som assistenten bygger, med sparad data (`vav.load()` / `vav.save()`).
- **Ctrl+K** – sök i canvasar, chattar (även innehåll), anteckningar och kommandon.
- **Inställningar** – Allmänt, Prestanda (minne/CPU live), Leverantörer, Färdigheter, Assistent, Kortkommandon, Utseende, Anpassa (tillägg och skins).
- **Delad vy & fönster** – dra en flik åt höger, eller högerklicka → *Öppna i nytt fönster* (t.ex. en fokusvy på andra skärmen). Webbsidor kan vara flikar.
- **Markera och fråga** – klicka på ett element på en (localhost-)sida i ett webbkort, skriv vad som ska ändras; agenten får elementets selektor och en skärmbild.
- **Ångra en tur (↶)** – varje tur tar en ögonblicksbild (skugg-git), ett klick lägger tillbaka alla filer agenten ändrade.
- **Egen kopia** – kör en chatt i en egen git-gren/worktree och *Ta in* ändringarna när du är nöjd.
- **Terminal** – öppna en chatt som terminal (samma Claude-session) eller lägg en terminal på canvasen.
- **Skicka senare** – högerklicka på skicka-knappen (bra när du nått gränsen).
- **Remote** – QR-kod, styr chattarna från mobilen över ditt eget wifi (skyddat med kod, ingen server).
- **Bakgrunder & mysigt fokus** – animerade bakgrunder, egna bilder/videor, Ctrl+Shift+F för bara chattarna, F11 helskärm.
- **Rösttyping** – lokalt med Whisper, ljudet lämnar aldrig datorn.
- **Anteckningar** – `[[länkar]]`, klickbara uppgifter, tabeller och `#taggar`.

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
Väv/
  Mitt projekt/
    Start.canvas          ← JSON Canvas (öppnas även i Obsidian)
    Fokus.focus
    chats/Assistent.chat
    notes/Välkommen.md
    cards/Att göra.html   (+ .data.json)
  skins/                  ← egna skins (JSON)
  skills/                 ← färdigheter (.md), används med /
  .vav/                ← appens tillstånd, papperskorg, assistentens filer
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

## Autostart och autouppdatering

- **Autostart:** Inställningar → Allmänt → Start och körning. Windows använder inloggningslistan, Linux `~/.config/autostart/vav.desktop`. Väv kan starta dold i systemfältet och fortsätta köra när fönstret stängs.
- **Autouppdatering:** Väv kollar GitHub Releases för `Lillkillen46/vav` var tredje timme och hämtar bara appkoden (`vav-app-<version>.zip`, några MB). Den nya versionen används nästa gång Väv startar. `Väv.exe` ändras aldrig, så Smart App Control påverkas inte. Startar en ny version inte, så går Väv automatiskt tillbaka till den förra.

### Släppa en ny version

```bash
npm run release        # höjer versionen (0.3.1 → 0.3.2), committar och pushar
```

När versionsnumret på `main` ändras bygger GitHub Actions (`.github/workflows/release.yml`) `vav-app-*.zip`, Windows-zip och AppImage och lägger dem på en ny release. Alla som kör Väv får uppdateringen automatiskt.

Lägger du till ett nytt npm-paket som körs i appen, höj `vavMinShell` i `package.json` till den nya versionen – då får användarna en länk till att ladda ner hela appen i stället för bara koden.

## Licens

MIT
