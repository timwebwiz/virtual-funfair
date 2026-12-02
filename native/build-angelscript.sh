#!/bin/sh
set -eu
: "${AS_SDK:?Set AS_SDK to the AngelScript 2.38.0 sdk directory}"
: "${EMXX:=em++}"
src="$AS_SDK/angelscript"
"$EMXX" -O2 -std=c++17 -I"$src/include" native/angelscript-model.cpp \
  "$src"/source/*.cpp -o public/angelscript-runtime.mjs \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=web,worker \
  -s ALLOW_MEMORY_GROWTH=1 -s FILESYSTEM=0 \
  -s 'EXPORTED_FUNCTIONS=["_build_model","_model_parts","_model_part_count","_model_error","_malloc","_free"]' \
  -s 'EXPORTED_RUNTIME_METHODS=["ccall","UTF8ToString"]'
