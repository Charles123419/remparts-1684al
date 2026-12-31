#!/bin/bash
cd "$(dirname "$0")" || exit 1
V=v24.24.0; NODE=jeu/outils/node
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) P=darwin-arm64; S=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14;;
  Darwin-*) P=darwin-x64; S=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272;;
  Linux-x86_64) P=linux-x64; S=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937;;
  *) echo "Cet ordinateur n'est pas pris en charge."; exit 1;;
esac
if [ ! -x "$NODE" ]; then
  echo; echo "  Première fois : je prépare le jeu (environ 50 Mo à télécharger)..."; echo
  mkdir -p jeu/outils; F="node-$V-$P"
  if curl -L --fail -o jeu/outils/node.tgz "https://nodejs.org/dist/$V/$F.tar.gz" && echo "$S  jeu/outils/node.tgz" | shasum -a 256 -c - >/dev/null; then
    tar -xzf jeu/outils/node.tgz -C jeu/outils "$F/bin/node" && mv "jeu/outils/$F/bin/node" "$NODE" && rm -rf "jeu/outils/$F" jeu/outils/node.tgz
  else rm -f jeu/outils/node.tgz; echo; echo "  Le téléchargement a raté. Vérifie ton internet et relance ce fichier."; exit 1; fi
fi
unset NODE_OPTIONS
export NODE_USE_SYSTEM_CA=1 NODE_NO_WARNINGS=1
"$NODE" jeu/lanceur/jouer.mjs
