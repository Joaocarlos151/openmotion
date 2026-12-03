#!/usr/bin/env bash
set -euo pipefail
venv=${1:?Informe o diretório do ambiente virtual de voz}
python3 -m venv "$venv"
"$venv/bin/python" -m pip install --no-cache-dir 'torch==2.8.0+cpu' --index-url https://download.pytorch.org/whl/cpu
"$venv/bin/python" -m pip install --no-cache-dir 'kokoro==0.9.4' 'transformers==4.54.1' 'faster-whisper==1.2.1'
