# PTAX Pulse

Painel de câmbio USD/BRL com cotação oficial do Banco Central do Brasil. O repositório contém a aplicação web e **três implementações de backend intercambiáveis**, em Python, C++ e Rust. Todas implementam o mesmo contrato HTTP; escolha uma para executar, ou use o fallback público do navegador.

## Linguagens e tecnologias

| Linguagem | Uso no projeto | Implementação |
| --- | --- | --- |
| HTML5 | Estrutura acessível do painel | `index.html` |
| CSS3 | Layout responsivo e identidade visual | `styles.css` |
| JavaScript ES2022 | Interface, gráfico Canvas e sincronização | `app.js` |
| Python 3.11+ | API proxy com FastAPI e HTTPX | `backend/python/` |
| C++20 | API proxy com Crow, libcurl e nlohmann/json | `backend/cpp/` |
| Rust 1.78+ | API proxy com Axum e Reqwest | `backend/rust/` |

## Funcionalidades

- Taxas PTAX de compra e venda do dólar comercial.
- Série histórica em gráfico Canvas interativo e adaptável a telas menores.
- Períodos de 7, 30, 90 e 180 dias.
- Conversão informativa de BRL para USD usando a cotação de venda.
- Atualização automática a cada 60 segundos e atualização manual.
- Backend opcional em três linguagens, com API consistente e cache curto.
- Consulta direta ao serviço público PTAX caso o proxy local não esteja ativo.

## Início rápido: interface sem backend

Sirva os arquivos estáticos com qualquer servidor HTTP:

```bash
python -m http.server 8080
```

Abra `http://localhost:8080`. O navegador consulta a API pública do Banco Central diretamente. O endereço da aplicação e a API precisam permitir a conexão de rede; sem o backend local, o navegador pode ser limitado por CORS ou indisponibilidade da origem.

## Executar com backend Python

```bash
cd backend/python
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8000 --reload
```

Sirva a raiz do projeto em outra janela (`python -m http.server 8080`) e abra `http://localhost:8080`. A interface tenta `/api/quotes` na própria origem; para usar um backend em outra porta, configure o proxy reverso descrito em `docs/DEPLOYMENT.md`.

## Executar com backend Rust

```bash
cd backend/rust
cargo run
```

O serviço escuta em `127.0.0.1:8000` por padrão. Configure `HOST` e `PORT` para alterar endereço e porta.

## Executar com backend C++

Requisitos: CMake 3.20+, compilador C++20, libcurl, `nlohmann-json` e Crow 1.2 instalados no sistema.

```bash
cmake -S backend/cpp -B backend/cpp/build
cmake --build backend/cpp/build --parallel
./backend/cpp/build/ptax-api
```

O servidor escuta em `127.0.0.1:8000` por padrão. Configure `HOST` e `PORT` para alterar endereço e porta.

## Contrato HTTP

Todas as implementações oferecem:

- `GET /api/health` — estado do serviço e fornecedor.
- `GET /api/quotes?days=30` — série PTAX para o intervalo, com `days` entre 1 e 365.

A resposta de `/api/quotes` preserva o envelope OData do BCB (`value` contém os boletins), facilitando o uso pelo painel e por clientes externos. Exemplos de `curl` e esquema estão em `docs/API.md`.

## Atualização e limites dos dados

A página consulta uma vez ao abrir e, em seguida, a cada 60 segundos. O backend usa cache curto para reduzir requisições repetidas, enquanto o botão de atualização força nova consulta. O período é histórico em dias corridos. O Banco Central pode não publicar boletins em fins de semana e feriados; nesse caso, o último registro pode ter data anterior. Nenhuma implementação pode prometer dados futuros ou atualização de mercado fora do calendário de publicação do BCB.

## Estrutura do repositório

```text
.
├── index.html
├── styles.css
├── app.js
├── backend/
│   ├── python/       # FastAPI + HTTPX
│   ├── cpp/          # C++20 + Crow + libcurl
│   └── rust/         # Axum + Reqwest
├── docs/
│   ├── API.md
│   ├── ARCHITECTURE.md
│   └── DEPLOYMENT.md
└── tests/
    └── test_frontend_contract.py
```

## Fontes oficiais

- [API PTAX — Banco Central do Brasil](https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata)
- [Dólar americano — todos os boletins diários](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios)
- [Recurso de dados PTAX](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios/resource/472f1280-edb1-4cc2-ba36-7bfdd04c1fef)

## Licença

MIT. Consulte `LICENSE`.
