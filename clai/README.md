# CLAI - Claude AI Workflow Skills CLI

La version 1.4.0 ajoute les sources de design Taste et Awesome DESIGN.md : `clai design catalog [--filter <texte>]`, `clai design install` (snapshots Taste hors ligne) et `clai design import <id> [--doc <nom>]` (référence vérifiée, conservée comme candidate). `init/sync --target codex` installent les sources et les supports Design_References, sans sélectionner une marque ni remplacer le DESIGN.md vivant. Le skill de routage `ux-design-direction` vient du plugin WorkflowSkills 1.7.0 ; les règles de composition sont adaptées aux tâches et plateformes. Les fichiers externes et leurs licences sont versionnés dans `design/references/`.

CLI simple et puissant pour installer et configurer Workflow Skills Suite pour Claude Code.

## Installation

```bash
npm install -g clai
```

## Commandes

### Design contextuel (1.3.0)

`clai init --target codex` fournit un contexte produit structuré, un support de direction artistique et un profil de plateformes. Le workflow relie les choix visuels aux tâches, contenus et marques, puis vérifie le runtime concerné (web ou natif).

`clai sync --target codex` ajoute les supports manquants et actualise la section de méthode identifiée dans les guides et `DESIGN.md`. Il conserve les documents personnalisés, palettes, directions retenues et historiques. Les anciens templates de contexte déjà présents sont conservés ; les skills les enrichissent au prochain travail pertinent. Les guides Claude reçoivent aussi la méthode lors de leur synchronisation, sans changer le périmètre d'installation des assets UX Codex.

Le scanner standard antérieur est mis à jour seulement si son empreinte correspond à la version distribuée ; un scanner modifié localement est conservé. `node scripts/ux/uxkit-lite.mjs scan --json` expose les candidats et limites sans écrire de rapport. Les indices de stack et les previews ne prouvent ni le support d'une plateforme ni la qualité UX.

Mettre à jour le plugin WorkflowSkills séparément de la CLI : `sync` actualise les guides/templates, pas le cache des skills du plugin.

### `clai check`
Vérifie si Claude Code CLI est installé sur votre système.

```bash
clai check
```

### `clai install`
Installe Claude Code CLI automatiquement (macOS via Homebrew).

```bash
clai install
```

### `clai setup`
Affiche les instructions pour ajouter le marketplace plugin dans Claude Code et configure automatiquement le serveur MCP DeepWiki.

```bash
clai setup
```

**Cette commande:**
- Affiche les instructions pour utiliser `/plugin` dans Claude Code
- Fournit le repository `LaizyIO/WorkflowSkills`
- Permet d'ajouter le marketplace avec tous les skills et commandes
- **Configure automatiquement le serveur MCP DeepWiki** pour la documentation

**Après avoir exécuté `clai setup`, vous devrez:**
1. Lancer Claude Code: `claude`
2. Exécuter: `/plugin`
3. Ajouter le repository: `LaizyIO/WorkflowSkills`

### `clai init [name]`
Initialise un projet (nouveau ou existant) avec:
- Commandes Claude dans `.claude/commands/`
- Structure de cache dans `.claude/cache/`
- (Optionnel) Structure documentation Obsidian `[DOC]-{name}/`

```bash
# Dans un projet existant
cd my-project
clai init

# Créer un nouveau projet
mkdir new-project && cd new-project
clai init new-project

# Avec documentation spécifique
clai init my-app --doc MyApp

# Forcer l'écrasement sans confirmation
clai init --force
```

**Options:**
- `-d, --doc <name>` - Nom du dossier de documentation
- `-f, --force` - Force l'écrasement sans demander confirmation

**Détection intelligente:**
Si des fichiers existent déjà, `clai init` vous demandera:
- ✅ Écraser (mettre à jour)
- ⏭️ Ignorer (garder l'existant)
- 🔍 Afficher les fichiers existants

Utilisez `--force` pour écraser automatiquement sans confirmation.

**Rapport d'actions:**
À la fin, un résumé affiche ce qui a été fait pour chaque composant:
- ✨ **Créés** - Nouveaux fichiers ajoutés
- 🔄 **Mis à jour** - Fichiers existants écrasés
- ⏭️ **Ignorés** - Fichiers existants conservés

**Alias court:** `clai i [name]`

### `clai global`
Installe les commandes au niveau global dans `~/.claude/commands/`.
Les commandes seront disponibles dans TOUS vos projets Claude.

```bash
clai global
```

**Alias court:** `clai g`

### `clai sync`
Met à jour les commandes et skills vers la dernière version.

```bash
clai sync
```

**Alias court:** `clai s`

## Workflow Complet

### Installation initiale (une seule fois)

```bash
# 1. Installer CLAI
npm install -g clai

# 2. Vérifier/installer Claude Code CLI
clai check
clai install  # Si nécessaire

# 3. Configuration du marketplace et MCP DeepWiki
clai setup
# Configure automatiquement le serveur MCP DeepWiki
# Suivre les instructions affichées pour ajouter le plugin via /plugin

# 4. (Optionnel) Installer commandes globalement
clai global
```

### Initialiser un nouveau projet

```bash
# Créer et initialiser
mkdir my-project && cd my-project
clai init my-project

# Lancer Claude Code
claude

# Suivre le workflow feature et maintenir [DOC]-* pendant les phases de travail
```

### Initialiser un projet existant

```bash
cd existing-project
clai init

# Les commandes sont maintenant disponibles
claude
```

## Structure créée

Après `clai init`:

```
my-project/
├── CLAUDE.md                 # Guide pour Claude Code (auto-généré)
├── .claude/
│   ├── commands/
│   ├── agents/
│   │   └── non-dev-explanatory.md
│   └── cache/
└── [DOC]-MyProject/          # Si création demandée
    ├── 00-MOC/
    ├── 02-Database/
    ├── 04-Features/
    ├── 06-ADR/
    ├── 07-Meetings/
    ├── 08-Dev/
    └── _Templates/
```

### Fichier CLAUDE.md

`clai init` génère automatiquement un fichier `CLAUDE.md` à la racine du projet. Ce fichier contient:

- **Documentation Requirements** - Conventions Obsidian pour documenter
- **Feature Workflow Skills** - Guide d'utilisation des skills
- **Hiérarchie des Sources de Vérité** - Ordre de priorité (CDC > DB > Meetings > ADR > FEAT)
- **Règles Critiques** - Comment suivre la documentation Obsidian
- **Git Workflow** - Conventions de branches et worktrees

**Comportement:**
- **Première initialisation** → Crée `CLAUDE.md`
- **Ré-initialisation** → Ajoute le contenu à la fin (mode append)
- **Contenu déjà présent** → Ignore (évite les duplications)

Ce fichier sert de guide pour Claude Code dans votre projet.

## Configuration

### Marketplace Plugin

Pour ajouter le marketplace à Claude Code, utilisez la commande native `/plugin`:

```bash
# Dans Claude Code
/plugin

# Puis ajoutez le repository
LaizyIO/WorkflowSkills
```

Cela rendra disponibles tous les skills et commandes du marketplace.

**Alternative manuelle**: Éditez `~/.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "workflow-skills": {
      "source": {
        "source": "github",
        "repo": "LaizyIO/WorkflowSkills"
      }
    }
  }
}
```

## Mise à jour

```bash
# Mettre à jour CLAI
npm update -g clai

# Synchroniser un projet
cd my-project
clai sync
```

## Support

- GitHub: https://github.com/your-org/clai
- Issues: https://github.com/your-org/clai/issues

## Licence

MIT


## Dual target Claude/Codex

`clai init` supporte maintenant `--target claude|codex` (ou prompt interactif).

- `--target claude`: initialise `.claude/` et g?n?re/maj `CLAUDE.md`
- `--target codex`: initialise `.codex/` et g?n?re/maj `AGENTS.md`
- Ruflo reste disponible uniquement en target Claude

## Import marketplace Codex

Dans Codex, ajouter une place de marche avec:

- Source: `git@github.com:LaizyIO/WorkflowSkills.git`
- Reference Git: `main`
- Chemins partiels: laisser vide (racine du depot).

Le manifest `.agents/plugins/marketplace.json` a la racine du depot pointe vers `plugins/codex/workflow-skills`. Le nom du marketplace est `workflow-skills`. Une ancienne inscription `feature-implementation-skills` doit etre remplacee, car une mise a jour refuse un changement de nom.

```powershell
codex plugin marketplace add git@github.com:LaizyIO/WorkflowSkills.git --ref main
codex plugin add workflow-skills@workflow-skills
# Apres verification de la nouvelle installation, si l'ancien nom est present :
codex plugin marketplace remove feature-implementation-skills
codex plugin marketplace upgrade workflow-skills
```


## Maquettes UI avec Codex (clai 1.2.0)

Le workflow UX conserve audit, flux, composants, implementation et verification visuelle. Des qu'une maquette est necessaire, utiliser `ux-mockup-generate` pour generer une image avec Codex. Preparer le brief avec `ux-mockup-brief`, iterer avec `ux-mockup-iterate`, puis implementer via `ux-implement-from-mockup`.

Les images vivent dans `design/mockups/images/`, les prompts et decisions dans `[DOC]-*/11-UX-DesignOps/07-Mockups/`. Les skills proviennent du plugin WorkflowSkills 1.5.0 ; clai configure le projet. La generation exige un outil image disponible ; un prompt seul ne constitue pas une maquette.

`clai sync --target codex` actualise les sections de guide et le contrat de maquettage. Les anciennes images et les fichiers personnalises restent conserves ; leur archivage est explicite. Aucun style de sortie n'est installe ni impose.


## Controle mojibake desactive (1.2.1)

Le controle automatique est suspendu. init et sync n'installent plus le script ni la consigne Encoding Guard. L'ancienne commande check-mojibake affiche uniquement sa desactivation, sans executer PowerShell.

Pour un projet existant :

```powershell
node D:\WorkflowSkills\clai\bin\clai.js remove-mojibake "D:\MonProjet"
# Ou avec clai disponible dans le PATH :
clai remove-mojibake "D:\MonProjet"
```

Sans argument, le dossier courant est utilise. La commande supprime seulement scripts/check-mojibake.ps1 et la section generee Encoding Guard dans AGENTS.md, CLAUDE.md et CODEX.md. Elle signale les autres references personnalisees dans ces guides sans les modifier. Les hooks CI ou scripts npm personnalises restent a retirer manuellement s'ils existent.
