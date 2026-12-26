# Hiisi

Selaimessa pyörivä 3D-hardstylefestivaali suomalaisessa yössä. Kaksi lavaa (Hiisi ja Tuonela), oma musiikki, tanssiva yleisö ja koko ilta metsäpolulta auringonnousuun.

## Pelaaminen

Avaa `site/index.html` palvelimen kautta, esimerkiksi:

    python3 -m http.server

ja mene osoitteeseen `http://localhost:8000/`. Peli lataa Three.js-kirjaston (r170) ja fontit verkosta. Grafiikan taso valitaan automaattisesti koneen mukaan.

- **Q** tanssi, **nuolet** askeleet, **WASD** kävely, **välilyönti** hyppy
- **Z** nukuta Hiisi ja polje se hereille

## Kansiot

- `site/` peli: `index.html`, moduulit `js/` ja äänet `audio/`
- `synth/` ohjelmat, joilla musiikki ja ääniefektit tehdään (Python ja C, tarvitsee numpyn, scipyn ja ffmpegin)
- `dev/` testit ja kuvakaappaustyökalut (tarvitsee Playwrightin)
- `CONTRACT.md` moduulien väliset sopimukset, englanniksi

Lavat, hahmot ja musiikki ovat tätä projektia varten tehtyjä. Koodi on tehty yhdessä Clauden kanssa.
