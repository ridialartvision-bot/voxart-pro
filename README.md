# VoxArt Pro — Studio RidiaLArt-Vision

Application de montage vidéo multipistes et de création voix off imaginée par **Mamadou Baytir Ndiaye (The RidiaLArt)** — *Studio RidiaLArt-Vision (« L'écho visuel du patrimoine »)*.

## Publier sur GitHub et générer le fichier APK Android

Ce dépôt est déjà configuré avec **Capacitor Android** (`android/` + `capacitor.config.json`) et un workflow **GitHub Actions** (`.github/workflows/build-apk.yml`) qui compile automatiquement le fichier `.apk` dans le cloud sans avoir besoin d'installer Android Studio.

### 1. Envoyer le projet sur GitHub
Créez un nouveau dépôt sur [GitHub](https://github.com/new) (par exemple `voxart-pro`), puis exécutez dans votre dossier projet :

```bash
git init
git add .
git commit -m "Version initiale VoxArt Pro"
git branch -M main
git remote add origin https://github.com/VOTRE_COMPTE/voxart-pro.git
git push -u origin main
```

### 2. Récupérer le fichier `.apk` généré automatiquement
Dès que le `push` est envoyé sur `main` :
1. Ouvrez votre dépôt sur GitHub et cliquez sur l'onglet **Actions** pour suivre la compilation (~2 à 3 minutes).
2. Une fois le workflow terminé (coche verte), ouvrez la section **Releases** à droite de la page d'accueil de votre dépôt GitHub (ou téléchargez l'artefact dans **Actions**).
3. Téléchargez directement le fichier `VoxArt-Pro-v1.0.0-buildX.apk` sur votre téléphone Android.

### 3. Installer et tester sur téléphone Android
1. Ouvrez le fichier `.apk` téléchargé dans vos téléchargements Android.
2. Si Android le demande, autorisez l'installation depuis cette source (Navigateur / Fichiers).
3. Lors de la première utilisation du micro (Voix Off) ou de la galerie, acceptez les permissions demandées.

### 4. Faire des mises à jour
À chaque amélioration du code :
```bash
git add .
git commit -m "Mise à jour"
git push
```
GitHub Actions génère automatiquement un nouveau build dans **Releases** (avec un `versionCode` incrémenté automatiquement). Si Android refuse l'installation directe par-dessus un précédent build de test (signature debug générée par un nouveau serveur GitHub), désinstallez simplement la version de test précédente puis ouvrez le nouvel `.apk`.
