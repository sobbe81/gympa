#!/bin/zsh
# Starta spelet på Macens wifi tills fönstret stängs.
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
exec node scripts/ipad.mjs
