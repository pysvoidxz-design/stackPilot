# stackPilot · PTAX Brasil

Painel web para acompanhar as cotações oficiais de compra e venda do dólar comercial publicadas pelo Banco Central do Brasil. O projeto mantém a interface acessível e responsiva existente, com gráfico histórico, conversor indicativo, armazenamento offline e instalação como PWA.

## Prioridade tecnológica

A API principal agora é Rust (Axum), organizada em um workspace Cargo na raiz. Python/FastAPI continua disponível como implementação alternativa. HTML5, CSS3 e JavaScript ES2022 formam a interface, sem framework de frontend. O backend C++20 foi mantido como implementação histórica opcional para não quebrar integrações existentes.

| Tecnologia | Uso |
| --- | --- |
| Rust | API principal, cache curto, validação e integração com a PTAX |
| Python | API alternativa FastAPI |
| HTML5 | Documento semântico e acessível |
| CSS3 | Layout responsivo |
| JavaScript | Consultas, gráficos Canvas, conversão e PWA |
| C++20 | Backend alternativo legado |
| SVG / JSON | Marca e manifesto instalável |

## Executar

### API Rust (recomendada)

Requer Rust 1.78 ou superior. A partir da raiz:

```bash
cargo run --release -p ptax-pulse-api
```

A API escuta em `127.0.0.1:8000` por padrão. Para servir a interface localmente, em outro terminal execute `python -m http.server 8080` na raiz e abra `http://localhost:8080`. Em produção, configure o proxy reverso para encaminhar `/api/` à API Rust.

Variáveis opcionais:

- `HOST` e `PORT`: endereço de bind e porta (padrões `127.0.0.1` e `8000`).
- `CORS_ORIGINS`: origens exatas separadas por vírgula, somente quando frontend e API estiverem em origens diferentes. Vazio por padrão; não use `*` em produção.

### Backend Python alternativo

```bash
cd backend/python
python -m venv .venv
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8000
```

O Python usa as mesmas variáveis `HOST`, `PORT` e `CORS_ORIGINS`. O CORS fica desativado se nenhuma origem for explicitamente configurada.

## Funcionalidades

- Cotações oficiais PTAX de compra e venda, com horário do boletim.
- Gráfico histórico acessível por ponteiro e teclado e tabela de boletins.
- Intervalos de 7, 30, 90, 180 ou 365 dias.
- Conversão indicativa BRL/USD pela taxa de venda.
- Atualização automática, sob demanda e ao retornar à aba.
- Cache local para consulta offline e shell PWA instalável.
- API `GET /api/health` e `GET /api/quotes?days=30`; `days` aceita de 1 a 365.
- Fallback do navegador para a API pública do Banco Central.

## Segurança do HTML e da aplicação

HTML/CSS/JavaScript entregues ao navegador **não podem ser ocultados ou tornados secretos**: qualquer visitante pode inspecionar os arquivos. A proteção real é reduzir a superfície de ataque e nunca colocar segredos no frontend. A implantação de produção deve servir a interface por HTTPS e aplicar cabeçalhos de segurança no servidor web; consulte [`docs/SECURITY.md`](docs/SECURITY.md). As APIs Rust e Python adicionam cabeçalhos defensivos às respostas, e CORS é fechado por padrão.

A política CSP do exemplo de produção permite apenas recursos locais e a conexão necessária à API PTAX oficial. Se adicionar scripts ou estilos inline/terceiros, revise a política em vez de desativá-la indiscriminadamente.

## Testes

```bash
python -m unittest discover -s tests -v
cargo test --workspace
```

## Estrutura principal

```text
.
├── Cargo.toml                 workspace Rust
├── index.html                 interface semântica
├── styles.css                 estilos responsivos
├── app.js                     consultas, gráficos e PWA
├── sw.js                      cache do shell offline
├── backend/rust/              API principal Axum
├── backend/python/            API alternativa FastAPI
├── backend/cpp/               backend C++ legado
├── docs/                      API, arquitetura e segurança
└── tests/                     testes de contrato existentes
```

## Fonte dos dados

- [API PTAX OData — Banco Central](https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata)
- [Conjunto de dados PTAX — Banco Central](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios)

As cotações refletem os boletins publicados pelo Banco Central e não são um feed financeiro em tempo real.

## Licença

MIT. Consulte [`LICENSE`](LICENSE).
