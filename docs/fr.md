# uHoo

Retrouvez vos capteurs de qualité de l'air [uHoo](https://getuhoo.com) dans Gladys : température, humidité, CO2, PM2,5, COVT, monoxyde de carbone, pression atmosphérique, ozone, dioxyde d'azote, et les indices virus, moisissures et grippe de uHoo. L'intégration les lit sur le cloud uHoo, comme l'intégration uHoo de Home Assistant.

## Avant de commencer

L'API cloud de uHoo est réservée aux comptes **uHoo Premium**. Il vous faut :

1. l'application uHoo, un compte, et au moins un capteur enregistré dedans ;
2. un abonnement uHoo Premium ;
3. une clé d'API : connectez-vous au [tableau de bord web uHoo](https://premium.getuhoo.com/), cliquez sur l'icône **Account** en bas à gauche, ouvrez **API Key**, saisissez votre mot de passe et créez la clé.

uHoo n'a pas d'API locale : Gladys a besoin d'un accès à Internet pour lire les capteurs.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **uHoo** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **Clé d'API uHoo** : collez la clé créée dans le tableau de bord web uHoo (obligatoire) ;
- **Intervalle de rafraîchissement** : fréquence de lecture de chaque capteur, en secondes (5 minutes par défaut, 1 minute minimum) ;
- **Seuils d'alerte** : CO2 (1000 ppm), PM2,5 (35 µg/m³), COVT (400 ppb) et monoxyde de carbone (9 ppm) par défaut. Ils pilotent les déclencheurs de scène ci-dessous.

Enregistrez, puis cliquez sur **Tester la connexion** : le message indique le nombre de capteurs trouvés. L'état de connexion de l'intégration signale une clé invalide ou un cloud injoignable.

## Utilisation

Ouvrez l'onglet **Découverte** : chaque capteur de votre compte uHoo y figure avec son nom dans l'application uHoo. Ajoutez ceux que vous voulez. Chaque capteur a douze fonctionnalités en lecture seule, avec leur historique, à placer sur vos tableaux de bord et dans vos scènes. Une mesure que le modèle ne fait pas (l'ozone sur un uHoo Aura sans ce capteur, par exemple) reste vide.

Les valeurs sont la moyenne des cinq dernières minutes envoyées par le capteur. La température est toujours en Celsius, quelle que soit l'unité choisie dans l'application uHoo.

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **Alerte qualité de l'air** : un polluant (CO2, PM2,5, COVT ou monoxyde de carbone) a dépassé son seuil. Filtres : capteur et polluant. Variables : nom du capteur, polluant, valeur mesurée, seuil.
- **Qualité de l'air revenue à la normale** : un polluant en alerte est redescendu sous 90 % de son seuil (la marge évite une alerte à chaque rafraîchissement autour du seuil). Mêmes filtres et variables.
- **Capteur hors ligne** : un capteur n'a envoyé aucune mesure au cloud uHoo depuis 15 minutes. Variables : nom du capteur, date de la dernière mesure.

Chaque événement est émis une fois par changement, pas à chaque rafraîchissement.

**Actions de scène**

- **Rafraîchir les mesures uHoo** : lit maintenant un capteur, ou tous si aucun n'est choisi. Sorties : nombre de capteurs lus, nombre de polluants au-dessus de leur seuil.
- **Obtenir la qualité de l'air** : les dernières mesures d'un capteur (température, humidité, CO2, PM2,5, COVT, monoxyde de carbone, indices virus et moisissures), s'il est en ligne, et les polluants en alerte, à utiliser dans les actions suivantes (un message, une condition…).

**Widget de tableau de bord**

- **Qualité de l'air uHoo** : CO2, PM2,5, COVT, température, humidité et indice virus en direct d'un capteur (le premier par défaut, ou celui choisi dans les réglages du widget), les polluants au-dessus de leur seuil, l'état de connexion du capteur, l'âge de la dernière mesure, et un bouton **Rafraîchir**.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-uhoo/issues).
