# Vremenska slika Hrvatske

Interaktivni D3 projekt za kolegij Vizualizacija podataka. Aplikacija prikazuje vremenske podatke za 21 hrvatski grad, agregira ih po zupanijama i kombinira ih s D3 animiranim slojem naoblake i oborina.

## Pokretanje

Projekt treba otvoriti preko lokalnog web servera jer D3 ucitava lokalni TopoJSON/GeoJSON dokument.

```bash
python3 -m http.server 8000
```

Zatim otvoriti:

```text
http://127.0.0.1:8000/
```

## Izvori podataka

- Open-Meteo Forecast API: temperatura, vlaga, oborine, naoblaka, vjetar i vremenski kodovi.
- GeoJSON/TopoJSON geometrija hrvatskih zupanija: `data/croatia-counties.geojson`.

Ako Open-Meteo nije dostupan, aplikacija koristi lokalni fallback za vremenske vrijednosti.

## Vizualizacije

- Interaktivna karta Hrvatske po zupanijama.
- D3 animirani sloj naoblake i oborina preko karte.
- Tocke gradova s tooltip informacijama.
- Line chart temperature kroz vrijeme za odabrani grad.
- Donut chart vremenskih stanja za odabrani grad.
