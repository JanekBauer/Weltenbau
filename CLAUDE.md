# Regeln für die Arbeit am Repo

Wie Claude im Chat, im Projekt und im Repo arbeitet, steht in [docs/regeln.md](docs/regeln.md), was als Nächstes gebaut wird in [docs/plan.md](docs/plan.md). Beides vor neuer Arbeit lesen.

Wie der Code aufgebaut ist und welche Regeln dort gelten, steht in [docs/aufbau.md](docs/aufbau.md).

## Branches

Ein Branch heißt `art/bereich-was-passiert`. So sieht man am Namen, was darin gemacht wurde.

| Teil | Bedeutung |
| --- | --- |
| `art` | `neu` (neue Funktion), `fix` (Fehler beheben), `umbau` (ändern oder entfernen), `doku` (Regeln und Texte) |
| `bereich` | der Teil des Tools, z. B. `welt`, `voelker`, `karte`, `stadt`, oder `repo` für das Repo selbst |
| `was-passiert` | 2 bis 4 deutsche Wörter, klein, mit Bindestrichen, ohne Umlaute |

Beispiele: `neu/welt-flussprofil-anzeigen`, `fix/karte-namen-ueberlappen`, `doku/repo-branch-regel`.

- Keine Zufallsnamen wie `claude/project-thread-sf9ly9`, soweit die Umgebung andere Namen zulässt.
- Je Thema ein Branch und ein Pull Request. Für das nächste Thema einen neuen Branch von `main` anlegen.
- Nach dem Merge in `main` löscht Claude den Branch. Vorher prüfen, dass kein Commit darin liegt, der auf `main` fehlt. Im Zweifel stehen lassen und Janek fragen.
- Claude-Threads in der Cloud dürfen auf GitHub keine Branches löschen (Fehler 403, Stand 31.12.2026). Dort übernimmt das die GitHub-Einstellung „Automatically delete head branches“ unter Settings, General. Die Sperre nicht umgehen.
