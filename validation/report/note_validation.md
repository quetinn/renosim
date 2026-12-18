# Note technique de validation — moteur RénoSim vs base DPE ADEME (v5)

**Date :** 18 décembre 2026 (v5, version 1.2 ; historique au §10) · **Moteur :**
`renosim` 0.10.0 (méthode 3CL-DPE 2021 simplifiée) ·
**Auteur :** Noé Quetin · **Versions précédentes :** v4.1 du 18 décembre 2026 et v4 du
27 novembre 2026 (v1.1), v3 du 26 novembre 2026 (v1.0)

> La v2 ajoute ce qui manquait à la v1 : un **échantillon de test indépendant** (jamais vu
> pendant la calibration), des **intervalles de confiance** et une **repondération** selon le parc
> réel. Elle intègre aussi les itérations v2 à v4 de juillet et les campagnes appartements, confort
> d'été et refroidissement. La v3 ajoute les figures et **annonce le protocole de la prochaine
> calibration avant de la faire** (§7). La v4 applique ce protocole (recalibration v1.1, §9) ; la
> v4.1 ajoute ses figures, rejoue les campagnes confort d'été et refroidissement et complète la
> reproductibilité, sans changer aucun chiffre de la v4. La v5 (version 1.2) aligne sur la
> méthode officielle les volets et l'eau chaude sanitaire, selon un plan écrit avant le réglage, et
> mesure le résultat sur un nouvel échantillon de test (§9 bis).

## 0. Résumé (v5, version 1.2)

La v1.2 suit le même protocole que la v1.1 :
- un plan écrit avant tout changement du moteur (`docs/plan_validation_v1.2.md`) ;
- des réglages faits sur l'échantillon de calibration v3 seulement ;
- une mesure finale faite **une seule fois**, sur le test v2 (déjà mesuré avec la v1.1, ce qui
  permet une comparaison appariée) et sur un **nouveau test v3** de 10 190 maisons, tiré le
  18/12/2026 et disjoint de tous les autres échantillons.

| Maisons, DPE v2.6 | v1.1, test v2 | **v1.2, test v2** | **v1.2, test v3** | Critère |
|---|---:|---:|---:|---:|
| Accord à ±1 classe, brut | 95,0 % | **95,4 %** [95,0 ; 95,9] | **95,4 %** [94,9 ; 95,8] | 90 % ✔ |
| Accord à ±1 classe, repondéré | 89,4 % | **90,1 %** [88,3 ; 91,7] | **89,8 %** [88,2 ; 91,2] | 90 % (à la limite) |
| Accord exact, brut | 54,7 % | **56,6 %** [55,4 ; 57,6] | **57,0 %** [56,0 ; 57,9] | 60 % ✘ |
| Accord exact, repondéré | 46,5 % | 48,0 % | 50,2 % | — |
| Biais Cep brut (kWhep/m²/an) | +7,4 | +4,1 | +4,2 | — |
| Biais Cep repondéré | +23,5 | +19,7 | +20,1 | — |
| MAE brute (kWhep/m²/an) | 38,2 | 37,1 | 37,1 | — |

*Intervalles bootstrap à 95 % (1 000 tirages, graine 2026). Sources :
`results_v8_final_test_v2.json`, `results_v9_final_test_v2.json`, `results_v9_final_test_v3.json`.*

![Matrice de confusion des étiquettes, test v3, moteur v1.2 (lignes : étiquette du DPE officiel,
normalisées ; pointillés : bande à ±1 classe). Source :
`results_v9_final_test_v3.json`.](figures/confusion_test_v3_v1.2.svg)

![Accord exact par époque de construction et par énergie de chauffage, moteurs v1.1 et v1.2 sur
les mêmes logements du test v2. Sources : `results_v8_final_test_v2.json` et
`results_v9_final_test_v2.json`.](figures/exact_by_stratum_test_v2_v1.2.svg)

**Ce qui progresse.**
- Le chauffage électrique : accord exact 46,5 → 51,1 % sur le test v2, 52,1 % sur le test v3.
  C'est l'effet direct de la correction de l'eau chaude produite par les PAC double service.
- Le bois bûches : exact 54,4 → 56,7 %.
- Le biais, divisé par deux environ.

**Ce qui ne progresse pas.**
- Le fioul : 51 % d'accord exact, inchangé.
- L'accord exact reste sous le critère de 60 %.

Le test v3, jamais vu, redonne les chiffres de la calibration (exact 56,8 %, ±1 classe 95,5 %) :
le calage n'a pas sur-appris.

**Ce qui a changé** (détail au §9 bis) :
- Volets pris en compte en hiver avec le Ujn officiel (§3.3.3).
- Eau chaude sanitaire produite par une PAC double service (§14.2) : l'ancien calcul la
  surestimait d'un facteur 3,4.
- Ballons électriques par catégorie (§11.6).
- Eau chaude produite par une chaudière, selon la formule officielle (§14.1.2).
- Libellés de ventilation corrigés (M-15).

## 0 bis. Résumé de la v1.1 (v4, historique)

La v1.1 applique le protocole annoncé au §7 de la v3 : la référence est la **version de méthode
en vigueur** (DPE v2.6), la calibration se fait sur un nouvel échantillon aléatoire limité à cette
version, et la mesure finale a lieu **une seule fois** sur des échantillons de test jamais
utilisés. Plan et résultats détaillés : `docs/recalibration_v1.1.md`.

**Mesure finale sur le test v2** (8 046 maisons évaluées sur 8 096 tirées, DPE v2.6, tirées au hasard le 27/11/2026,
disjointes de tout autre échantillon), comparée au moteur v1.0 sur les mêmes logements :

| | v1.0 | **v1.1** | Critère |
|---|---:|---:|---:|
| Accord à ±1 classe, brut | 93,2 % [92,6 ; 93,7] | **95,0 %** [94,5 ; 95,5] | 90 % ✔ |
| Accord à ±1 classe, repondéré selon le parc | 86,4 % [84,5 ; 88,3] | **89,4 %** [87,5 ; 91,2] | 90 % (non atteint de peu) |
| Accord exact, brut | 55,5 % | 54,7 % [53,6 ; 55,8] | 60 % ✘ |
| Accord exact, repondéré | 48,7 % | 46,5 % | — |
| Biais Cep brut (kWhep/m²/an) | +3,2 | +7,4 [6,1 ; 8,5] | — |
| Biais Cep repondéré | +32,0 | +23,5 | — |
| MAE brute (kWhep/m²/an) | 41,3 | 38,2 | — |

Sous-ensemble v2.6 du test v1 (1 885 maisons, déjà tiré le 25/11/2026) : ±1 classe 94,4 %
[93,3 ; 95,4] brut et 85,8 % [81,2 ; 90,1] repondéré, exact 52,4 %, biais +7,2 (v1.0 sur les mêmes
DPE : 93,6 %, 86,3 %, 55,2 %, +2,3).

![Matrice de confusion des étiquettes, test v2, moteur v1.1 (lignes : étiquette du DPE
officiel, normalisées ; pointillés : bande à ±1 classe). Source :
`results_v8_final_test_v2.json`.](figures/confusion_test_v2_v1.1.svg)

![Accord à ±1 classe par époque de construction et par énergie de chauffage, moteurs v1.0 et
v1.1 sur les mêmes logements du test v2. Sources : `results_v8_v10engine_test_v2.json` et
`results_v8_final_test_v2.json`.](figures/within1_by_stratum_test_v2_v1.1.svg)

**Ce qui progresse.** Le bâti ancien (avant 1948 : ±1 classe 76,2 → 83,5 % ; 1948-1974 :
86,1 → 92,9 %), le chauffage au bois (bûches 90,2 → 94,6 % ; granulés 93,5 → 96,4 %), la MAE
et le biais repondéré, c'est-à-dire les segments qui pèsent le plus dans le parc.
**Ce qui ne progresse pas.** L'accord exact (≈ 55 %, sous le critère de 60 %), le biais brut
(+7,4 contre +3,2) et l'électricité (92,0 %).

**Ce qui a changé** (détail au §9) : moteur — appoint bois et chaudières bois officiels, ponts
thermiques linéaires du §3.4, inertie et matériau des murs déterminés comme dans la méthode,
coefficient solaire recalé (0,5 → 0,62) ; validation — U des parois par étiquette de qualité
calé sur les déperditions par poste publiées (M-14), mapping bois + PAC (M-12).

**Écart au plan.** La contrainte de biais de calibration (±5 kWhep/m²) n'était atteignable par
aucun réglage dans les plages sourcées ; l'auteur a retenu le coefficient solaire à sa borne
haute (biais de calibration +5,9), avant la mesure finale. Écart consigné au §7 du plan.

## 0 ter. Résumé de la v1.0 (v3, historique)

Campagne **v6** (moteur actuel, éclairage officiel §16.1) :

| | Calibration (n = 11 625) | **Test indépendant (n = 11 496)** |
|---|---:|---:|
| Biais Cep (kWhep/m²/an) | +11,3 [10,1 ; 12,5] | **+33,3** [31,9 ; 34,7] |
| MAE (kWhep/m²/an) | 45,7 | 56,3 |
| Accord exact d'étiquette | 50,0 % [49,0 ; 50,9] | **44,9 %** [44,0 ; 45,8] |
| Accord à ±1 classe | 90,3 % [89,8 ; 90,9] | **87,0 %** [86,4 ; 87,6] |
| ±1 classe, repondéré selon le parc | 81,4 % [79,6 ; 83,1] | **71,7 %** [69,6 ; 73,6] |

*Crochets : intervalle de confiance à 95 % (bootstrap percentile, 1 000 tirages, graine 2026).
Campagne v5 (avant la correction de l'éclairage), test : biais +35,0, exact 44,4 %, ±1 classe
86,7 %, repondéré 71,4 %. Les analyses détaillées des §5.1 à §5.4 portent sur la v5 ; la
correction de l'éclairage ne change pas leurs conclusions.*

1. **Le critère ±1 classe ≥ 90 % (CLAUDE.md §7.2) n'est pas atteint sur données
   indépendantes.** Le chiffre publié en v1 (90,8 %), puis en v4 (90,2 %), était mesuré sur
   l'échantillon qui avait servi à calibrer, et son intervalle de confiance chevauchait déjà le
   seuil.
2. L'écart vient surtout de **la composition des échantillons par version de la méthode DPE**.
   L'échantillon de calibration, tiré « dans l'ordre du jeu de données », contient 61 % de DPE
   établis en 2026 (version de méthode 2.6), sur lesquels le moteur est bon. Sur les DPE des
   versions 2.1 à 2.5 (2022-2025), le moteur surestime d'environ **+40 kWhep/m²** dans **les
   deux** échantillons (§5.2, §5.4).
   **Sur les DPE en version actuelle (2.6) du test indépendant, le critère est atteint :**
   ±1 classe **93,6 %** [92,4 ; 94,7], exact 55,2 %, biais +2,3 (n = 1 885, v6). Repondéré selon
   le parc : 86,3 % [81,9 ; 90,2].
3. Repondérés selon la répartition réelle des maisons diagnostiquées (58 % construites avant
   1975, 46 % chauffées à l'électricité), les résultats sont nettement moins bons, car ces
   segments sont justement les plus faibles du moteur.
4. Le gaz, le fioul et les maisons de 1975 à 2012 restent au-dessus de 90 % à ±1 classe sur le
   test. Les faiblesses sont localisées : **bâti d'avant 1975, électricité, DPE 2021-2025**.

Ces résultats ne remettent pas en cause l'architecture. Ils montrent que la calibration de
juillet était sur-ajustée à un échantillon non représentatif, et ils désignent précisément ce
qu'il faut corriger (§7).

## 1. Objectif et principe

Confronter les prédictions du moteur, en mode conventionnel, aux DPE officiels de la base ADEME
« DPE Logements existants (depuis juillet 2021) » (data.ademe.fr, jeu `dpe03existant`, Licence
Ouverte v2.0), pour des **maisons individuelles**. On mesure si le moteur **reproduit la méthode
réglementaire** à partir des champs publiés, et non s'il reproduit des consommations réelles.

Métriques : biais moyen, MAE et MAPE sur la consommation d'énergie primaire (kWhep/m²/an) ;
matrice de confusion des étiquettes ; accord exact et à ±1 classe ; déclinaisons par époque,
zone, énergie et année d'établissement du DPE.

**Critères de succès V1 (CLAUDE.md §7.2) : ≥ 60 % d'accord exact, ≥ 90 % à ±1 classe.**

## 2. Données

| Échantillon | Fichier (non committé) | Tirage | Lignes | Rôle |
|---|---|---|---:|---|
| Calibration v1 | `data/dpe_sample.jsonl` | ordre du jeu, juillet 2026 | 11 708 | itérations 1 à 6 |
| Calibration v2 | `data/dpe_sample_v2.jsonl` | ordre du jeu, 11/07/2026, colonnes enrichies | 11 709 | itérations v3 à v5 |
| **Test v1** | `data/dpe_test_v1.jsonl` | **pseudo-aléatoire** (`sort=_rand` de l'API, reproductible), **disjoint** des deux précédents, 25/11/2026 | 11 549 | évaluation seule |

- Les trois échantillons sont **stratifiés** de la même façon : époque (10) × zone (8) × énergie
  principale de chauffage (5), au plus 30 lignes par strate (`validation/download_dpe.py`).
- **Disjonction vérifiée** : aucun `numero_dpe` du test n'apparaît dans les échantillons de
  calibration (11 721 identifiants exclus au tirage).
- **Années d'établissement** : calibration v2 à 61 % de 2026 ; test réparti de 2021 à 2026 (3 %,
  16 %, 20 %, 22 %, 22 %, 16 %).
- **Population de référence** pour la repondération : nombre de DPE de maisons par strate dans la
  base (4 703 421 DPE, `validation/stratum_counts.py`, relevé du 25/11/2026,
  `validation/report/stratum_counts_maisons.json`). Ce sont les maisons **diagnostiquées**,
  pas l'ensemble du parc.
- Rejets : surface hors bornes 30-400 m² (calibration 83 + 1 surface manquante ; test 53).
- **L'échantillon test n'a servi à aucun réglage.** Toute calibration future devra se faire sans
  lui, sinon il faudra en tirer un nouveau (§7).

## 3. Mapping ADEME → modèle (choix M-1 à M-16)

Le jeu ADEME ne fournit ni les surfaces de parois ni les U ; le mapping reconstruit une
description à partir des champs publiés (`validation/mapping.py`, choix documentés dans le
module) :

- **M-1** géométrie reconstruite (emprise carrée, murs = périmètre × hauteur, baies = Sh/6) ;
- **M-2/M-6** qualité d'isolation → ligne des tables U officielles ; murs anciens non isolés
  U = 2,0 ;
- **M-3** menuiseries → type de vitrage ; **M-4** âge du générateur ;
- **M-5** bois : le libellé du générateur choisit le poêle ou insert à bûches (rendements
  officiels §13.1), le poêle à granulés ou la chaudière bois (§13.2.2.3) ; sans libellé
  exploitable, rendements des poêles à granulés (approximation explicite, D-22). Jusqu'à la v1.0,
  tout le bois bûches passait par ce dernier chemin ;
- **M-7** Ue officiel des planchers bas ; **M-8** inertie ADEME → classe d'inertie ;
- **M-9 à M-11** appartements, confort d'été, refroidissement (campagnes dédiées, §6) ;
- **M-12** (v1.1) énergie bois avec un générateur principal PAC : PAC avec appoint bois (§9.3,
  75 % / 25 % du besoin) ;
- **M-13** (v1.1) ponts thermiques linéaires du §3.4 (maisons) à partir de la géométrie M-1,
  isolations par défaut de la méthode, parois lourdes d'après la classe d'inertie ADEME ;
- **M-14** (v1.1, étape A) U des murs, planchers hauts et planchers bas multipliés par un
  facteur par paroi, étiquette de qualité et époque, calé sur les déperditions **par poste**
  publiées dans les DPE de la calibration v3 (jamais sur la consommation, §9) ;
- **M-15** (v1.2) libellés d'eau chaude et de ventilation :
  - « PAC double service » : eau chaude produite par la PAC de chauffage ;
  - ballons électriques : catégorie B ou C, horizontal, instantané ;
  - « ventilation mécanique sur conduit existant » : VMC simple flux autoréglable de sa période
    (ventilation naturelle en v1.1) ;
- **M-16** (v1.2) l'indicateur « toutes les baies S/E/O protégées » vaut fermetures sur toutes
  les fenêtres, pour le Ujn ;
- **convention d'énergie primaire selon la date du DPE** : 2,3 jusqu'au 31/12/2025, 1,9 en 2026
  (1,7 à partir de 2027, aucun DPE concerné à ce jour).

## 4. Historique des itérations

Toutes les itérations jusqu'à v4 ont été mesurées sur l'échantillon de calibration.

| It. | Changement | Biais | MAE | Exact | ±1 |
|---|---|---:|---:|---:|---:|
| 1 | Mapping initial naïf | +99,1 | 108,5 | 27,4 % | 62,1 % |
| 2 | M-2 : « insuffisante » ≥ 1975 → U d'époque | +41,7 | 64,3 | 42,1 % | 82,9 % |
| 3 | M-6 : qualité manquante = « moyenne » ; murs anciens U 2,0 | +36,7 | 59,9 | 42,7 % | 84,1 % |
| 4 | M-7 : Ue officiel des planchers bas | +18,5 | 50,0 | 48,1 % | 88,7 % |
| 5 | Convention EP 2,3/1,9 selon la date du DPE | +10,1 | 45,9 | 50,2 % | 90,3 % |
| 6 | Joule NF (Rr 0,99), ECS en volume habitable (Rd 0,93) — **v1 publiée** | +7,8 | 45,2 | 50,5 % | 90,8 % |
| v2 | Auxiliaires officiels §15 (D-11) | +10,8 | 45,3 | 50,2 % | 90,5 % |
| v3 | Inertie ADEME (M-8), échantillon v2 | +12,1 | 45,7 | 50,1 % | 90,3 % |
| v4 | Refroidissement §10 (D-20) | +12,9 | 45,9 | 49,8 % | 90,2 % |
| **v5** | **Aucun changement de moteur : évaluation sur l'échantillon test** | **+35,0** | **57,0** | **44,4 %** | **86,7 %** |
| **v6** | **Éclairage : heures Nh officielles par zone et par mois (§16.1), test** | **+33,3** | **56,3** | **44,9 %** | **87,0 %** |
| v7 | Moteur v1.1 avant réglage, calibration v3 (DPE v2.6) | +12,3 | — | 53,2 % | 93,2 % |
| v8 | Étapes A et B de la recalibration, calibration v3 | +5,9 | — | 54,8 % | 95,2 % |
| **v1.1** | **Mesure finale unique, test v2 (DPE v2.6)** | **+7,4** | **38,2** | **54,7 %** | **95,0 %** |
| v9 | Conformité v1.2 et calage Q1-Q4, calibration v3 | +2,8 | 35,7 | 56,8 % | 95,5 % |
| **v1.2** | **Mesure finale unique, nouveau test v3 (DPE v2.6)** | **+4,2** | **37,1** | **57,0 %** | **95,4 %** |

![Accord d'étiquette au fil des itérations. Jusqu'à la v4, mesure sur l'échantillon de
calibration ; v5 et v6 sur l'échantillon test indépendant ; v1.1 sur le test v2 et v1.2 sur le
test v3, limités aux DPE v2.6 (à droite du trait pointillé, non comparables terme à terme avec v5
et v6).](figures/iterations.svg)

Les lignes v7, v8 et v1.1 portent sur des échantillons limités à la version de méthode en
vigueur (v2.6) et ne se comparent pas directement aux lignes précédentes ; le §0 compare les
moteurs v1.0 et v1.1 sur les mêmes logements.

Les itérations v2 à v4 ajoutent des éléments officiels de la méthode. Chacune dégrade légèrement
les métriques de calibration, et elles ont été conservées par fidélité méthodologique. La v5
reprend exactement le moteur de la v4 : les bascules de convention faites depuis (défaut 2026,
prix de l'énergie, indexation des coûts) n'ont pas d'effet sur ces métriques, ce qui est vérifié
par une ré-exécution bit à bit de la v4.

## 5. Résultats de la campagne v5 (moteur v1.0, juillet-novembre 2026)

### 5.1 Vue d'ensemble

Voir le tableau du §0. Fichiers : `validation/report/results_v5_calibration.json` et
`results_v5_test.json`.

![Matrice de confusion des étiquettes sur le test indépendant (campagne v6), en part de
chaque étiquette observée. Les pointillés délimitent l'accord à ±1 classe. Effectifs dans
`results_v6_test.json`.](figures/confusion_test_v6.svg)

La masse au-dessus de la diagonale (prédit plus mauvais qu'observé) confirme un biais
systématique de surestimation, qui n'apparaît pas sur la calibration. Les effectifs bruts sont
dans `results_v5_test.json` et `results_v6_test.json`.

### 5.2 Effet de l'année d'établissement du DPE

| Année | Calibration n | biais | ±1 | Test n | biais | ±1 |
|---|---:|---:|---:|---:|---:|---:|
| 2021 | 1 608 | −7,4 | 90,1 % | 342 | +88,1 | 74,3 % |
| 2022 | 1 178 | +15,3 | 92,4 % | 1 862 | +40,2 | 86,1 % |
| 2023 | 525 | +32,0 | 89,1 % | 2 316 | +39,4 | 86,6 % |
| 2024 | 371 | +37,6 | 85,4 % | 2 581 | +37,7 | 85,9 % |
| 2025 | 831 | +41,4 | 82,9 % | 2 511 | +40,7 | 84,7 % |
| 2026 | 7 112 | +11,1 | 91,0 % | 1 884 | +3,7 | 93,6 % |

- Sur 2023-2026, les deux échantillons concordent année par année : le moteur ne se comporte pas
  différemment sur le test. **C'est la composition par année qui change le résultat global.**
- Les DPE de 2026 (convention 1,9) sont bien reproduits ; ceux de 2022-2025 (convention 2,3)
  sont surestimés d'environ 40 kWhep/m².
- Deux explications étaient possibles : des valeurs de la base recalculées après coup au
  coefficient 1,9, ou une évolution de la méthode entre versions. Le §5.4 tranche en faveur de
  la seconde. L'année 2021 (n = 342 au test) est trop peu représentée pour conclure.

### 5.3 Par énergie et par époque (test)

![Accord à ±1 classe sur le test indépendant (campagne v6), par époque de construction et
par énergie de chauffage. En bleu, les strates qui atteignent le critère de 90 %.](figures/within1_by_stratum_test_v6.svg)

| Énergie | n | Exact | ±1 | Part du parc diagnostiqué |
|---|---:|---:|---:|---:|
| Gaz naturel | 2 370 | 57,0 % | 93,2 % | 33,7 % |
| Fioul domestique | 1 979 | 51,3 % | 91,5 % | 11,0 % |
| Bois granulés | 2 376 | 45,8 % | 89,6 % | 2,4 % |
| Bois bûches | 2 393 | 41,6 % | 89,0 % | 6,5 % |
| **Électricité** | 2 378 | **27,7 %** | **71,2 %** | **46,4 %** |

| Époque | ±1 (test) | Biais (test) | Part du parc |
|---|---:|---:|---:|
| avant 1948 | 63,8 % | +110 | 34,3 % |
| 1948-1974 | 72,1 % | +81 | 23,6 % |
| 1975-2012 (6 tranches) | 88,8 à 96,2 % | +13 à +21 | 35,8 % |
| 2013-2021 | 86,9 % | +24 | 5,1 % |
| après 2021 | 86,0 % | +28 | 1,1 % |

C'est ce croisement qui explique les résultats repondérés : les segments les plus fréquents dans
le parc (électricité, bâti ancien) sont ceux où le moteur est le moins fidèle.

### 5.4 Analyse approfondie : version de méthode et usages (v2.1)

Les deux échantillons ont été enrichis par `numero_dpe` (`validation/enrich_sample.py`) avec la
version de méthode (`version_dpe`) et les consommations **par usage** en énergie finale et
primaire. Analyse : `validation/analyze_bias.py`, résultats agrégés dans
`validation/report/bias_analysis_v5.json`.

**1. Pas de recalcul rétroactif.** Pour l'éclairage, toujours électrique, le rapport EP/EF publié
donne le coefficient réellement appliqué : **2,3 pour les DPE de 2021 à 2025** et **1,9 pour
ceux de 2026**, à quelques dizaines d'exceptions près sur ~23 000 (DPE 2021-2022 à 1,0, une
quinzaine à 2,0, et 24 DPE de fin 2025 déjà à 1,9 dans la calibration). Le choix de la
convention selon la date du DPE est donc correct : appliquer à chaque DPE son coefficient
effectif ne change pas les métriques (test identique ; biais calibration 12,9 → 12,8).

**2. La rupture suit la version de méthode.** Biais Cep sur le test :

| Version | 1 / 1.1 (2021) | 2.1 | 2.2 | 2.3 | 2.4 | 2.5 | **2.6** (2026) |
|---|---:|---:|---:|---:|---:|---:|---:|
| n | 291 | 1 040 | 1 824 | 2 550 | 2 782 | 908 | 1 885 |
| Biais | +94 | +41 | +39 | +38 | +42 | +37 | **+4** |
| ±1 classe | 73 % | 87 % | 87 % | 86 % | 85 % | 85 % | **94 %** |

![Biais moyen de Cep par version de la méthode DPE, sur les deux échantillons (campagne
v6).](figures/bias_by_method_version_v6.svg)

Le biais est stable de la v2.1 à la v2.5 et tombe à la v2.6. À l'intérieur d'une même année, le
découpage par version donne les mêmes niveaux, et la calibration présente le même profil sur les
versions 2.3 à 2.5 (+34 à +46).

**3. L'enveloppe et les besoins ne sont pas en cause.** Rapport moteur/DPE sur le test :
déperditions totales (GV vs `deperditions_enveloppe`) **0,98 à 0,99** et besoin de chauffage
(vs `besoin_chauffage`) **1,03 à 1,05**, **identiques pour les versions 2.4, 2.5 et 2.6**. L'écart
se loge dans la chaîne qui passe du besoin à la consommation :

| Rapport moteur/DPE (énergie finale, test) | v2.4 | v2.5 | v2.6 |
|---|---:|---:|---:|
| Chauffage | 1,21 | 1,18 | 1,04 |
| ECS | 1,19 | 1,19 | 1,04 |
| Éclairage | 1,41 | 1,41 | 1,41 |
| Auxiliaires | 1,06 | 1,00 | 0,99 |

Pour un même besoin, les DPE des versions 2.4-2.5 publient environ 15 % de consommation de
chauffage et d'ECS en moins que le moteur, ceux de la version 2.6 à peine 4 %. Le rapport
consommation/besoin publié est stable pour le gaz (1,16-1,18) et le fioul (1,25-1,28) d'une
version à l'autre, mais pas pour le bois (bûches 1,03-1,06 en v2.4-2.5 contre 1,19 en v2.6) ni
pour l'ECS (1,47 contre 1,52). Ce n'est donc pas un coefficient global : il faut descendre au
**type de générateur** (champ `type_generateur_chauffage_principal`) et à la composition des
sous-populations (part des PAC dans « électricité », notamment).

**4. Un écart indépendant de la version : l'éclairage — corrigé en v6.** Le moteur comptait
2,7 kWh_ef/m² contre 1,9 publié, dans toutes les versions et pour toutes les énergies (+41 %).
Cause : une durée « moyenne nationale » de 2 123 h, alors que le §16.1 de l'annexe 1 (p.102-103)
tabule les heures de fonctionnement par zone et par mois, de 1 445 à 1 566 h/an. Avec la table
officielle, 0,9 × 1,4 × 1 500 / 1 000 = 1,89 kWh/m² en H1a, et le rapport moteur/DPE tombe à
**1,000-1,007** sur les deux échantillons (`bias_analysis_v6.json`). Effet sur les métriques :
voir la v6 du §0 (environ −1,7 kWhep/m²).

**Lecture.** Le moteur a été calé, sans que ce soit voulu, sur des DPE de la version de méthode
2.6 (2026), qui est la version en vigueur et donc **celle que l'outil doit reproduire**. Sur ces
DPE, il tient le critère sur données indépendantes (échantillon équilibré). Les DPE établis
avec les versions antérieures des logiciels ne sont pas reproduits aussi bien. Il reste une
faiblesse réelle, qui ne dépend pas de la version : une fois repondérés selon le parc, même les
DPE v2.6 restent sous le seuil (86,3 %), à cause du bâti ancien et de l'électricité.

## 6. Autres campagnes (échantillons « ordre du jeu », rejouées le 18/12/2026)

Ces campagnes n'ont **pas** encore d'échantillon test indépendant. Leurs chiffres sont donc à lire
comme des résultats de calibration.

- **Appartements** (D-18, 8 895 DPE) : biais −0,2 kWhep/m², exact 45,0 %, ±1 classe 87,9 %,
  après calibration poste à poste des conventions de reconstruction.
- **Confort d'été passif** (annexe 9, D-19) : sur les DPE ≥ 2025, version de la grille en
  vigueur, maisons 95,5 % d'accord exact (n = 7 943), appartements 91,0 % (n = 4 284). Grille
  officielle reproduite, sans calibration.
- **Refroidissement** (§10, D-20, 2 383 maisons climatisées), rejoué avec le moteur v1.1
  (`results_cooling_v2.json`) : besoin de froid +3 % (biais +47 kWh/an, MAE 678 ; v1.0 : −13 %),
  conso EP +51 % (+202 kWhep/an ; v1.0 : +28 %). Le coefficient solaire recalé (0,62) augmente
  les apports d'été : le besoin moyen est désormais juste, mais les écarts par zone restent de
  signe opposé (H1-H2c sous-estimés de 18 à 34 %, H2d et H3 surestimés de 15 à 18 %), et la
  consommation, déjà majorée par l'hypothèse d'une surface refroidie totale, l'est davantage.
  Aucun réglage n'a été fait sur ce poste, qui ne compte pas dans l'étiquette des maisons non
  climatisées.
- **Confort d'été** rejoué avec le moteur v1.1 (`results_summer_comfort_v2.json`,
  `results_summer_comfort_apartments_v2.json`) : résultats identiques, l'indicateur de
  l'annexe 9 ne dépendant pas du coefficient solaire.

## 7. Analyse et suites

**Ce que la v5 change.** La calibration de juillet a été réglée sur un échantillon dominé par les
DPE de version 2.6. Elle reproduit bien cette version (en vigueur), moins bien les versions
antérieures, et reste faible sur le bâti ancien et l'électricité une fois repondérée. Le constat
d'audit (« calibration et évaluation sur le même échantillon ») est confirmé, et l'analyse par
version (§5.4) en donne la cause.

**Protocole retenu pour la prochaine calibration (v1.1), annoncé ici avant de la faire :**

1. **Référence de validation : les DPE de la version de méthode en vigueur** (2.6 aujourd'hui,
   la suivante quand elle sera majoritaire), puisque l'outil affiche l'étiquette selon la
   réglementation du jour. Les métriques des versions antérieures restent publiées, à titre
   d'information.
2. **Calibration** sur un nouvel échantillon tiré au hasard (`--random`), limité à cette
   version et disjoint des échantillons existants. Aucun réglage n'utilise le test v1.
3. **Une seule mesure finale**, sur le sous-ensemble v2.6 du test v1 et sur un test v2 tiré de
   la même façon, une fois tous les changements de la v1.1 intégrés.
4. **Critères inchangés** (§7.2 du brief : 60 % exact, 90 % à ±1 classe), publiés **bruts et
   repondérés** selon le parc, avec leurs intervalles de confiance.

Les résultats de la v1.0 (§0) restent la référence publiée jusqu'à cette mesure.

**Suites, par ordre de priorité** (l'éclairage, ex-priorité 1, est corrigé en v6) :
1. **Appliquer le protocole ci-dessus** : nouvel échantillon de calibration aléatoire limité
   à la version en vigueur, puis une seule mesure finale.
2. **Électricité et bâti d'avant 1975** : analyse par type de générateur (part des PAC, joule,
   ECS électrique) et leviers v1.1 de l'audit (matériau des murs, ponts thermiques linéiques,
   inertie Th-I).
3. **Versions antérieures** : comprendre ce qui change dans la chaîne de génération entre les
   versions 2.5 et 2.6 (notes de version des logiciels, contrôles de cohérence ADEME), pour
   documenter l'écart plutôt que le corriger.
4. **Publier les chiffres complets** (calibration, test, version en vigueur, brut et repondéré)
   dans le README et l'app : fait pour la v1.0.

**Critère exact (60 %).** Il reste hors d'atteinte (44 % au test). La v1 l'attribuait à un manque
d'information du mapping, et cette explication tient toujours en partie. Mais le biais
systématique du §5.2 montre qu'il y a aussi un écart de modèle à corriger avant de conclure.

## 8. Reproductibilité

```bash
# échantillons (≈ 5 min chacun ; données jamais committées)
python validation/download_dpe.py --out data/dpe_sample_v2.jsonl
python validation/download_dpe.py --random --out data/dpe_test_v1.jsonl \
    --exclude data/dpe_sample.jsonl data/dpe_sample_v2.jsonl
python validation/stratum_counts.py              # effectifs du parc par strate (≈ 2 min)

# campagne v5
python validation/run_validation.py --sample data/dpe_test_v1.jsonl \
    --out validation/report/results_v5_test.json --bootstrap 1000 \
    --weights validation/report/stratum_counts_maisons.json --by-year

# analyse par version de méthode et par usage (§5.4, ≈ 4 min d'enrichissement)
python validation/enrich_sample.py data/dpe_test_v1.jsonl data/dpe_sample_v2.jsonl
python validation/analyze_bias.py data/dpe_test_v1.jsonl data/dpe_sample_v2.jsonl \
    --out validation/report/bias_analysis_v5.json

# recalibration v1.1 (§9 ; plan : docs/recalibration_v1.1.md)
python validation/download_dpe.py --random --method-version 2.6 --per-stratum 30 \
    --out data/dpe_calib_v3.jsonl \
    --exclude data/dpe_sample.jsonl data/dpe_sample_v2.jsonl data/dpe_test_v1.jsonl data/dpe_apartments.jsonl
python validation/enrich_sample.py data/dpe_calib_v3.jsonl
python validation/diagnose_components.py data/dpe_calib_v3.jsonl \
    --out validation/report/diagnosis_calib_v3_baseline.json
python validation/diagnose_envelope.py data/dpe_calib_v3.jsonl \
    --out validation/report/diagnosis_envelope_calib_v3.json
python validation/fit_quality_labels.py data/dpe_calib_v3.jsonl \
    --out validation/report/quality_label_factors_v3.json          # étape A (M-14)
python validation/recalibrate_grid.py data/dpe_calib_v3.jsonl \
    --weights validation/report/stratum_counts_maisons.json \
    --out validation/report/recalibration_v1.1_grid.json           # étape B

# mesure finale v1.1 (test v2 tiré après la calibration ; sous-ensemble v2.6 du test v1)
python validation/download_dpe.py --random --method-version 2.6 --per-stratum 30 \
    --out data/dpe_test_v2.jsonl --exclude data/dpe_calib_v3.jsonl data/dpe_sample.jsonl \
    data/dpe_sample_v2.jsonl data/dpe_test_v1.jsonl data/dpe_apartments.jsonl
python validation/subset_by_method_version.py data/dpe_test_v1.jsonl \
    --version 2.6 --out data/dpe_test_v1_v26.jsonl
python validation/run_validation.py --sample data/dpe_test_v2.jsonl \
    --out validation/report/results_v8_final_test_v2.json --bootstrap 1000 \
    --weights validation/report/stratum_counts_maisons.json
python validation/run_validation.py --sample data/dpe_test_v1_v26.jsonl \
    --out validation/report/results_v8_final_test_v1_v26.json --bootstrap 1000 \
    --weights validation/report/stratum_counts_maisons.json

# campagnes confort d'été et refroidissement (§6)
python validation/run_summer_comfort.py --out validation/report/results_summer_comfort_v2.json
python validation/run_summer_comfort.py --sample data/dpe_apartments.jsonl \
    --out validation/report/results_summer_comfort_apartments_v2.json
python validation/run_cooling_validation.py --out validation/report/results_cooling_v2.json

# v1.2 (§9 bis ; plan : docs/plan_validation_v1.2.md)
python validation/diagnose_dhw_aux.py data/dpe_calib_v3.jsonl \
    --out validation/report/diagnosis_dhw_aux_calib_v3_v12.json
python validation/calibrate_v12.py data/dpe_calib_v3.jsonl \
    --out validation/report/calibration_v1.2_grid.json            # Q1-Q4
python validation/run_validation.py --sample data/dpe_calib_v3.jsonl \
    --out validation/report/results_v9_calib_v3_v12.json
python validation/download_dpe.py --random --method-version 2.6 --per-stratum 30 --fetch-size 250 \
    --out data/dpe_test_v3.jsonl --exclude data/dpe_sample.jsonl data/dpe_sample_v2.jsonl \
    data/dpe_test_v1.jsonl data/dpe_test_v1_v26.jsonl data/dpe_test_v2.jsonl \
    data/dpe_calib_v3.jsonl data/dpe_apartments.jsonl
python validation/enrich_sample.py data/dpe_test_v3.jsonl
for t in test_v2 test_v3; do
  python validation/run_validation.py --sample data/dpe_$t.jsonl \
      --out validation/report/results_v9_final_$t.json --bootstrap 1000 \
      --weights validation/report/stratum_counts_maisons.json
done

# figures et rendu HTML de cette note (à partir des seuls fichiers committés)
pip install -r validation/requirements.txt
python validation/make_figures.py
quarto render validation/report        # -> validation/report/_site/note_validation.html
```

Note : la base ADEME évolue (nouveaux DPE, mises à jour). Un nouveau tirage ne redonnera pas
exactement les mêmes lignes ; les fichiers de résultats committés font foi pour cette note.

## 9. Recalibration v1.1 (27/11/2026)

**Échantillons.** Calibration v3 : 11 192 maisons, tirage aléatoire, 100 % DPE v2.6, disjoint de
tous les échantillons existants (`download_dpe.py --random --method-version 2.6`). Test v2 :
8 096 maisons tirées de la même façon après la calibration, en excluant aussi la calibration v3
(effectif plus faible : certaines strates rares étaient épuisées), dont 8 046 évaluées (50 rejets
pour surface hors bornes).

**Diagnostic avant réglage.** Deux outils comparent le moteur et le DPE étape par étape :
`diagnose_components.py` (déperditions, besoins, consommation) et `diagnose_envelope.py`
(déperditions **par poste** et apports, publiés par l'ADEME). Avant 1975, l'écart naissait dans
l'enveloppe, et plus précisément dans la traduction des étiquettes de qualité d'isolation en U :
une toiture d'avant 1975 « insuffisante » était traitée comme non isolée (165 W/K contre 78 W/K
publiés), un plancher bas « insuffisant » sous-estimé de 40 %.

**Étape A — entrées (M-14).** Un facteur par paroi, étiquette et époque recale le U du mapping sur
les déperditions par poste publiées (calibration v3, jamais la consommation). ±1 classe de
calibration : 93,2 → 94,8 % brut, 86,1 → 89,9 % repondéré.

**Étape B — conventions du moteur.** Grille de 100 essais dans des plages sourcées : surface de
baies 0,133-0,211 (moitié haute de la plage sourcée 0,084-0,211, surface implicite des DPE ;
repère RE2020 art. 23-II), coefficient solaire
0,45-0,62 (coefficients C1 §18.5), pondération des chaudières 0,10-0,30 (profil §13.2.1.1).
Seul le coefficient solaire agit ; retenu à 0,62 (écart au plan, §0). Calibration v3 finale :
±1 classe 95,2 % brut, 90,5 % repondéré, biais +5,9.

**Effets annexes.** Le coefficient solaire agit aussi sur le refroidissement (D-20) : campagne
rejouée en v4.1 (§6), besoin de froid juste en moyenne, consommation plus majorée. Le confort
d'été n'en dépend pas (résultats identiques).
Le U par défaut d'un mur ancien non isolé de matériau inconnu passe de 2,0 à 1,7 dans
l'application (U implicite des murs « insuffisants » d'avant 1975 après l'étape A).

**Limites et suites.** L'accord exact plafonne vers 55 % : la note v1 l'attribuait à un manque
d'information, et c'est désormais l'explication principale, l'enveloppe et les besoins étant
alignés sur le DPE en moyenne. Électricité : ECS électrique (×1,10) et auxiliaires (×0,86) à
confronter aux formules officielles. Les seuils officiels des étiquettes de qualité (annexe 8.2
de l'arrêté DPE) restent à relire pour confronter le calage M-14.

Fichiers : `results_v7_calib_v3_baseline.json`, `results_v7_calib_v3_stepA.json`,
`quality_label_factors_v3.json`, `recalibration_v1.1_grid.json`, `results_v8_calib_v3_final.json`,
`results_v8_final_test_v2.json`, `results_v8_final_test_v1_v26.json`,
`results_v8_v10engine_test_v2.json`, diagnostics `diagnosis_*_calib_v3*.json`. Les deux mesures
finales ont été ré-exécutées le 18/12/2026 à partir des commandes du §8 : résultats identiques
aux fichiers committés.

## 9 bis. Version 1.2 : conformité du moteur (18/12/2026)

**Diagnostic avant tout changement.** La v4 laissait deux pistes ouvertes : l'eau chaude et les
auxiliaires électriques. `diagnose_dhw_aux.py` compare moteur et DPE par équipement, sur la
calibration v3. Le total semblait juste (eau chaude ×1,02), mais il masquait des erreurs qui se
compensaient :
- eau chaude des PAC double service : ×3,39 (630 logements) ;
- eau chaude des chaudières fioul et bois : ×0,70 à ×0,89 ;
- auxiliaires de la ventilation mécanique sur conduit existant : ×0,21 à ×0,27.

**Changements conformes à la méthode, sans paramètre libre :**
- C1 Ujn : table officielle des fenêtres avec fermetures (transcription vérifiée ligne à ligne,
  59 lignes) ;
- C2 COP des PAC double service (§14.2) ;
- C3 ballons électriques : coefficient Cr par type et volume, numérateur 1,08 pour la
  catégorie C, chauffe-eau instantané sans pertes de stockage ;
- C4 production mixte par chaudière (§14.1.2) : rendement à pleine charge, pertes à l'arrêt et
  veilleuse des tables par défaut (§13.2.2), pertes du ballon (§11.6.1) ;
- libellés M-15 et M-16.

**Valeurs par défaut calées (Q1 à Q4).** Ni l'ADEME ni le formulaire ne donnent le type des volets
ni le volume des ballons. Ces valeurs sont calées sur des grandeurs intermédiaires publiées par
les DPE, jamais sur la consommation ni l'étiquette :

| Valeur par défaut | Retenu | Grandeur de calage |
|---|---|---|
| ΔR des volets | 0,08 m²·K/W | déperditions des baies |
| Ballon électrique | 200 l | eau chaude, ballons de catégorie inconnue |
| Chaudière gaz | pas de ballon | eau chaude |
| Chaudière fioul ou bois | 75 l | eau chaude |

Pour les volets, la plus petite colonne de la table l'emporte : la surface de baies calée en v1.1
avec Uw a déjà absorbé une partie de l'effet des volets, et le plan la gardait figée.

**Après correction**, rapports moteur / DPE sur la calibration :
- eau chaude des PAC double service : 1,11 ;
- eau chaude des chaudières fioul : 0,95 à 1,00 ; chaudières bois : 0,93 à 0,94 ;
- eau chaude des chaudières gaz : 0,88 à 0,92 ;
- ventilation sur conduit existant : 0,96 à 1,03.

Résultat sur la calibration : accord exact 54,8 → 56,8 %, biais +5,9 → +2,8.

**Écarts qui restent :**
- ventilation sans libellé : ×0,36 sur 416 logements ;
- accumulateurs gaz : traités comme des chauffe-eau gaz ;
- productions couplées à l'effet Joule, à un réseau de chaleur ou à un poêle : traitement de la
  v1.1 (D-28).

**Mécanique du tirage.** L'ordre aléatoire de l'API ADEME (`sort=_rand`) est toujours le même. Le
premier tirage du test v3 n'a donc gardé que 761 lignes, les autres étant déjà dans d'autres
échantillons, et il a été jeté. Le tirage retenu lit 250 lignes par strate au lieu de 60
(`--fetch-size`) ; le moteur n'est pas concerné.

**Recherche R1 et R2** (après la mesure finale, sans effet sur elle) :

- **R1 — Seuils officiels des étiquettes de qualité face à M-14.** Source : arrêté DPE du
31/03/2021, annexe 8 §2.3, JORF n° 87 du 13/04/2021, texte 28, p.28 du fac-similé. Les seuils
sont encodés dans `tables/quality_label_bands.json`, qui sert à la validation seulement.
`validation/check_quality_bands.py` mesure, sur la calibration v3, la part des logements dont le
U utilisé par le moteur tombe dans la bande officielle de son étiquette
(`quality_bands_check_calib_v3.json`).

Ce qui est cohérent :
- les étiquettes « insuffisante » et « très bonne » : 94 à 100 % des logements dans la bande ;
- les menuiseries « bonne », « insuffisante » et « très bonne » : 100 %.

Ce qui est hors bande (part dans la bande, sans M-14 → avec M-14) :
- murs « moyenne » : U médian 0,42, sous la bande 0,45-0,65 (47 → 19 %) ;
- planchers bas « moyenne » : U médian 0,83, au-dessus de la bande (52 → 6 %). Le facteur M-14
  du plancher bas compense aussi le traitement Ue du sol (M-7) : son U « apparent » n'est pas
  directement comparable ;
- combles perdus « bonne » : U 0,25 pour une bande de 0,15 à 0,2 (0 → 11 %). L'écart vient de
  la ligne de départ M-2, pas de M-14 ;
- menuiseries « moyenne » : Uw 3,1 pour une bande de 2,2 à 3 (0 %). C'est la valeur par défaut
  du double vitrage ancien.

Conclusion : M-14 recale les déperditions par paroi en moyenne. Il ne respecte pas les bandes
pour l'étiquette « moyenne », signe que cette étiquette regroupe des logements plus hétérogènes
que le reste. Pistes pour la v1.3, chacune à caler selon un nouveau plan :
- borner les U de M-14 à la bande de leur étiquette ;
- corriger les lignes de départ des combles perdus « bonne » et des menuiseries « moyenne ».

- **R2 — Ensoleillement d'été (D-20).** Le §6.1 calcule les apports solaires d'été comme ceux de
l'hiver : As_fr_j = 1000·Sse_j·E_fr_j. La surface sud équivalente Sse_j (coefficients C1
mensuels, masques) est la même ; seul l'ensoleillement E_fr_j change. Le moteur suit déjà cette
structure : C1 d'été rapportés au C1 d'hiver, même coefficient de captation. Un coefficient
propre à l'été ne serait donc pas une mise en conformité mais un réglage, et il n'est pas adopté.
La surestimation du besoin de froid en zone chaude (+15 à +18 %) reste un écart documenté
(D-20). Elle vient du coefficient de captation unique calé sur l'hiver.

Fichiers : `diagnosis_dhw_aux_calib_v3_v11.json`, `diagnosis_dhw_aux_calib_v3_v12.json`,
`calibration_v1.2_grid.json`, `results_v9_calib_v3_v12.json`, `results_v9_final_test_v2.json`,
`results_v9_final_test_v3.json`.

## 9 ter. Probabilités d'étiquette (18/12/2026)

L'app affiche maintenant la probabilité de chaque classe chez un diagnostiqueur (D-29).

**Méthode.** Le modèle est mesuré, sans réglage à la main. Le plan a été écrit avant le calage
(`docs/plan_incertitude_etiquette.md`) :
- 99 quantiles du rapport Cep_DPE / Cep_moteur, calculés sur la calibration v3 ;
- 25 groupes, par époque de construction et énergie de chauffage ;
- une vérification unique sur le test v3.

| Critère, fixé à l'avance | Cible | Test v3 |
|---|---|---|
| Probabilité de l'étiquette la plus probable : annoncée et observée | écart ≤ 3 points | 60,3 % contre 57,8 % ✔ |
| Couverture de l'intervalle à 80 % du Cep | 75 à 85 % | 79,6 % ✔ |
| Score logarithmique | meilleur que le modèle naïf | −1,00 contre −1,22 ✔ |

**Diagramme de fiabilité.** Les probabilités sont légèrement optimistes quand le modèle est très
sûr de lui : 90 % annoncés, 85 % observés.

![Probabilité annoncée de l'étiquette la plus probable et part de maisons où elle est exacte, par
tranche de probabilité (test v3). Source :
`label_uncertainty_check_test_v3.json`.](figures/label_uncertainty_reliability_test_v3.svg)

Fichiers : `tables/label_uncertainty.json`, `label_uncertainty_check_test_v3.json`.

## 10. Historique

- **v1 (04/07/2026)** : itérations 1 à 6, ±1 classe 90,8 % sur l'échantillon de calibration ;
  critère déclaré atteint.
- **v2 (25/11/2026)** : chapitres v2 à v4, échantillon test indépendant, bootstrap,
  repondération ; critère **non atteint** sur données indépendantes (86,7 %).
- **v2.1 (25/11/2026)** : analyse par version de méthode et par usage ; pas de recalcul
  rétroactif ; critère atteint sur les DPE en version actuelle (93,6 %, brut) mais pas une fois
  repondéré (86,3 %) ; écart d'éclairage constant de +41 % identifié.
- **v2.2 (25/11/2026)** : éclairage corrigé (heures officielles du §16.1) ; campagne v6 : test
  ±1 classe 87,0 %, biais +33,3 ; DPE v2.6 du test 93,6 %, biais +2,3.
- **v3 (26/11/2026, version finale v1.0)** : figures (`validation/make_figures.py`), rendu Quarto
  publié avec l'application, protocole de la calibration v1.1 annoncé à l'avance (§7). Aucun
  changement de moteur ni de chiffre.
- **v4 (27/11/2026, v1.1)** : recalibration selon le protocole (§9) ; test v2 indépendant :
  ±1 classe 95,0 % brut, 89,4 % repondéré, exact 54,7 %, biais +7,4.
- **v4.1 (18/12/2026)** : figures de la v1.1 (matrice de confusion, comparaison v1.0/v1.1 par
  strate, point v1.1 des itérations), mapping M-12 à M-14 décrit au §3, commandes de la
  recalibration au §8 (`subset_by_method_version.py` pour le sous-ensemble v2.6 du test v1),
  campagnes confort d'été et refroidissement rejouées (§6), sections 9 et 10 remises dans
  l'ordre. Aucun changement de moteur ni de chiffre de la v4.
- **v5 (18/12/2026, v1.2)** :
  - conformité du moteur pour les volets (Ujn) et l'eau chaude sanitaire (§9 bis) ;
  - mesure finale unique sur le test v2 et sur un nouveau test v3 ;
  - test v3 : ±1 classe 95,4 % brut et 89,8 % repondéré, exact 57,0 %, biais +4,2.
- **v5.1 (18/12/2026)** : probabilités d'étiquette mesurées et vérifiées sur le test v3 (§9 ter) ;
  figures de la v1.2 : matrice de confusion du test v3, accord exact v1.1/v1.2 par strate,
  diagramme de fiabilité, point v1.2 dans l'historique des itérations.
