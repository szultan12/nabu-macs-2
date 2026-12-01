# HACS kiadás: 2.0.1

A kiadási ág kizárólag a `custom_components/nabu_macs` integrációt tartalmazza.
A `hacs.json` `zip_release` módja a `v2.0.1` GitHub Release pontosan
`nabu_macs.zip` nevű mellékletét használja. A ZIP gyökerében az integráció
fájljai állnak, köztük a `www/models/nabu-mouth-final.glb`.

A kiadási csomagból a régi Nabu tartalékmodellek és a második karakter
kísérleti modellje kizárt; az első kettő a forráságban visszaállításhoz
megmarad. A csomag licencei: `LICENSE`, `LICENSE.upstream`, `NOTICE.md` és a
vendored függőségek licencfájljai.

Kiadás előtt ellenőrizendő: manifest/domain/verzió, ZIP-tartalom, Python- és
JavaScript-tesztek, statikus ellenőrzés, böngészős GLB/WebGL-betöltés, 19 morph,
24 érzelem, régi konfigurációk, valamint a GitHub HACS és hassfest workflow.
Az éles Home Assistant környezetet a kiadási eljárás nem módosítja.
