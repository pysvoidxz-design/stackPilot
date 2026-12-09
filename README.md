# PTAX Brasil — Monitor Cambial

Painel responsivo e instalável para consultar as taxas de compra e venda do dólar comercial divulgadas pelo Banco Central do Brasil. Inclui gráfico histórico interativo, conversor indicativo e três backends alternativos com o mesmo contrato: Python, C++ e Rust.

## Linguagens do repositório

| Linguagem/tecnologia | Aplicação |
| --- | --- |
| HTML5 | Documento semântico e acessível (`index.html`) |
| CSS3 | Interface responsiva, modo toque e preferências do sistema (`styles.css`) |
| JavaScript ES2022 | API, gráficos Canvas, armazenamento offline e PWA (`app.js`, `sw.js`) |
| Python 3.11+ | Backend FastAPI (`backend/python/`) |
| C++20 | Backend Crow (`backend/cpp/`) |
| Rust 1.78+ | Backend Axum (`backend/rust/`) |
| SVG / JSON | Identidade vetorial e manifesto PWA |

## Experiência multiplataforma

A interface é um Progressive Web App: funciona em navegadores atuais para Android, Windows, macOS e Linux. Em Android e navegadores desktop compatíveis pode ser instalada a partir do menu do navegador. O layout suporta telas pequenas, áreas seguras de dispositivos móveis, navegação por teclado, leitores de tela, redução de movimento e alto contraste do sistema.

O service worker guarda apenas a estrutura estática do aplicativo; nunca coloca respostas da PTAX em cache offline. A última série consultada é guardada localmente no navegador e pode ser exibida como referência quando a rede falha. A interface indica explicitamente quando usa dados salvos. A instalação e o service worker exigem HTTPS ou `localhost`.

## Recursos

- Taxas PTAX de compra e venda com a data/hora do último boletim.
- Gráfico histórico responsivo em Canvas, com tooltip por toque, mouse e teclado.
- Intervalos de 7, 30, 90, 180 ou 365 dias.
- Conversão de BRL para USD baseada na taxa de venda, sem tarifas estimadas.
- Atualização automática a cada minuto, ao retornar à aba e sob demanda.
- Fallback direto para a API pública quando o endpoint local não estiver disponível.
- Tabela acessível com até 150 boletins recentes.
- PWA instalável e shell estático disponível offline.
- Backends equivalentes opcionais em Python, C++ e Rust.
- Sem fontes externas, frameworks de frontend ou dependências de build.

## Executar a interface

Requer Python 3 (apenas para servir arquivos estáticos) ou qualquer servidor HTTP estático. Na raiz do projeto:

```bash
python -m http.server 8080
```

Abra `http://localhost:8080`. No Windows, o comando pode ser `py -m http.server 8080`. O site consulta primeiro `/api/quotes` na mesma origem e, se indisponível, tenta a API pública do BCB diretamente. A conectividade do navegador com o domínio externo pode depender de CORS e da política da rede.

### Scripts de inicialização

- Windows PowerShell: `./scripts/start-windows.ps1`
- macOS/Linux: `./scripts/start-unix.sh` (execute `chmod +x scripts/start-unix.sh` uma vez, se necessário)

Os scripts iniciam servidor estático na porta 8080 e não exigem privilégios administrativos.

## Backends opcionais

Escolha **um** serviço; todos usam `HOST` e `PORT` e oferecem `GET /api/health` e `GET /api/quotes?days=30`. Para uma origem única, configure proxy reverso do servidor estático para `/api/` conforme [implantação](docs/DEPLOYMENT.md).

### Python / FastAPI

```bash
cd backend/python
python -m venv .venv
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8000
```

### Rust / Axum

```bash
cd backend/rust
cargo run --release
```

### C++20 / Crow

Instale CMake 3.20+, compilador C++20, libcurl, nlohmann-json e Crow 1.2 como pacote CMake. Depois:

```bash
cmake -S backend/cpp -B backend/cpp/build
cmake --build backend/cpp/build --parallel
```

O executável fica em `backend/cpp/build/ptax-api` (Linux/macOS) ou `backend\\cpp\\build\\Release\\ptax-api.exe` (Windows com gerador Visual Studio). A disponibilidade de dependências nativas varia por sistema; a interface estática não depende de compilar backends.

## Contrato API

- `GET /api/health` retorna o estado do processo e o fornecedor.
- `GET /api/quotes?days=30` retorna o envelope OData do BCB (`value` contém boletins); `days` aceita de 1 a 365.
- O cache de servidor tem curta duração. Dados do fornecedor podem não existir em feriados e fins de semana.

Detalhes e exemplo de respostas em [docs/API.md](docs/API.md). Arquitetura em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); implantação em [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Testes locais

```bash
python -m unittest discover -s tests -v
```

Os testes verificam o contrato estático do painel e a presença das três implementações. Para validar cada backend, instale as dependências indicadas em seu diretório e execute o compilador/runtime correspondente.

## Estrutura

```text
.
├── index.html                 interface semântica
├── styles.css                 design responsivo e acessível
├── app.js                     consultas, gráficos e armazenamento local
├── sw.js                      cache do shell PWA
├── manifest.webmanifest       configuração instalável
├── assets/logo.svg            símbolo inspirado nas cores nacionais
├── backend/{python,cpp,rust}  servidores equivalentes PTAX
├── docs/                      API, arquitetura e implantação
├── scripts/                   inicialização Windows e Unix
└── tests/                     verificações de contrato
```

## Fonte dos dados

- [API PTAX OData — Banco Central](https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata)
- [Dólar americano — todos os boletins diários](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios)
- [Recurso de dados PTAX](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios/resource/472f1280-edb1-4cc2-ba36-7bfdd04c1fef)

As consultas são atualizadas pelo cliente a cada minuto, mas a frequência de publicação é definida pelo Banco Central. O gráfico representa boletins publicados; não é feed financeiro intradiário nem cotação de execução.

## Licença

MIT. Consulte [`LICENSE`](LICENSE).
