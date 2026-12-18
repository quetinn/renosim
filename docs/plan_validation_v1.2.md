# Plan de validation v1.2 (préparé le 18/12/2026)

Ce document fixe, **avant tout changement du moteur**, ce que la v1.2 modifie, ce qui peut être
calé et sur quoi, et comment se fait la mesure finale. Il reprend le protocole de la v1.1
(`docs/recalibration_v1.1.md`) : calage sur l'échantillon de calibration seulement, une seule
mesure finale, pas de retour en arrière. Il ne sera modifié que pour consigner des résultats.

Source des formules : annexe 1 de l'arrêté du 31 mars 2021, méthode 3CL-DPE 2021 (texte de la
version d'octobre 2021, relu le 18/12/2026 ; numéros de paragraphe de cette version). La version
consolidée citée dans les tables n'a pas pu être rouverte (Légifrance et rt-re-batiment
inaccessibles aux outils) ; les paragraphes utilisés ci-dessous n'ont pas été modifiés depuis
à notre connaissance, point à revérifier sur la version consolidée avant publication.

## 1. Échantillons

| Rôle | Fichier (non versionné) | Usage |
|---|---|---|
| Calibration v3 | `data/dpe_calib_v3.jsonl` (+ `.extra.jsonl`) | diagnostic et calage des paramètres du §4 |
| Test v2 | `data/dpe_test_v2.jsonl` | mesure finale, comparaison appariée v1.1 / v1.2 (déjà mesuré une fois avec la v1.1, jamais utilisé pour régler) |
| Test v3 | à tirer **au moment de la mesure finale**, même commande que la calibration v3, en excluant tous les échantillons existants | mesure finale sur données jamais vues |

## 2. Mesure de départ (moteur v1.1, 0.8.0)

- Mesure finale v1.1 sur le test v2 : `validation/report/results_v8_final_test_v2.json`.
- Calibration v3 avec le moteur v1.1 : `validation/report/results_v8_calib_v3_final.json`.
- Diagnostic ECS et auxiliaires par équipement (`validation/diagnose_dhw_aux.py`) :
  `validation/report/diagnosis_dhw_aux_calib_v3_v11.json`. Rapports moteur / DPE (énergie
  finale) :

| Équipement d'ECS (calibration v3) | Lignes | Moteur / DPE |
|---|---:|---:|
| Ballon électrique vertical, catégorie B | 3 636 | 0,97 |
| Chaudière gaz à condensation | 1 550 | 1,09 |
| Ballon électrique vertical, catégorie inconnue | 1 081 | 1,00 |
| Ballon électrique vertical, catégorie C | 920 | 1,11 |
| **PAC double service** | 630 | **3,39** |
| Chauffe-eau thermodynamique (air extérieur, ambiant, extrait) | 1 233 | 0,98 à 1,11 |
| Chaudières fioul (standard, basse température, condensation, classique) | 1 077 | 0,80 à 0,89 |
| Chaudière bois granulés | 181 | 0,70 |
| Ballon électrique horizontal | 124 | 0,86 |

ECS au total ×1,02, auxiliaires au total ×0,99. Écarts d'auxiliaires notables : ventilation
« mécanique sur conduit existant » ×0,21 à ×0,27 et libellé absent ×0,36 (mapping) ; PAC
air/air ×0,70 à ×0,83 ; chaudières fioul classiques ×1,14 à ×1,19.

## 3. Changements de conformité (sans paramètre libre)

Chacun suit le texte officiel ; il est gardé quel que soit son effet sur les métriques.

| # | Changement | Référence | Effet attendu |
|---|---|---|---|
| C1 | **Ujn** : U des baies avec fermetures = Ujn lu dans la table officielle (interpolation sur Uw) à partir de ΔR | §3.3.3 (p.30-32) ; « si présence de protections, Ubaie = Ujn » (§3.3) | baisse des déperditions des baies équipées de volets |
| C2 | **ECS par PAC double service** : Iecs = 1/(Rd·COP), COP de la table 14.2 (H1-H2 : 2 / 2,1 / 2,3 ; H3 : 2,3 / 2,4 / 2,6 selon la période), sans pertes de stockage séparées | §14.2 (p.95) | corrige l'écart ×3,4 |
| C3 | **Ballons électriques** : Cr selon le type (horizontal, vertical catégorie B, C, inconnue) et le volume ; numérateur 1,08 de Rs pour la catégorie C ; chauffe-eau électrique instantané sans pertes de stockage | §11.6.2-11.6.3 (p.75), §12.4.1 (p.77) | ballons C et horizontaux |
| C4 | **ECS par chaudière (production mixte)** : Rg·Rs = 1 / (1/Rpn + (1790·QP0 + Qg,w)/Becs + 6970·0,5·Pveil/Becs), Rpn, QP0 et Pveil des tables par défaut des chaudières gaz et fioul ; pertes d'un ballon d'accumulation Qg,w = 67 662·Vs^0,55 (et non plus la formule des ballons électriques) ; accumulateur gaz §14.1.3 | §14.1.2-14.1.3, §11.6.1, §13.2.2 | chaudières gaz, fioul, bois |
| M-15 | Mapping (validation seulement) : libellés « PAC double service », « chauffe-eau électrique instantané », catégories de ballons, « accumulateur gaz », « ventilation mécanique sur conduit existant » (traitée comme une VMC simple flux autoréglable de la période indiquée) | — | lecture plus fidèle des DPE |
| M-16 | Mapping : `protection_solaire_exterieure = 1` lu comme présence de fermetures pour Ujn (C1) | — | — |

## 4. Paramètres autorisés à bouger (calés sur la calibration v3, jamais sur un test)

Les données ADEME ne donnent ni le type de fermeture, ni la présence ou le volume d'un ballon.
Ces entrées inconnues reçoivent une valeur par défaut, calée comme à l'étape A de la v1.1 :
**sur une grandeur intermédiaire publiée par les DPE, jamais sur la consommation totale ni
l'étiquette.**

| # | Paramètre | Plage autorisée | Source de la plage | Calé sur |
|---|---|---|---|---|
| Q1 | ΔR des fermetures quand le type est inconnu | 0,08 ; 0,15 ; 0,19 ; 0,25 m²·K/W | les quatre colonnes de la table §3.3.3 | `deperditions_baies_vitrees` des logements avec protections (rapport moteur / DPE le plus proche de 1) |
| Q2 | Volume par défaut d'un ballon électrique | 100 à 300 l (pas de 50 l) | classes de volume de la table Cr §11.6.2 | `conso_ecs_ef` des ballons électriques verticaux de catégorie inconnue |
| Q3 | Ballon d'une production mixte par chaudière gaz : absent ou volume | absent ; 75 à 200 l (pas de 25 l) | §11.6 : « s'il n'y a pas de stockage, Qg,w = 0 » ; volumes usuels des ballons de chaudière | `conso_ecs_ef` des chaudières gaz |
| Q4 | Idem pour les chaudières fioul et bois | idem | idem | `conso_ecs_ef` des chaudières fioul et bois |

Règle de choix : rapport agrégé moteur / DPE le plus proche de 1 ; à 0,01 près, la valeur la
plus simple (absence de ballon, puis le plus petit volume). Chaque essai est journalisé dans
`validation/report/calibration_v1.2_grid.json`.

Rien d'autre ne bouge : les constantes calées en v1.1 (coefficient solaire 0,62, facteurs M-14,
surface de baies, pondération des chaudières) restent figées.

## 5. Recherche, sans effet sur la mesure finale

- **R1. Annexe 8.2 face à M-14** : confronter les facteurs empiriques d'étiquette de qualité
  d'isolation (M-14) aux seuils officiels de l'annexe 8.2 de l'arrêté DPE, si le texte peut
  être relu. Conclusion consignée dans la note, sans recalage.
- **R2. Coefficient solaire d'été (D-20)** : calculer les C1 officiels de mai à septembre
  (§18.5) et mesurer leur effet sur la campagne refroidissement. Adopté seulement si le texte
  impose des C1 mensuels pour le besoin de froid ; dans ce cas c'est un changement de
  conformité (comme C1-C4).

## 6. Méthode et mesure finale

1. Coder C1 à C4, M-15 et M-16, avec tests calculés à la main.
2. Diagnostic sur la calibration v3 (`diagnose_dhw_aux.py`, `diagnose_envelope.py`,
   `run_validation.py`), puis calage de Q1 à Q4 selon le §4.
3. Consigner les résultats de calibration dans ce document (§7), **avant** la mesure finale.
4. **Mesure finale, une seule fois** : test v2 (apparié avec la v1.1) et test v3 tiré à ce
   moment ; métriques brutes et repondérées selon le parc, intervalles bootstrap (1 000
   tirages, graine 2026). Aucun retour en arrière.
5. Note de validation v5, chiffres de l'app et du README, nouvelle version du moteur.

## 7. Résultats sur la calibration (consignés avant la mesure finale, 18/12/2026)

### 7.1 Calage Q1 à Q4 (`validation/calibrate_v12.py`, `validation/report/calibration_v1.2_grid.json`)

| # | Grandeur de calage | Grille (rapport moteur / DPE) | Retenu |
|---|---|---|---|
| Q1 | Déperditions baies + portes, 5 666 logements à protections | sans fermeture 1,038 ; 0,08 → 0,941 ; 0,15 → 0,887 ; 0,19 → 0,868 ; 0,25 → 0,821 | **0,08** |
| Q2 | ECS des ballons verticaux de catégorie inconnue (1 081) | 100 l 0,890 ; 150 l 0,908 ; 200 l 0,996 ; 250 l 1,064 ; 300 l 1,147 | **200 l** (inchangé) |
| Q3 | ECS des chaudières gaz (1 979) | sans ballon 0,909 ; 75 l 1,299 ; 100 l 1,366 | **sans ballon** |
| Q4 | ECS des chaudières fioul et bois (1 271) | sans ballon 0,741 ; 75 l 0,982 ; 100 l 1,023 | **75 l** |

Observation sur Q1 : sans fermeture, les logements à protections sont surestimés (×1,038) et les
autres sous-estimés (×0,966). L'écart va dans le sens attendu : le DPE applique bien Ujn aux baies
protégées. Mais la surface de baies calée en v1.1 sur l'ensemble des logements (avec Uw) a déjà
absorbé une partie de l'effet. La plus petite colonne de la table est donc retenue ; il faudrait
recaler la surface de baies pour aller plus loin. Ce n'est pas fait, car le plan la fige (§4).

### 7.2 Effet sur la calibration v3 (11 135 logements)

| | v1.1 (`results_v8_calib_v3_final.json`) | v1.2 (`results_v9_calib_v3_v12.json`) |
|---|---:|---:|
| Biais Cep (kWhep/m²) | +5,9 | +2,8 |
| MAE (kWhep/m²) | 36,8 | 35,7 |
| MAPE | 22,5 % | 21,0 % |
| Accord exact d'étiquette | 54,8 % | 56,8 % |
| Accord à ±1 classe | 95,2 % | 95,5 % |

Rapports moteur / DPE (`diagnosis_dhw_aux_calib_v3_v12.json`), avant → après :
- ECS par PAC double service : 3,39 → 1,11.
- ECS des ballons de catégorie C : 1,11 → 0,98 ; ballons horizontaux : 0,86 → 0,99.
- ECS des chaudières fioul : 0,80-0,89 → 0,95-1,00 ; chaudières bois : 0,70-0,76 → 0,93-0,94.
- ECS des chaudières gaz : 1,03-1,09 → 0,88-0,92.
- Auxiliaires de la ventilation mécanique sur conduit existant : 0,21-0,27 → 0,96-1,03 ; VMC double
  flux à partir de 2013 : 1,44 → 0,98.
- ECS au total : 1,018 → 0,959 ; auxiliaires au total : 0,989 → 1,001.

Écarts qui restent :
- Ventilation sans libellé : ×0,36, sur 416 logements, non traitée faute d'information.
- Chaudières gaz : ×0,9 ; la formule officielle est appliquée sans réglage.
- R1 et R2 (§5) : traités après la mesure finale, voir la fin du §8.

## 8. Mesure finale (18/12/2026, une seule fois, moteur 0.10.0)

Échantillons :
- Test v2 : 8 046 maisons évaluées, déjà mesurées avec la v1.1, ce qui permet une comparaison
  appariée.
- Test v3 : tiré ce jour, 10 190 maisons évaluées (10 238 tirées), toutes en DPE v2.6, aucun
  recouvrement avec les autres échantillons.

Commande du tirage :

```bash
python validation/download_dpe.py --random --method-version 2.6 --per-stratum 30 --fetch-size 250 \
    --out data/dpe_test_v3.jsonl --exclude data/dpe_sample.jsonl data/dpe_sample_v2.jsonl \
    data/dpe_test_v1.jsonl data/dpe_test_v1_v26.jsonl data/dpe_test_v2.jsonl data/dpe_calib_v3.jsonl \
    data/dpe_apartments.jsonl
python validation/enrich_sample.py data/dpe_test_v3.jsonl
```

**Écart à la commande du §1 :** `--fetch-size 250`.
- L'ordre `sort=_rand` de l'API est pseudo-aléatoire mais fixe. Les 60 premières lignes de chaque
  strate étaient donc presque toutes déjà dans la calibration ou dans les tests précédents : le
  premier tirage n'a gardé que 761 lignes, et il a été jeté.
- Ce paramètre ne touche que la profondeur de lecture dans cet ordre, pas le moteur.

Intervalles bootstrap à 95 % (1 000 tirages, graine 2026) :

| | Test v2, v1.1 | **Test v2, v1.2** | **Test v3, v1.2** | Critère |
|---|---:|---:|---:|---:|
| Accord exact | 54,7 % | **56,6 %** [55,4 ; 57,6] | **57,0 %** [56,0 ; 57,9] | 60 % ✘ |
| Accord à ±1 classe | 95,0 % | **95,4 %** [95,0 ; 95,9] | **95,4 %** [94,9 ; 95,8] | 90 % ✔ |
| ±1 classe, repondéré selon le parc | 89,4 % | **90,1 %** [88,3 ; 91,7] | **89,8 %** [88,2 ; 91,2] | 90 % (à la limite) |
| Exact, repondéré | 46,5 % | 48,0 % | 50,2 % | — |
| Biais Cep (kWhep/m²) | +7,4 | +4,1 | +4,2 | — |
| MAE (kWhep/m²) | 38,2 | 37,1 | 37,1 | — |
| Avant 1948, ±1 classe | 83,5 % | 84,1 % | 85,1 % | — |

Fichiers : `results_v9_final_test_v2.json`, `results_v9_final_test_v3.json`.

**Lecture.**
- La v1.2 gagne environ 2 points d'accord exact et réduit de moitié le biais, sur les deux tests.
- Les chiffres du test v3 (jamais vu) sont ceux de la calibration : le calage n'a pas
  sur-appris.
- Le critère de 60 % d'accord exact n'est toujours pas atteint.
- Repondéré selon le parc, l'accord à ±1 classe se situe autour de 90 %, et l'intervalle contient
  le seuil.

### Recherche R1 et R2 (18/12/2026, après la mesure finale, sans effet sur elle)

**R1 — Seuils officiels des étiquettes de qualité face à M-14.** Source : arrêté DPE du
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

**R2 — Ensoleillement d'été (D-20).** Le §6.1 calcule les apports solaires d'été comme ceux de
l'hiver : As_fr_j = 1000·Sse_j·E_fr_j. La surface sud équivalente Sse_j (coefficients C1
mensuels, masques) est la même ; seul l'ensoleillement E_fr_j change. Le moteur suit déjà cette
structure : C1 d'été rapportés au C1 d'hiver, même coefficient de captation. Un coefficient
propre à l'été ne serait donc pas une mise en conformité mais un réglage, et il n'est pas adopté.
La surestimation du besoin de froid en zone chaude (+15 à +18 %) reste un écart documenté
(D-20). Elle vient du coefficient de captation unique calé sur l'hiver.
