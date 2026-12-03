# UGC Ads Studio MVP

Motor local de anúncios verticais de PDF. O exemplo **Semana em Foco** usa seis páginas fictícias, duas viradas, legendas sincronizadas com a sequência visual e uma chamada final. A área inferior mostra um marcador de posição. O exemplo original é silencioso e aceita uma faixa separada de narração. A demonstração `demo-v2.json` usa voz sintética em português brasileiro e legendas por palavra.

## Instalação e renderização

Requisitos do terminal Cloud: Node.js 22.19 ou superior com npm, Chromium, Poppler (`pdfinfo` e `pdftoppm`), FFmpeg e FFprobe. Use `HYPERFRAMES_BROWSER_PATH` se o Chromium tiver outro caminho. Os scripts usam as versões travadas de HyperFrames e GSAP do lockfile e um worker de renderização. Após a instalação npm, todo o processamento do anúncio usa arquivos locais.

```bash
cd ugc-studio
./install.sh
./render.sh demo.json ./ugc-demo.mp4
```

A saída inclui `ugc-demo.mp4.ffprobe.json`. O script converte o PDF em PNG, monta a composição em um diretório temporário, roda lint e render estritos, testa a decodificação e valida duração, quantidade de quadros, resolução e codec. O MP4 usa `faststart` para facilitar a reprodução progressiva no celular.

## Troca de materiais

Copie `demo.json` para outro JSON na mesma pasta e altere os campos abaixo. Caminhos de entrada são relativos ao arquivo JSON, com suporte a caminhos absolutos.

| Campo | Como usar |
| --- | --- |
| `pdf` e `pages` | Indique seu PDF e selecione uma lista par de páginas numeradas a partir de 1. Cada dupla compõe uma abertura. Para um PDF com número ímpar de páginas selecionadas, acrescente uma página de apoio ao PDF ou selecione apenas as duplas desejadas. |
| `turns` | Configure um objeto `{ "start": 2.5, "duration": 0.9 }` para cada troca de dupla. Use segundos, em ordem cronológica, e finalize a última virada antes do CTA. |
| `resolution` | Use `720x1280` ou `1080x1920`. Sem o campo, mantenha o formato de 720 × 1280 do protótipo. |
| `presenter` | Adicione um ou mais objetos `{ "file": "take.mp4", "start": 0, "duration": 4, "offset": 0.25, "position": "50% 35%" }`. `offset` é o ponto de entrada no arquivo, `position` ajusta o enquadramento do recorte e `start` é o ponto de entrada no anúncio. Os takes são recortados e normalizados. O áudio da primeira faixa de cada take é extraído no mesmo recorte e entra na mixagem. Use `"audio": false` para silenciar um take ou `"volume": 0.5` para baixar seu volume. Takes sem faixa de áudio e intervalos sem takes são aceitos. |
| `script` e `captions` | Edite o roteiro em linhas. Uma legenda usa `{ "start": 0.2, "end": 2.1, "line": 0 }` para exibir a primeira linha ou `"text"` para exibir um texto independente. Ajuste os tempos à fala real ao trocar a narração. |
| `wordCaptions` | Informe `{ "file": "private/palavras.json", "wordsPerCaption": 4 }` para usar o JSON do Faster Whisper e destacar a palavra ativa. O `offset` opcional alinha a transcrição ao vídeo. Por padrão, segue `narration.start` ou zero. |
| `narration` | Use `{ "file": "voz.wav", "start": 0.15, "volume": 0.9 }`. A narração é mixada com o áudio dos takes, com limitação de picos e preenchimento de silêncio até o final. |
| `theme` | Ajuste as cinco cores em hexadecimal e informe famílias disponíveis no Chromium via `font` e `displayFont`. As cores internas do livro vêm do PDF. |
| `label`, `title` e `cta` | Altere o rótulo exibido acima do livro, o nome do produto e os campos `start`, `title` e `action` da tela final. |
| `duration` | Informe segundos equivalentes a um número inteiro de quadros a 24 fps. Ajuste os intervalos e deixe tempo suficiente para a leitura da tela final. |

A composição base está em `composition.html`, o estilo em `studio.css` e os movimentos em `timeline.js`. O código usa a frente e o verso de cada folha, rotação em torno da lombada, perspectiva e um gradiente de luz animado. Para recriar o material fictício, rode `python3 demo-pdf.py` com ReportLab instalado. O PDF pronto já acompanha o pacote.

## Gerar a demo narrada de 15 segundos

Use Python 3.12 para o ambiente separado de voz. A primeira execução precisa baixar as dependências e os pesos públicos. A inferência usa CPU. Os modelos e a mídia gerada ficam em caminhos ignorados.

```bash
./install.sh
./install-voice.sh .venv-voice
mkdir -p private/demo-v2
.venv-voice/bin/python voice.py synthesize --speed 0.85 demo-v2.txt private/demo-v2/narration.wav
.venv-voice/bin/python voice.py transcribe --model base private/demo-v2/narration.wav private/demo-v2/words.json
./render.sh demo-v2.json private/demo-v2/ugc-demo-v2.mp4
```

Para trabalhar com pesos já baixados, passe `--model-dir` ao Kokoro e um diretório CTranslate2 em `--model` ao Faster Whisper. O diretório do Kokoro contém `config.json`, `kokoro-v1_0.pth` e `voices/pf_dora.pt` da distribuição pública. O modelo `base` deve ser multilíngue. A transcrição usa FFmpeg para decodificar PCM mono de 16 kHz e o Whisper produz tempos por palavra, em português. As palavras aparecem em grupos curtos e a palavra ativa usa a cor `theme.caption`. Revise a transcrição e os tempos antes de usar material real.

Guarde PDFs, takes, configurações reais e exports em `private/`, inclusive quando a extensão for incomum. O `.gitignore` também cobre extensões usuais e arquivos de credenciais no módulo. Arquivos fictícios já rastreados continuam disponíveis.

Para repetir a compilação auditada, use o [procedimento com revisões e hashes dos modelos](REPRODUCAO.md). Os termos dos componentes e os limites de uso comercial estão em [Licenças](LICENCAS.md).
