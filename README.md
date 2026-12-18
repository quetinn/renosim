# RénoSim — Simulateur de rénovation énergétique résidentielle

[![CI](https://github.com/quetinn/renosim/actions/workflows/ci.yml/badge.svg)](https://github.com/quetinn/renosim/actions/workflows/ci.yml)
[![Déploiement](https://github.com/quetinn/renosim/actions/workflows/deploy.yml/badge.svg)](https://github.com/quetinn/renosim/actions/workflows/deploy.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

**Démo en ligne : <https://quetinn.github.io/renosim/>** ·
[Note de validation](https://quetinn.github.io/renosim/validation/index.html) ·
[Écarts à la méthode officielle](docs/deviations.md)

**RénoSim** est un simulateur open-source de rénovation énergétique pour les logements
français. Vous décrivez votre maison en deux minutes. L'outil estime sa performance actuelle
(consommation, émissions de CO₂, étiquette DPE), puis chiffre des gestes de rénovation, seuls ou
en bouquets : coût des travaux en fourchette, économies annuelles, temps de retour, nouvelle
étiquette.

| Ma situation actuelle | Mes scénarios |
|---|---|
| ![Écran « situation » : étiquette DPE G, consommations et facture d'une maison de 1970 chauffée au fioul](docs/img/situation.jpg) | ![Écran « scénarios » : comparaison de trois gestes et d'un bouquet, de G à B](docs/img/scenarios.jpg) |

> 🛈 **Outil pédagogique** : RénoSim ne remplace ni un DPE officiel ni un audit énergétique.
> Pour un accompagnement réel et les aides financières : [France Rénov'](https://france-renov.gouv.fr).

## Ce qui distingue ce projet

1. **Un moteur physique**, pas un barème : une version simplifiée de la méthode réglementaire
   3CL-DPE 2021 (déperditions paroi par paroi, besoins mensuels par degrés-heures, rendements
   des systèmes, double étiquette énergie/climat). Python pur, typé, testé (205 tests,
   couverture 96 %). Chaque simplification est tracée dans [`docs/deviations.md`](docs/deviations.md).
2. **Une validation quantitative et honnête** contre la base ouverte des DPE de l'ADEME, avec un
   échantillon de test indépendant, des intervalles de confiance et une repondération selon le
   parc réel (voir ci-dessous).
3. **Aucun serveur** : le moteur Python s'exécute dans votre navigateur via
   [Pyodide](https://pyodide.org). Une seule implémentation du calcul, une application 100 %
   statique hébergée sur GitHub Pages. Vos données ne quittent jamais votre navigateur.
4. **Des tables sourcées** : chaque valeur réglementaire ou économique vit dans
   [`engine/renosim/tables/`](engine/renosim/tables) avec sa source et sa date (arrêtés DPE,
   annexe 1 de la méthode 3CL, prix conventionnels de l'arrêté du 25 mars 2024, indice INSEE BT01
   pour les coûts de travaux…).

## Validation contre la base DPE de l'ADEME

Le moteur, en mode conventionnel, est confronté aux diagnostics officiels de maisons
individuelles (jeu « DPE Logements existants depuis juillet 2021 », Licence Ouverte). La
référence est la **version de méthode en vigueur** (DPE v2.6). Résultats de la v1.2 (plan de
validation v1.2, 18/12/2026), mesurés **une seule fois** sur deux échantillons de test tirés au
hasard, jamais utilisés pour régler le moteur :

| Maisons, DPE v2.6 | v1.1 (test v2) | **v1.2 (test v2)** | **v1.2 (test v3, 10 190)** | Critère |
|---|---:|---:|---:|---:|
| Accord à ±1 classe | 95,0 % | **95,4 %** | **95,4 %** [94,9 ; 95,8] | 90 % ✔ |
| ±1 classe, repondéré selon le parc | 89,4 % | **90,1 %** | **89,8 %** [88,2 ; 91,2] | 90 % (à la limite) |
| Accord exact | 54,7 % | 56,6 % | 57,0 % [56,0 ; 57,9] | 60 % ✘ |
| Biais moyen Cep (kWhep/m²/an) | +7,4 | +4,1 | +4,2 | — |
| Avant 1948, ±1 classe | 83,5 % | 84,1 % | 85,1 % | — |

*Intervalles de confiance à 95 % par bootstrap (1 000 tirages). Calibration sur un autre
échantillon aléatoire de 11 192 maisons, selon un protocole écrit avant le réglage
([plan v1.1](docs/recalibration_v1.1.md), [plan v1.2](docs/plan_validation_v1.2.md)).*

**Lecture.** Le critère à ±1 classe est atteint sur données indépendantes, et presque atteint une
fois repondéré selon le parc réel. Les progrès de la v1.1 portent sur le bâti ancien et le
chauffage au bois : ponts thermiques et chaudières selon la méthode, appoint bois, et
reconstitution des parois recalée sur les déperditions par poste publiées par l'ADEME. L'accord
exact plafonne autour de 55 % : une description en deux minutes ne contient pas tout ce que
relève un diagnostiqueur. Détails, limites et historique (v1.0 : 87 % sur un test mêlant toutes
les versions de méthode) dans la [note de validation](validation/report/note_validation.md).

![Accord à ±1 classe par époque de construction et par énergie de chauffage, moteurs v1.0 et v1.1 sur les mêmes logements (test v2, DPE v2.6)](validation/report/figures/within1_by_stratum_test_v2_v1.1.svg)

## Ce que fait l'outil

- **Logements** : maisons individuelles (cœur du projet et de la validation) et appartements
  traités logement par logement (modèle plus simple, validé séparément).
- **Deux modes** : conventionnel (scénario réglementaire, qui donne l'étiquette) et personnalisé
  (consigne, occupants, prix : agit sur les kWh, les euros et le CO₂, jamais sur l'étiquette).
- **Huit gestes** : isolation des combles, des murs, du plancher bas, fenêtres, chauffage (PAC
  air-eau, chaudière gaz à condensation, poêle à granulés), eau chaude (chauffe-eau
  thermodynamique ou couplage), ventilation (hygroréglable, double flux), protections solaires
  pour l'été.
- **Étiquette avec son incertitude** : probabilité de chaque classe chez un diagnostiqueur, et
  intervalle de consommation à 80 %. Ces probabilités sont mesurées sur 11 135 DPE ADEME, puis
  vérifiées sur 10 190 autres maisons : l'étiquette annoncée la plus probable l'est vraiment dans
  58 % des cas (60 % annoncés).
- **Carbone gris des travaux** : émissions de fabrication, pose et fin de vie de chaque geste,
  et nombre d'années d'émissions évitées pour les compenser. Valeurs par défaut de l'État dans
  la base INIES : des majorants.
- **Repères réglementaires** : alerte quand une isolation ou des fenêtres restent sous les
  performances minimales exigées pour des travaux, et rappel de l'obligation d'isoler lors d'un
  ravalement ou d'une réfection de toiture (avec les cas où elle ne s'applique pas).
- **Bouquets** : trois bouquets types et des combinaisons libres, recalculés dans l'ordre
  enveloppe puis systèmes ; l'interface montre pourquoi les économies **ne s'additionnent pas**.
- **Viser une étiquette** : recherche du bouquet le moins cher qui atteint une classe donnée.
- **Puissance de chauffage** nécessaire par grand froid, et alerte quand une pompe à chaleur
  est installée sur une maison trop peu isolée pour la gamme de prix affichée.
- **Convention à jour** : coefficient d'énergie primaire de l'électricité selon le calendrier
  réglementaire (2,3 jusqu'en 2025, 1,9 en 2026, 1,7 à partir du 1er janvier 2027), seuils des
  petites surfaces, indicateur de confort d'été, refroidissement.
- **Partage et impression** : lien de partage (la description voyage dans l'URL, sans serveur)
  et rapport imprimable.

## Ce que cet outil n'est pas

- **Pas un DPE.** Il reproduit une version simplifiée de la méthode, à partir d'une description
  sommaire (la géométrie est reconstituée à partir de la surface). Son étiquette est une
  estimation, à ±1 classe dans environ 9 cas sur 10 pour une maison récente au gaz, moins
  souvent pour une maison ancienne chauffée à l'électricité.
- **Pas un audit énergétique** : pas de visite, pas de métrés, pas de préconisation adaptée au
  bâti réel (humidité des murs anciens, faisabilité technique…).
- **Pas une prédiction de facture** : le DPE est conventionnel ; votre consommation réelle
  dépend de vos usages. Le mode personnalisé en donne un ordre de grandeur.
- **Pas un calculateur d'aides** : MaPrimeRénov' et CEE ne sont volontairement pas calculés
  (lien France Rénov' uniquement).
- **Pas un devis** : les coûts sont des fourchettes publiques, actualisées par l'indice BT01.

## Architecture

```
Navigateur : App React (Vite, TypeScript)  ◄── JSON versionné ──►  Pyodide → package Python `renosim`
Développement : même package `renosim` + scripts de validation contre la base DPE ADEME
```

| Dossier | Contenu |
|---|---|
| [`engine/`](engine) | Le moteur `renosim` : Python ≥ 3.11, bibliothèque standard uniquement, wheel pure-Python |
| [`engine/renosim/tables/`](engine/renosim/tables) | Données réglementaires et économiques, chacune avec source et date |
| [`tests/`](tests) | Tests unitaires calculés à la main, cas de référence de bout en bout, invariants |
| [`validation/`](validation) | Téléchargement de l'échantillon, mapping ADEME → modèle, campagnes, figures, note |
| [`app/`](app) | Application web (Vite + React + TypeScript + Tailwind), déployée sur GitHub Pages |
| [`docs/`](docs) | Écarts à la 3CL, journal de bord, audit du 25/11/2026 |

## Démarrer

```bash
# Moteur
python -m venv .venv && source .venv/bin/activate   # Windows : .venv\Scripts\activate
pip install -e "engine[dev]"
pytest                                   # 205 tests, couverture ≥ 85 % exigée
ruff check . && ruff format --check . && mypy

# Application (le wheel du moteur est chargé par Pyodide)
cd app
npm install
npm run wheel     # construit le wheel renosim et son manifeste dans app/public/wheels/
npm run dev       # http://localhost:5173
```

Exemples d'utilisation du moteur en Python : [`tests/test_reference_cases.py`](tests/test_reference_cases.py)
et les notebooks de [`validation/notebooks/`](validation/notebooks).

### Reproduire la validation

Les données ADEME brutes ne sont jamais versionnées : les scripts les retéléchargent par l'API
publique (quelques minutes). Les commandes exactes de chaque campagne sont au §8 de la
[note de validation](validation/report/note_validation.md#8-reproductibilité). Les figures et la
page HTML de la note se régénèrent à partir des seuls fichiers de résultats versionnés :

```bash
pip install -r validation/requirements.txt
python validation/make_figures.py
quarto render validation/report
```

## Feuille de route

- [x] **Phase 0** — Structure du dépôt, intégration continue, déploiement
- [x] **Phase 1** — Moteur : enveloppe, besoins, systèmes, étiquettes, deux modes
- [x] **Phase 2** — Gestes de rénovation, bouquets, coûts et temps de retour
- [x] **Phase 3** — Validation contre la base DPE ADEME, note technique
- [x] **Phase 4** — Application React + Pyodide : parcours guidé, situation, scénarios, panneau
      « Comment est-ce calculé ? »
- [x] **Phase 5** — Consolidation : audit du 25/11/2026, prix et convention à jour, échantillon
      de test indépendant, note de validation finale, documentation

- [x] **v1.1 « conformité réglementaire »** (27/11/2026) : poêles, inserts et chaudières bois
      selon la méthode, appoint bois, ponts thermiques par liaison, inertie et matériau des murs
      anciens déterminés comme dans la méthode, puissance de chauffage et alerte PAC, puis une
      seule recalibration selon le protocole annoncé

- [x] **v1.2** (18/12/2026) :
  - isolation du plancher bas et repères réglementaires ;
  - volets en hiver (Ujn) ;
  - ECS des PAC double service, des ballons et des chaudières selon la méthode ;
  - étiquette avec probabilités mesurées ;
  - carbone gris des gestes (base INIES) ;
  - une seule mesure finale, faite sur un nouvel échantillon de test.

**Prochaines étapes** : bornes du calage M-14 par étiquette de qualité, appoint des PAC, choix ITE/ITI dans le geste murs.

**Plus tard** : parcours par étapes de type audit réglementaire, validation contre des consommations
réelles. Hors périmètre : DPE à l'immeuble, calcul des aides, photovoltaïque, VAN/TRI.

## Licence et données

Code sous licence [MIT](LICENSE) — © 2026 Noé Quetin. Données DPE : ADEME, Licence Ouverte v2.0
(seuls des agrégats sont versionnés). Les textes réglementaires sont cités avec leur référence ;
aucun document sous droits (CSTB) ni fichier météo RE2020 n'est redistribué.

Projet personnel réalisé dans le cadre d'une spécialisation en énergies renouvelables et
efficacité énergétique.
