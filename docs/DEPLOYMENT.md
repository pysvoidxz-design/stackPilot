# Implantação e desenvolvimento

## Stack recomendada

Use a API Rust/Axum como backend principal. O workspace está na raiz e a execução local é `cargo run --release -p ptax-pulse-api`. Python/FastAPI é mantido como alternativa. Escolha um backend por vez na porta configurada.

## Interface e API na mesma origem

Sirva os arquivos estáticos no proxy de entrada e encaminhe `/api/*` ao backend local. Consulte [`SECURITY.md`](SECURITY.md) para exemplo Nginx com CSP e cabeçalhos defensivos. Configure TLS no servidor de borda; não exponha diretamente um servidor de desenvolvimento à internet.

## Variáveis de ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Endereço de bind do backend |
| `PORT` | `8000` | Porta HTTP |
| `CORS_ORIGINS` | vazio | Origens exatas separadas por vírgulas, somente se necessário |

## Rust

Requer Rust 1.78+. Na raiz do projeto:

```bash
cargo build --release -p ptax-pulse-api
cargo run --release -p ptax-pulse-api
```

## Python

Requer Python 3.11+. Instale `backend/python/requirements.txt` e execute `uvicorn app:app --host 127.0.0.1 --port 8000` dentro de `backend/python/`.

## C++ legado

O backend C++ permanece disponível em `backend/cpp/` para compatibilidade. Consulte `backend/cpp/DEPENDENCIES.md` e os comandos do README; ele não é necessário para executar a versão Rust-first.

## Observabilidade

`/api/health` verifica o processo. Falhas da fonte PTAX retornam HTTP 502 e mensagem genérica; detalhes de rede não são expostos ao cliente.
