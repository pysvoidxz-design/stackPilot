# Guia de compatibilidade

## Navegadores e dispositivos

A interface usa APIs amplamente disponíveis nos navegadores modernos: Fetch, AbortController, Intl, Canvas 2D, ResizeObserver (com fallback para resize), Local Storage (com tratamento de falha) e Service Worker opcional. Para navegadores antigos sem `ResizeObserver`, o gráfico continua responsivo usando o evento `resize`. O frontend evita dependências de framework e fontes remotas.

### Android

Use Chrome, Edge ou Firefox atual. O layout em viewport estreita prioriza leitura e toque; o gráfico aceita pointer events. A instalação PWA depende do navegador e de HTTPS.

### Windows

Use Edge, Chrome ou Firefox atual. `scripts/start-windows.ps1` serve a interface local; se a política PowerShell bloquear scripts, execute `py -m http.server 8080` manualmente.

### macOS

Use Safari, Chrome, Edge ou Firefox atual. O script `scripts/start-unix.sh` serve os arquivos. Safari pode impor requisitos próprios para instalação PWA; o site continua disponível como página web.

### Linux

Use Firefox, Chromium ou outro navegador moderno. O script Unix funciona em shells POSIX com Python 3.

## Acessibilidade

Estrutura HTML semântica, link para pular conteúdo, cabeçalhos e tabelas nomeados, estados de atualização anunciados, rótulos explícitos, foco visível, acesso ao gráfico por teclado, compatibilidade com `prefers-reduced-motion` e `forced-colors`.

## Limitações

- O serviço PTAX não oferece fluxo de ticks em tempo real: a atualização do painel não aumenta a frequência de publicação do BCB.
- A resposta direta do BCB depende da disponibilidade e da política CORS do serviço público. Um backend na mesma origem evita essa dependência do navegador.
- Compilação do backend C++ depende da disponibilidade de Crow, CMake, libcurl e nlohmann-json para cada plataforma.
- O cache do navegador guarda o shell estático; os dados PTAX guardados em Local Storage são apenas contingência visível, não informação garantidamente atual.
