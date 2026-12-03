# Reproduzir a demo em uma sessão Cloud limpa

Ambiente validado: Linux x86_64, Node.js 24.22.3, npm 11.19.1, Python 3.12.14, Chromium 156.0.8078.79, FFmpeg/FFprobe 7.1.5, Poppler 26.05.0 e fontes DejaVu Sans/Serif. Para o procedimento abaixo, tenha também Bash, curl, jq e sha256sum. Reserve espaço para o ambiente Python, os pesos e a instalação temporária. A instalação precisa de acesso ao npm, PyPI, índice de CPU do PyTorch e Hugging Face. A geração e o render rodam localmente após o download. O arquivo `package-lock.json` trava a árvore npm e `voice-constraints.txt` registra as versões Python verificadas.

A partir do diretório `ugc-studio`, rode:

```bash
./install.sh
PIP_CONSTRAINT="$PWD/voice-constraints.txt" ./install-voice.sh .venv-voice
.venv-voice/bin/python -m pip check

mkdir -p models/kokoro/voices models/whisper-base private/demo-v2
kokoro_revision=f3ff3571791e39611d31c381e3a41a3af07b4987
whisper_revision=ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66

for file in config.json kokoro-v1_0.pth voices/pf_dora.pt; do
  curl -fLsS --retry 3 "https://huggingface.co/hexgrad/Kokoro-82M/resolve/$kokoro_revision/$file" \
    -o "models/kokoro/$file"
done
for file in config.json model.bin tokenizer.json vocabulary.txt; do
  curl -fLsS --retry 3 "https://huggingface.co/Systran/faster-whisper-base/resolve/$whisper_revision/$file" \
    -o "models/whisper-base/$file"
done
(cd models && sha256sum -c ../model-sha256.txt)

export HF_HUB_OFFLINE=1 CUDA_VISIBLE_DEVICES='' OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2
.venv-voice/bin/python voice.py synthesize --model-dir models/kokoro --speed 0.85 \
  demo-v2.txt private/demo-v2/narration.wav
.venv-voice/bin/python voice.py transcribe --model models/whisper-base \
  private/demo-v2/narration.wav private/demo-v2/words.json
./render.sh demo-v2.json private/demo-v2/ugc-demo-v2-1080.mp4

jq '.resolution="720x1280" | .pdf="../../produto-demo.pdf" |
    .narration.file="narration.wav" | .wordCaptions.file="words.json"' \
  demo-v2.json > private/demo-v2/720.json
./render.sh private/demo-v2/720.json private/demo-v2/ugc-demo-v2-720.mp4
```

O Kokoro usa a voz brasileira `pf_dora` e grava WAV mono PCM de 24 kHz. O Faster Whisper usa o modelo multilíngue `base` em CPU INT8. Os scripts de render executam lint, decodificação integral e FFprobe. Os hashes públicos preservam os arquivos originais da Fase 3. Uma nova renderização pode produzir bytes diferentes se o navegador, o codificador, as fontes ou o ambiente mudarem.

Se o objetivo for repetir a composição com o WAV e os tempos originais, use `narracao-kokoro.wav` e `whisper-palavras.json` da pasta de downloads. Copie-os para `private/demo-v2/narration.wav` e `private/demo-v2/words.json` e comece pelo primeiro comando de render.
