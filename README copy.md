# SVG ⇄ clip-path

Mini site statique pour :

- convertir un SVG en `clip-path`
- choisir automatiquement la solution la plus adaptée
- convertir un `clip-path` simple en SVG

## Règles de choix

- `inset()` pour un rectangle simple
- `circle()` pour un cercle
- `ellipse()` pour une ellipse
- `polygon()` pour une forme simple faite de lignes droites
- `url(#clip)` pour un SVG complexe ou avec plusieurs formes

## Support actuel

### SVG vers clip-path

- `path`
- `polygon`
- `polyline`
- `rect`
- `circle`
- `ellipse`

### clip-path vers SVG

- `polygon()`
- `path()`
- `inset()`
- `circle()`
- `ellipse()`
- `rect()`
- `xywh()`

## Notes

- `polygon()` est le meilleur choix pour les formes simples et responsives
- `path()` conserve bien les formes complexes, mais fonctionne avec des longueurs en pixels
- pour les SVG avec plusieurs paths, `clip-path: url(#clip)` est la sortie la plus fidèle

## Lancer

Ouvrir `index.html` dans un navigateur.
# svg-to-clip-path
# svg-to-clip-path
