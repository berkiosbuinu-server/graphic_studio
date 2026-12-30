# Studio BERKIOS GRAPHIC — hébergement de sites (v0.7.308)
Fichiers à copier dans votre dossier BERKIOS_GRAPHIC_v0_7_306 (version « editor ») (mêmes sous-dossiers, en remplaçant) :

    bridge/server.mjs            (route /api/site/archive)
    bridge/site-archive.mjs      (nouveau)
    studio/src/main.ts, hosting-page.ts, hosting.ts, hosting.css
    studio/src/sites-hosting.ts  (nouveau)
    tests : bridge/tests/site-archive.test.mjs, studio/tests/sites-hosting.test.ts

Puis redémarrez le Bridge (start-bridge.bat) et relancez le Studio.
Prérequis : l'hébergement de sites est actif sur le serveur et vous avez une offre Starter/Pro (page « Mes sites » d'ExcelPro).
Usage : Hébergement → Site web → choisir/créer le site → Publier le site.
Fusionné avec votre version « editor » (modifications de main.ts et server.mjs conservées).
