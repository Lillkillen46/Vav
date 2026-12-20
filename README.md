# Väv

![Väv](build/screenshot.png)

En lugn, oändlig canvas för AI-agenter, för Windows och Linux (och macOS). Kör Claude Code, Codex, Gemini, Copilot, Ollama och gratismodeller sida vid sida, koppla ihop dem i flöden och låt den inbyggda assistenten bygga om arbetsytan åt dig.

## Ladda ner

Senaste versionen finns alltid under **[Releases → Latest](https://github.com/Lillkillen46/Vav/releases/latest)**.

| System | Fil |
| --- | --- |
| Linux (x86_64) | `Vav-<version>-x86_64.AppImage` |
| Windows (x64) | `Vav-<version>-x64.zip` |

(`vav-app-<version>.zip` är bara appkoden som autouppdateringen använder – den behöver du inte ladda ner.)

### Linux – AppImage

**Allt i ett kommando** (laddar ner och lägger Väv i programmenyn med ikon – ingen klickning behövs):

```bash
mkdir -p ~/.local/bin ~/.local/share/applications ~/.local/share/icons/hicolor/256x256/apps
curl -s https://api.github.com/repos/Lillkillen46/Vav/releases/latest \
  | grep -o 'https://[^"]*x86_64\.AppImage' | head -n 1 \
  | xargs curl -L -o ~/.local/bin/Vav.AppImage
chmod +x ~/.local/bin/Vav.AppImage
curl -L -o ~/.local/share/icons/hicolor/256x256/apps/vav.png \
  https://raw.githubusercontent.com/Lillkillen46/Vav/main/electron/assets/icon.png
cat > ~/.local/share/applications/vav.desktop <<EOF
[Desktop Entry]
Type=Application
Name=Väv
Comment=Canvas för AI-agenter
Exec="$HOME/.local/bin/Vav.AppImage" %U
Icon=vav
Terminal=false
Categories=Development;Utility;
StartupWMClass=Väv
EOF
update-desktop-database ~/.local/share/applications 2>/dev/null || true
```

Starta sedan Väv från programmenyn. Väv uppdaterar sig själv.

Eller steg för steg:

**1. Ladda ner**

Antingen från [Releases → Latest](https://github.com/Lillkillen46/Vav/releases/latest) (klicka på filen som slutar på `.AppImage`), eller i terminalen:

```bash
curl -s https://api.github.com/repos/Lillkillen46/Vav/releases/latest \
  | grep -o 'https://[^"]*x86_64\.AppImage' | head -n 1 \
  | xargs curl -L -o Vav.AppImage
```

**2. Gör filen körbar och starta**

```bash
chmod +x Vav.AppImage
./Vav.AppImage
```

(I en filhanterare: högerklicka på filen → *Egenskaper* → *Rättigheter* → bocka i *Tillåt att köra som program*, och dubbelklicka.)

**3. Installera (valfritt men rekommenderat)**

Första gången Väv startar visas en installationsguide. Välj *Installera* så kopieras Väv till `~/.local/bin/Vav.AppImage`, hamnar i programmenyn och kan få en genväg på skrivbordet och starta automatiskt. Därefter kan du ta bort filen du laddade ner. Väv uppdaterar sig själv efter det.

**Om den inte startar**

- *"AppImages require FUSE to run"* / `libfuse.so.2` saknas – installera FUSE 2:
  - Arch / CachyOS / Manjaro: `sudo pacman -S fuse2`
  - Ubuntu 24.04 och nyare: `sudo apt install libfuse2t64`
  - Ubuntu 22.04 / Debian: `sudo apt install libfuse2`
  - Fedora: `sudo dnf install fuse-libs`
  - eller kör utan FUSE: `./Vav.AppImage --appimage-extract-and-run`
- *"The SUID sandbox helper binary was found, but is not configured correctly"* (t.ex. Ubuntu 24.04) – starta med `./Vav.AppImage --no-sandbox`.

### Windows – zip

1. Ladda ner `Vav-<version>-x64.zip` från [Releases → Latest](https://github.com/Lillkillen46/Vav/releases/latest).
2. Har du Smart appkontroll på: högerklicka på zip-filen → *Egenskaper* → bocka i *Avblockera* → *OK* innan du packar upp.
3. Packa upp och starta `Väv.exe`.
4. Välj *Installera* i guiden som visas – då hamnar Väv i Start-menyn (och på skrivbordet om du vill) och syns under *Appar* i Windows-inställningarna, där det också kan avinstalleras.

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
| Gratis utan inloggning | LLM7 |
| Lokalt | Ollama |
| Gratis nyckel | Pollinations, OpenRouter (`:free`-modeller), Groq, Google AI Studio |
| Med prenumeration/nyckel | Poe (Claude, GPT, Gemini, Grok m.fl. med en nyckel) |
| Egna | Valfritt OpenAI-kompatibelt API, valfritt CLI-kommando |

CLI-agenterna laddas ner av Väv själv – du behöver bara trycka *Logga in* under Inställningar → Leverantörer. Inget går via någon server; nycklar sparas krypterat lokalt.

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

## Utveckla Väv

```bash
npm install
npm run dev          # utveckling (Vite + Electron)
npm start            # bygg och kör
npm test             # tester
npm run dist:win     # Windows-zip i release/
npm run dist:linux   # AppImage i release/
```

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
