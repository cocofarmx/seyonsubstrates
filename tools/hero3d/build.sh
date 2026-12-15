#!/bin/sh
# Bundle the 3D hero (three.js r170 + tools/hero3d/src.js) into assets/hero3d.js.
# Needs three@0.170.0 and esbuild installed somewhere; set NODE_PATH to that node_modules folder.
cd "$(dirname "$0")/../.." && npx esbuild tools/hero3d/src.js --bundle --minify --format=esm --target=es2020 --legal-comments=none --banner:js="/* Seyon hero 3D. Includes three.js r170 (c) 2010-2024 three.js authors, MIT License: https://github.com/mrdoob/three.js/blob/dev/LICENSE */" --outfile=assets/hero3d.js
