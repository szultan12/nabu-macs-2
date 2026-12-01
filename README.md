# Nabu MACS 2.0.0

Home Assistant integráció és Lovelace-kártya egyetlen 3D Nabu-karakterrel.
A végleges, saját arcgeometrián finomított szájmodell 19 morph csatornát használ
beszédhez és mimikához. A kártyán 24 érzelem választható. Nabu nem alszik el és
nem pislog automatikusan; a szemzáró morphok futás közben nulla értéken maradnak.
A régi `sleepy` és `sleeping` beállítások `idle` érzelemre váltanak.

## Telepítés és frissítés

1. A HACS/Marketplace egyéni integrációs tárolóihoz add hozzá a
   `https://github.com/szultan12/nabu-macs-2` címet **Integration** kategóriában.
2. Telepítsd vagy frissítsd a **Nabu MACS** integrációt a `2.0.0` kiadásra.
3. Indítsd újra a Home Assistantot, majd frissítsd a böngészőoldalt.
4. Új telepítésnél add hozzá a Nabu MACS integrációt az Eszközök és szolgáltatások
   oldalon, és helyezz el egy `custom:nabu-macs-card` Lovelace-kártyát.

Storage Lovelace módban az integráció regisztrálja a kártya erőforrását. YAML
módban a modul URL-je `/nabu_macs/macs.js?v=2.0.0`. A teljes útmutató:
[INSTALL.hu.md](docs/INSTALL.hu.md).

## Funkciók és korlátok

- Beszédanimáció médialejátszó-állapotból, Assist- és Personality-reakciók.
- 24 választható érzelem, régi konfigurációk biztonságos betöltése.
- WebGL-képes böngésző és GPU szükséges; Raspberry Pi 4 teljesítményét nem mértük.
- Izolált tesztek és böngészős ellenőrzés készültek; éles Home Assistant-rendszeren
  automatikus telepítési próba nem történt.

A saját kód MIT-licencű; a MACS-ből származó anyagok, a vendored függőségek és
a felhasználói GLB külön jogi státuszát a [NOTICE](NOTICE.md) írja le.
A HACS ZIP-ben a `nabu-mouth-final.glb` az egyetlen modell; a forráságban a
korábbi Nabu-modellek visszaállításhoz megmaradnak.
