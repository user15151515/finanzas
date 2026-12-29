#!/bin/sh
# Pone el número de versión en todas las rutas, para que nunca se mezclen archivos viejos y nuevos.
# Uso: ./sellar.sh 2026-12-29.8
set -e
V="$1"; [ -n "$V" ]
echo "export const VERSION = '$V';" > js/version.js
sed -i -E "s#(app\.css|js/app\.js)(\?v=[^\"]*)?\"#\1?v=$V\"#" index.html
sed -i -E "s#(from '\./[a-z]+\.js)(\?v=[^']*)?'#\1?v=$V'#" js/app.js
sed -i -E "s#^const COPIA = .*#const COPIA = 'finanzas-$V';#" sw.js
sed -i -E "s#(from '\./[a-z]+\.js)(\?v=[^']*)?'#\1?v=$V'#" js/afinar.js
