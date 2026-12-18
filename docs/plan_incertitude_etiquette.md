# Plan : étiquette avec son incertitude (v1.2, valorisation — rédigé le 18/12/2026, avant tout calage)

## 1. Question

Le moteur donne une étiquette unique. Sur des maisons jamais vues, elle coïncide avec celle du DPE
officiel dans 57 % des cas, et à une classe près dans 95 % des cas (test v3, note de validation
v5). L'utilisateur doit voir cette incertitude, par exemple : « D le plus probable (55 %), C ou E
possibles ». Elle doit être **mesurée** sur les données ADEME, pas supposée.

## 2. Modèle (choisi avant calage)

Le modèle est empirique et ne contient aucun paramètre réglé à la main.

1. **Écart relatif.** Pour chaque maison de la calibration v3, on calcule
   r = Cep_DPE / Cep_moteur, dans la convention d'énergie primaire de la date du DPE.
2. **Groupes.** Les maisons sont classées par époque de construction (5 groupes : avant 1948,
   1948-1974, 1975-1988, 1989-2005, depuis 2006) et par énergie de chauffage (5 groupes :
   électricité, gaz, fioul, bois, autre).
   - Un groupe de moins de 100 maisons prend la distribution de son époque.
   - L'énergie « autre » (réseau de chaleur…) prend la distribution de son époque.
3. **Distribution.** On garde les 99 quantiles (1 % à 99 %) de r dans chaque groupe, dans
   `tables/label_uncertainty.json`, avec la source et la date.
4. **Probabilités d'étiquette.** Le Cep et les émissions du moteur sont multipliés par chacun des
   99 quantiles, puis classés avec les seuils officiels (y compris ceux des petites surfaces). La
   part des quantiles qui tombent dans chaque classe donne la probabilité de la classe.
5. **Intervalle à 80 %.** Il va du quantile 10 % au quantile 90 % de Cep × r.

**Hypothèse et écart (D-29).** Les émissions suivent le même écart relatif que la consommation.
C'est exact si l'écart vient des besoins (enveloppe, occupation), approché s'il vient du mix
énergétique. Les appartements reçoivent la distribution des maisons, et l'app le signale.

## 3. Critères de fiabilité, fixés avant la mesure

La mesure se fait **une fois**, sur le test v3 (10 190 maisons, jamais utilisé pour caler ce
modèle) :

| Critère | Cible |
|---|---|
| Probabilité moyenne donnée à l'étiquette la plus probable, comparée à la part de maisons où elle est exacte | écart ≤ 3 points |
| Couverture de l'intervalle à 80 % du Cep | entre 75 et 85 % |
| Score logarithmique de l'étiquette observée | meilleur que le modèle naïf (« 57 % sur l'étiquette du moteur, le reste réparti sur les classes voisines ») |
| Diagramme de fiabilité (5 tranches de probabilité) | publié, quel qu'il soit |

Si un critère n'est pas tenu, on le publie tel quel, sans recaler sur le test.

## 4. Ce que ce n'est pas

- Ce n'est pas une incertitude sur la consommation réelle du logement. C'est l'écart entre RénoSim
  et le DPE conventionnel d'un diagnostiqueur, sur des maisons comparables.
- Le mode personnalisé n'est pas concerné : l'étiquette est toujours celle du mode conventionnel.

## 5. Résultats

### 5.1 Calage sur la calibration v3 (consigné avant la mesure sur le test)

La table `tables/label_uncertainty.json` couvre 11 135 maisons, réparties en 25 groupes
(20 époque × énergie, plus 5 par époque seule). Tous les groupes époque × énergie dépassent
100 maisons ; le plus petit, depuis 2006 × fioul, en compte 151.

- **Écart typique.** L'intervalle à 80 % de r va d'environ 0,7 à 1,35 : le DPE officiel se
  situe le plus souvent entre −30 % et +35 % du moteur.
- **Groupe le plus décalé.** Avant 1948 × électricité : r médian 0,81, intervalle de 0,56 à
  1,15. Le moteur y surestime le Cep d'environ 20 %, ce qui rejoint le biais des logements
  anciens chauffés à l'électricité vu dans la note.
- **Groupes les plus resserrés.** 1989-2005 × gaz (0,84 à 1,36) et 1989-2005 × fioul (0,85 à
  1,40).

### 5.2 Mesure unique sur le test v3 (18/12/2026)

Fichier : `validation/report/label_uncertainty_check_test_v3.json` (10 190 maisons).

| Critère | Cible | Résultat | |
|---|---|---|---|
| Probabilité moyenne de l'étiquette la plus probable, comparée à la part de maisons où elle est exacte | écart ≤ 3 points | 60,3 % contre 57,8 % : 2,5 points | ✔ |
| Couverture de l'intervalle à 80 % du Cep | 75 à 85 % | 79,6 % | ✔ |
| Score logarithmique, comparé au modèle naïf | meilleur | −1,00 contre −1,22 | ✔ |

Diagramme de fiabilité (probabilité annoncée → part de maisons où l'étiquette est exacte) :

| Tranche | Maisons | Annoncé | Observé |
|---|---:|---:|---:|
| 20-40 % | 415 | 36,7 % | 31,8 % |
| 40-60 % | 5 489 | 51,6 % | 50,3 % |
| 60-80 % | 3 246 | 68,2 % | 65,1 % |
| 80-100 % | 1 040 | 90,5 % | 85,0 % |

**Lecture.** Les probabilités sont fiables à quelques points près. Elles restent légèrement
optimistes, surtout quand le modèle est très sûr de lui (90 % annoncés, 85 % observés). C'est
attendu : la distribution est mesurée par groupe et ne capte pas ce qui distingue deux maisons
d'un même groupe. Rien n'est recalé.
