# LoopPad DJ

Suomenkielinen selainsoitin, jossa on neljä taustasoitinta, kuusi mikrofoniraitaa, pyöritettävä levy ja kuusi live-efektiä.

## Käyttö iPadilla

1. Avaa sovelluksen HTTPS-osoite Safarissa.
2. Napauta Jaa ja valitse Lisää Koti-valikkoon.
3. Jos näet valinnan Avaa verkkosovelluksena, ota se käyttöön. Napauta Lisää.
4. Avaa LoopPad ja paina Soita. Salli mikrofonin käyttö, kun haluat äänittää oman raidan.

Käytä kuulokkeita äänittäessäsi. Vie WAV tallentaa yhden kierroksen. Esitys tallentaa koko miksauksen efekteineen. Lataa tiedosto ennen sovelluksen sulkemista. Raidat säilyvät vain nykyisen istunnon ajan. Sovellus käsittelee äänet paikallisesti.

## Julkaisu GitHub Pagesissa

Sijoita tiedostot main-haaran juureen. Valitse GitHubissa Settings → Pages → Deploy from a branch → main → / (root) → Save. Käytä Pages-asetuksissa näkyvää HTTPS-osoitetta.

## Paikallinen kokeilu

Käynnistä projektikansiossa komento `python3 -m http.server 3000` ja avaa samalla laitteella http://localhost:3000/. Mikrofonin käyttö toiselta laitteelta edellyttää HTTPS-yhteyttä.
