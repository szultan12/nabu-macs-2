# Nabu MACS 2.0.1 – sürgős Lovelace-javítás

A `2.0.0` kiadásban a kártyaszerkesztő új modulja verzió nélküli URL-ről
betöltött, korábbi `configCodec.js` modullal keveredhetett. Ez a
`cleanCardConfig` import hibáját okozhatta, így a `nabu-macs-card` elem sem
regisztrálódott. A `2.0.1` HACS-csomag minden relatív JavaScript-importot és az
iframe belépő modulját a `v=2.0.1` cache-verzióval tölti be.

A javított ZIP-ből futtatott böngészős teszt igazolta a Lovelace-kártya és az
editor regisztrációját, a végleges GLB betöltését, a 19 morph csatornát, a 24
választható érzelmet és a nyitva maradó szemeket. A modell és az egyéb működés
nem változott.

## Frissítés

Frissítsd a Nabu MACS integrációt HACS-ban a `2.0.1` kiadásra, majd indítsd újra
a Home Assistantot és frissítsd a böngészőoldalt. YAML Lovelace-erőforrásnál az
URL `/nabu_macs/macs.js?v=2.0.1` legyen. Az éles Home Assistant-rendszert a
kiadás készítése nem módosította.
