# Väv – anteckningar för Claude

Väv är en canvas-app för AI-agenter (Electron + Vite + React), för Windows och Linux.
Ägare: Lillkillen46. Allt användaren ser i appen skrivs på **svenska**.

## Kommandon
- `npm install` – installera beroenden
- `npm run dev` – kör appen med hot reload (Vite på :5173 + Electron)
- `npm test` – enhetstester (node --test), ska alltid gå igenom före push
- `npm run build` – bygger renderern till `dist/`
- `node --check electron/<fil>.cjs` – snabb syntaxkoll av main-processen

## Struktur
- `electron/bootstrap.cjs` – startpunkt. Väljer nedladdad appkod (autouppdatering) eller den inbyggda, med krasch-skydd.
- `electron/main.cjs` – fönster, inställningar, valv, leverantörer, körning av agenter (CLI + HTTP).
- `electron/agents.cjs` – laddar ner kodagenterna (npm i userData/agents), inloggningsstatus, node-shim, Smart appkontroll-koll.
- `electron/install.cjs` – "installera som program" (genvägar, Start-menyn, avinstallation).
- `electron/updater.cjs` – hämtar `vav-app-<version>.zip` från GitHub Releases.
- `electron/features.cjs` – git-ångra/egen kopia, terminaler (node-pty), fönster, valvbevakning, fjärrstyrning.
- `electron/providers.cjs` – alla leverantörer (CLI-agenter och OpenAI-kompatibla HTTP-API:er).
- `src/store.js` – all app-state (zustand). `src/components/` – UI. `src/styles.css` – allt utseende.

## Git
- Kör alltid `git pull` innan du börjar ändra något och igen precis innan du pushar – fler än en (människor och agenter) pushar till `main`.
- Committa inte `package-lock.json` om du inte faktiskt ändrat beroenden – npm på ägarens dator skriver om den vid varje
  `npm install`. Återställ den med `git checkout -- package-lock.json` innan du committar.

## Släppa en ny version
- En push till `main` **utan** versionsändring publicerar ingenting.
- Höj `version` i package.json (patch) och pusha till `main` → GitHub Actions bygger och publicerar releasen,
  och Väv hos användaren hittar den via "Kolla nu". Gör det när användaren vill få ut ändringarna.
- Taggar behövs inte (workflowen tittar på versionen).

## Viktigt – gör inte sönder detta
- **Smart appkontroll (Windows):** Väv.exe måste vara exakt Electrons officiella exe. Behåll `asar: false` och
  `signAndEditExecutable: false` i build-inställningarna. Osignerade inbyggda moduler (node-pty) stoppas när
  Smart appkontroll är på – därför öppnas inloggning/terminal i Windows egen terminal i det läget.
- **Autouppdateringen skickar bara `dist/`, `electron/` och `package.json`.** Nya npm-beroenden eller ändringar i
  `bootstrap.cjs` kommer bara med i en ny hel zip. Kräver koden ett nytt beroende: höj `vavMinShell`.
- `@homebridge/node-pty-prebuilt-multiarch` (terminaler) är en **valfri** dependency: på Windows med Smart appkontroll
  stoppas den och `npm install` hoppar då över den. Koden måste klara att den saknas (`pty` = null).
- Bygget använder **WASM-versionerna** av Rollup och esbuild (`overrides` i package.json), eftersom Smart appkontroll
  stoppar deras osignerade inbyggda program på ägarens Windows-dator. Byt inte tillbaka till de inbyggda versionerna.
- Sökvägar med å/ä/ö: skriv aldrig in sökvägar i `.cmd`-filer (cmd läser dem med fel teckentabell) – skicka via miljövariabler.
- Kopiera inte kod, bilder eller texter från Morphy (appen vi inspirerats av) – bara egen kod.
- Pusha aldrig med `--force` till `main`.
