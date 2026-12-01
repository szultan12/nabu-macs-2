# Nabu MACS 2.0.0

Ez a stabil kiadás egyetlen Nabu-karaktert tartalmaz. Az első Nabu saját
arcgeometriáján készült, finomított `nabu-mouth-final.glb` modell természetesebb
állkapocsnyitást, ajak- és szájzugmozgást ad beszéd és érzelmek közben. A 19
morph csatorna kompatibilis maradt.

Nabu automatikus alvása, időzített szemlehunyása és automatikus pislogása
megszűnt. A szemzáró morphok értéke futás közben nulla. A kártyán 24 érzelem
választható; a régi `sleepy` és `sleeping` konfigurációk biztonságosan `idle`
állapotra váltanak. A második karakter nem jelenik meg választási lehetőségként,
és a HACS-csomagban sincs benne.

## Frissítés

HACS/Marketplace egyéni tároló: `https://github.com/szultan12/nabu-macs-2`,
**Integration** kategória. Frissíts a `2.0.0` kiadásra, indítsd újra a Home
Assistantot, majd frissítsd a böngészőoldalt. YAML Lovelace-erőforrásnál a modul
URL-je `/nabu_macs/macs.js?v=2.0.0`.

Az éles Home Assistant telepítést ez a kiadási folyamat nem módosítja. WebGL-képes
böngésző szükséges. A GLB jogi státuszát a repository NOTICE fájlja ismerteti.
