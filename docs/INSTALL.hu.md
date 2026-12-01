# Nabu MACS 2.0.1 telepítés és frissítés

## HACS / Marketplace egyéni tároló

1. Az egyéni integrációs tárolók között add hozzá a
   `https://github.com/szultan12/nabu-macs-2` címet **Integration** kategóriában.
2. Telepítsd vagy frissítsd a **Nabu MACS** integrációt `2.0.1` verzióra.
3. Indítsd újra a Home Assistantot, majd frissítsd a böngészőoldalt.
4. Új telepítéskor az Eszközök és szolgáltatások alatt add hozzá az integrációt,
   majd a dashboardhoz egy `custom:nabu-macs-card` kártyát.

A HACS a `v2.0.1` GitHub Release `nabu_macs.zip` mellékletét tölti le. Ebben
minden szükséges frontend fájl, a végleges GLB és a licencek megtalálhatók.
Nem kell kézzel modellt vagy JavaScript-fájlt másolni.

Storage Lovelace módban a kártya erőforrását az integráció regisztrálja. YAML
módban modul típusú erőforrásként add hozzá:

```yaml
url: /nabu_macs/macs.js?v=2.0.1
type: module
```

## Frissítés korábbi verzióról

A mentett kártyabeállítások megmaradhatnak. A korábbi `sleepy` és `sleeping`
érzelmek `idle` értékre váltanak; a második karakter azonosítója az első Nabura
vált. Az előző Nabu MACS verzió helyére ugyanaz a `nabu_macs` domain települ.
Frissítés előtt készíts Home Assistant mentést. Az éles rendszerhez ez a
kiadási munkafolyamat nem csatlakozott.

## Visszaállítás

A HACS verzióválasztójában telepítsd újra a korábbi kiadást, indítsd újra a
Home Assistantot, majd frissítsd a böngészőoldalt. Szükség esetén állítsd vissza
a frissítés előtti Home Assistant mentést.

A forrás és a GLB licenceire a [NOTICE](../NOTICE.md) vonatkozik. WebGL-képes
böngésző szükséges. A HACS kiadási módjának leírása:
[HACS dokumentáció](https://hacs.dev/docs/publish/start/).
