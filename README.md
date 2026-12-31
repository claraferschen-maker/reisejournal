# Reisejournal

Eine persönliche Reisejournal-App für Handy und Computer. Sie läuft im Browser und lässt sich wie eine normale App auf den Home-Bildschirm legen.

## Was die App kann

- **Reisen vorab anlegen** mit Reiseziel, Zeitraum, Mitreisenden, Titelbild und **Live-Countdown** bis zur Abreise (optional mit Abflugzeit)
- **Unterkünfte**: Adresse und Lage auf der Karte, Check-in/-out, Zimmernummer, Buchungsnummer, Telefon, WLAN, Bewertung, Notizen
- **Mietwagen**: Kennzeichen, Abholung und Rückgabe, Tankregel, Versicherung, Schadensfotos bei Übernahme und „Hier geparkt“ mit Fußweg zurück zum Auto
- **Menschen**: Personal und Bekanntschaften mit Namen, Rolle, Kontakt und Notiz, zugeordnet zu Hotel oder Ort
- **Orte & Pins**: Restaurants, Bars, Strände, Aussichtspunkte usw. mit Kategorie, Bewertung, Preisen, Notizen, Fotos, Kommentaren und Wunschliste. Pins setzt du per Tipp auf die Karte, per Ortssuche, über deinen GPS-Standort oder mit einem eingefügten Google-Maps-Link
- **Karte** (Straßenkarte und Satellit) mit allen Orten, Hotels, Routen und Fotos mit Standort
- **GPS-Routen**: aufzeichnen, solange die App offen ist; außerdem GPX-Import aus Tracking-Apps und GPX-Export
- **Google-Zeitachse importieren:** die auf dem Handy exportierte Zeitachse (Einstellungen → Standort → Zeitachse → Zeitachse exportieren) einlesen – daraus werden Tagesrouten und besuchte Orte für den Reisezeitraum
- **Reisetagebuch** pro Reisetag mit Text, Stimmung, Wetter, Fotos und Kommentaren
- **Per Sprache:** Einträge diktieren (der Text wird automatisch aufgeräumt: „äh“, Wiederholungen, Satzzeichen, Großschreibung am Satzanfang) oder Sprachnotizen aufnehmen und später anhören
- **Fotos**: werden verkleinert gespeichert und nach Tagen sortiert. Fotos mit GPS-Daten landen automatisch auf der Karte
- **Ausgaben** nach Kategorie, auch in mehreren Währungen
- **Wetter** automatisch für jeden Reisetag (Vorhersage ca. 2 Wochen vorher, danach gemessene Werte; Daten von Open-Meteo, ohne Schlüssel)
- **Packliste & To-dos** mit Vorlagen (Strand, Stadt, Wandern oder eigene)
- **Startseite mit drei Reitern:** Reisen (aktuell und geplant), **Erinnerungen** (alle vergangenen Reisen nach Jahr, mit Fotos, Tagebuch, Rückblick und Karte) und **Inspiration** (60 Reiseziele mit Frage nach der Reisedauer, Filter nach Monat, Art, Anreise und Budget, Flug- und Fahrzeiten ab Hamburg, Wetter vom Vorjahr, „Eure Ideen“ für eigene und gemerkte Ziele und „Als Reise planen“)
- **Teilen → Reisejournal:** Backups (.zip) und Rückblick-Dateien aus WhatsApp, Mail oder Dateien direkt an die installierte App schicken – eine verlorene Reise lässt sich so aus ihrem Rückblick wiederherstellen
- **Tipps & Fotospots** für geplante Reisen: Sehenswertes, Aussichtspunkte, Strände und Natur aus OpenStreetMap mit Beschreibung und Foto von Wikipedia, Reiseführer-Abschnitte von Wikivoyage, „Gut zu wissen“ (Notruf, Steckdose, Währung, Trinkgeld, Verkehr), Sonnenzeiten und goldene Stunde – jeder Tipp mit einem Tipp auf die Wunschliste
- **Reise-Rückblick**: Karte, Lieblingsorte, Wetter und jeder Tag auf einer Seite – als PDF speichern oder als einzelne HTML-Datei teilen (ohne Zimmer-, Buchungs- und Telefonnummern)
- **„Heute vor einem Jahr“**: Erinnerungen an Fotos, Einträge und Orte vom gleichen Tag auf der Startseite
- **Backup** als ZIP-Datei (inklusive Fotos), mit dem du alles auch auf ein anderes Gerät übertragen kannst

## Daten und Datenschutz

Alle Daten bleiben **nur auf deinem Gerät** (im Browser-Speicher IndexedDB). Es gibt keinen Server und keine Cloud. Deshalb: regelmäßig unter *Einstellungen → Backup erstellen* sichern.

Externe Dienste, die die App nutzt:
- Kartenkacheln: OpenStreetMap und Esri (Satellit), ohne API-Schlüssel
- Ortssuche: Nominatim (OpenStreetMap)
- Schriften: Google Fonts

## Installation auf dem Handy

- **iPhone:** Seite in Safari öffnen, dann *Teilen → Zum Home-Bildschirm*
- **Android:** Seite in Chrome öffnen, dann *Menü → App installieren*

## Technik

Reines HTML/CSS/JavaScript ohne Build-Schritt. Leaflet 1.9.4 liegt unter `vendor/`. Ein Service Worker (`sw.js`) macht die App offlinefähig und speichert angesehene Kartenkacheln zwischen.

Lokal starten:

```bash
python3 -m http.server 8080
```

Dann http://localhost:8080 öffnen.

## Automatische Sicherung

Optional sichert die App jede Änderung in ein eigenes, privates GitHub-Repository `reisejournal-daten` (`js/backup.js`). Der Zugangsschlüssel liegt nur auf dem Handy. Jeder Stand ist eine neue Datei unter `stand/`, Fotos und Sprachnotizen liegen einmalig unter `medien/`. Die App löscht oder überschreibt dort nie etwas.

## Testversion

Neue Versionen laufen zuerst unter `/reisejournal-test/` (eigenes Repository). `js/env.js` erkennt den Pfad und trennt Datenbank, Einstellungen, Zwischenspeicher und Sicherungs-Ordner von der Live-App. Erst nach Freigabe kommt der Stand nach `main`.

## Speicher

Jede Änderung liegt doppelt auf dem Handy: in der Datenbank (`js/db.js`) und als einzelne Dateien (`js/vault.js`). Beim Start vergleicht die App beide und holt Fehlendes zurück. Löschen verschiebt in einen Papierkorb (30 Tage). Ist auf dem Handy alles weg, holt die App den vollständigsten Stand aus der Sicherung, solange die Verbindung dort noch gespeichert ist.
