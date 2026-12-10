#!/bin/sh
# Genera el PDF del manual en la carpeta de arriba.
cd "$(dirname "$0")" || exit 1
google-chrome --headless=new --disable-gpu --no-pdf-header-footer --virtual-time-budget=5000 \
  --print-to-pdf="$PWD/../Manual_Agregar_Cliente_o_Administrador.pdf" "file://$PWD/manual.html" 2>/dev/null
