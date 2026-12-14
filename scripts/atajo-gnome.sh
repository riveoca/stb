#!/usr/bin/env bash
# Registra en GNOME el atajo que oculta y vuelve a mostrar STB (por defecto Ctrl+Alt+H).
#
#   scripts/atajo-gnome.sh              # Ctrl+Alt+H
#   scripts/atajo-gnome.sh '<Super>o'   # otra combinación, con la sintaxis de GNOME
#   scripts/atajo-gnome.sh --quitar     # lo borra
#
# En Wayland una app no puede capturar teclas fuera de su ventana, así que el atajo es de GNOME y su orden le manda
# una señal al juego (pkill -RTMIN+3 -x stb), que se oculta o se muestra como con «Mostrar / ocultar» de la bandeja.
# No toca los demás atajos personalizados. Se puede cambiar o borrar en Configuración → Teclado → Atajos de teclado.
set -euo pipefail

schema=org.gnome.settings-daemon.plugins.media-keys
path=/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/stb/
item="$schema.custom-keybinding:$path"

list="$(gsettings get "$schema" custom-keybindings)"

if [[ "${1:-}" == "--quitar" ]]; then
  new="$(python3 -c 'import ast,sys; l=[p for p in ast.literal_eval(sys.argv[1].replace("@as ","")) if p!=sys.argv[2]]; print(l)' "$list" "$path")"
  gsettings set "$schema" custom-keybindings "$new"
  gsettings reset-recursively "$item" 2>/dev/null || true
  echo "Atajo de STB borrado."
  exit 0
fi

key="${1:-<Control><Alt>h}"
new="$(python3 -c 'import ast,sys; l=ast.literal_eval(sys.argv[1].replace("@as ","")); l+=[sys.argv[2]] if sys.argv[2] not in l else []; print(l)' "$list" "$path")"
gsettings set "$schema" custom-keybindings "$new"
gsettings set "$item" name 'STB: ocultar / mostrar'
gsettings set "$item" command 'pkill -RTMIN+3 -x stb'
gsettings set "$item" binding "$key"
echo "Atajo listo: $key oculta y vuelve a mostrar STB."
