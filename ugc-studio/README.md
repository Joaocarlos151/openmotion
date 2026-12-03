# UGC Ads Studio MVP

Motor local de anúncios verticais de PDF. O exemplo **Semana em Foco** usa seis páginas fictícias, duas viradas, legendas sincronizadas com a sequência visual e uma chamada final. A área inferior mostra um marcador de posição. O exemplo é silencioso e aceita uma faixa separada de narração.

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
| `presenter` | Adicione um ou mais objetos `{ "file": "take.mp4", "start": 0, "duration": 4, "offset": 0.25, "position": "50% 35%" }`. `offset` é o ponto de entrada no arquivo, `position` ajusta o enquadramento do recorte e `start` é o ponto de entrada no anúncio. Os takes são recortados, normalizados e silenciados. O marcador aparece nos intervalos sem take. |
| `script` e `captions` | Edite o roteiro em linhas. Uma legenda usa `{ "start": 0.2, "end": 2.1, "line": 0 }` para exibir a primeira linha ou `"text"` para exibir um texto independente. Ajuste os tempos à fala real ao trocar a narração. |
| `narration` | Use `{ "file": "voz.wav", "start": 0.15, "volume": 0.9 }`. O motor preenche silêncio ou recorta a faixa no final do anúncio. Para usar o áudio de um take, extraia-o com FFmpeg e indique o arquivo nesse campo. |
| `theme` | Ajuste as cinco cores em hexadecimal e informe famílias disponíveis no Chromium via `font` e `displayFont`. As cores internas do livro vêm do PDF. |
| `label`, `title` e `cta` | Altere o rótulo exibido acima do livro, o nome do produto e os campos `start`, `title` e `action` da tela final. |
| `duration` | Informe segundos equivalentes a um número inteiro de quadros a 24 fps. Ajuste os intervalos e deixe tempo suficiente para a leitura da tela final. |

A composição base está em `composition.html`, o estilo em `studio.css` e os movimentos em `timeline.js`. O código usa a frente e o verso de cada folha, rotação em torno da lombada, perspectiva e um gradiente de luz animado. Para recriar o material fictício, rode `python3 demo-pdf.py` com ReportLab instalado. O PDF pronto já acompanha o pacote.

## Voz e transcrição locais

Use ambientes virtuais Python separados do motor. O caminho CPU com menor consumo para transcrição é `faster-whisper==1.2.1` com o modelo multilíngue `tiny` ou `base`, `device="cpu"`, `compute_type="int8"`, `cpu_threads=2` e `language="pt"`. Converta os campos `start`, `end` e `text` dos segmentos para o array `captions` e revise os cortes.

Para Kokoro, use Python 3.12, uma build CPU do PyTorch, `kokoro==0.9.4` e a voz brasileira `pf_dora` com `KPipeline(lang_code="p", repo_id="hexgrad/Kokoro-82M")`. A cadeia de fonetização usa eSpeak NG. Exporte a síntese para WAV e passe o caminho em `narration`. A instalação de modelos e a qualidade da fala ficaram fora da validação do render. [Faster Whisper](https://github.com/SYSTRAN/faster-whisper) · [Vozes Kokoro](https://huggingface.co/hexgrad/Kokoro-82M/tree/main/voices)
