# kilian-aiello.ch

Portfolio photo et vidéo de Kilian Aiello. Site statique (Jekyll) hébergé gratuitement sur Cloudflare Pages, qui construit la branche `beta`.

Une seule construction sert toutes les adresses ; `functions/_middleware.js` fait la différence :

- `kilian-aiello.ch` : page d'attente tant que « Site en construction » est coché dans le dashboard, puis le site ;
- `www.kilian-aiello.ch` : renvoie vers `kilian-aiello.ch` ;
- `beta.` et `galerie.kilian-aiello.ch` : toujours le site complet, caché des moteurs de recherche.


- **Ajouter un projet** : voir [AJOUTER-UN-PROJET.md](AJOUTER-UN-PROJET.md)
- **Ajouter un projet via le CMS** : https://app.pagescms.org (connexion GitHub)
- Coordonnées : `_data/contact.yml`, réglages : `_config.yml`
- Services : `_data/services.yml`
- Couleurs et mise en page : `assets/css/style.css`

## Tester sur son ordinateur (facultatif)

```
gem install jekyll -v 3.10.0 kramdown-parser-gfm webrick
jekyll serve
```
puis ouvrir http://localhost:4000

