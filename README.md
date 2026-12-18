# GeoLearn 🌍

GeoLearn je webová aplikace určená pro výuku a procvičování zeměpisu. Je inspirovaná hrami jako GeoGuessr a jejím cílem je udělat učení zeměpisu zábavnější a interaktivnější.

## O aplikaci

Hráč se pomocí Google Street View přesouvá po různých místech světa a snaží se na mapě odhadnout, kde se právě nachází.

Po potvrzení svého tipu se zobrazí skutečná poloha, vzdálenost mezi odhadem a správným místem a získané body.

## Hlavní funkce

- **Samostatná hra** – hráč může hrát nezávisle na učiteli a prozkoumávat náhodné lokality.
- **Učitelský režim** – učitel může vytvořit vlastní hru a vybrat oblast i počet kol.
- **Herní kódy** – ostatní hráči se mohou připojit k vytvořené hře pomocí unikátního kódu.
- **Google Street View** – prohlížení skutečných míst po celém světě.
- **Tipovací mapa** – hráč označí místo, o kterém si myslí, že ho právě prozkoumává.
- **Geografické informace** – po každém kole se hráč dozví další zajímavosti o dané lokalitě.

## Použité technologie

- Python
- Flask
- HTML, CSS a JavaScript
- SQLite
- Google Maps JavaScript API

## Instalace a spuštění

### Co je potřeba

- Nainstalovaný Python
- Google Maps JavaScript API klíč

### Postup instalace (Windows)

1. Naklonujte repository:

   ```powershell
   git clone https://github.com/Fr0st77/GeoLearn.git
   ```

2. Otevřete složku projektu:

   ```powershell
   cd GeoLearn
   ```

3. Vytvořte virtuální prostředí:

   ```powershell
   py -m venv .venv
   ```

4. Nainstalujte potřebné knihovny:

   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```

5. Vytvořte soubor `.env` ve stejné složce, ve které se nachází `app.py`:

   ```env
   GOOGLE_MAPS_API_KEY=VAS_GOOGLE_MAPS_API_KEY
   FLASK_SECRET_KEY=VAS_TAJNY_KLIC
   ```

   Hodnoty nahraďte vlastními údaji. Soubor `.env` nikdy nenahrávejte na GitHub.

6. Spusťte aplikaci:

   ```powershell
   .\.venv\Scripts\python.exe app.py
   ```

7. V prohlížeči otevřete:

   http://127.0.0.1:5000

## Struktura projektu

```text
GeoLearn/
├── app.py
├── data/
├── static/
├── templates/
├── requirements.txt
├── README.md
└── .gitignore
```

## Současná omezení

GeoLearn je aktuálně ve fázi funkčního prototypu.

- Databáze obsahuje pouze ukázkové lokality, nikoliv kompletní databázi celého světa.
- Učitelský režim využívá lokální databázi.
- Plnohodnotný multiplayer a centrální přehled výsledků žáků zatím nejsou implementovány.
- Pro společné používání ve třídě na různých zařízeních je potřeba aplikaci nasadit na internetový server.

## Cíl projektu

Cílem GeoLearnu je vytvořit interaktivní výukovou aplikaci, kterou budou moci využívat studenti i učitelé při výuce zeměpisu.