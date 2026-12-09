# Implantação e desenvolvimento

## Interface e API na mesma origem

A aplicação web chama `/api/quotes`. Em produção, sirva os arquivos estáticos no proxy de entrada e encaminhe `/api/*` a uma das implementações. Exemplo conceitual Nginx:

```nginx
location / {
    root /srv/ptax-pulse;
    try_files $uri $uri/ /index.html;
}
location /api/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

O bloco `proxy_pass` deve encaminhar a rota completa ao backend. Configure TLS no servidor de borda.

## Variáveis de ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Endereço de bind dos backends |
| `PORT` | `8000` | Porta HTTP |
| `CORS_ORIGINS` | `*` (Python) | Origens separadas por vírgula para FastAPI |

Não exponha um servidor de desenvolvimento diretamente à internet. Ajuste CORS e bind para o seu ambiente.

## Python

Use Python 3.11+, instale `backend/python/requirements.txt` e execute `uvicorn app:app --host 0.0.0.0 --port 8000` a partir de `backend/python/`.

## Rust

Use toolchain Rust 1.78+ e execute `cargo build --release` em `backend/rust/`. Inicie o binário com `HOST=0.0.0.0 PORT=8000 ./target/release/ptax-pulse-api`.

## C++

Instale CMake 3.20+, compilador C++20, Crow 1.2, libcurl e nlohmann-json. Gere e compile com os comandos indicados no README. Crow deve estar disponível como pacote CMake (`CrowConfig.cmake`).

## Observabilidade

A rota `/api/health` serve como verificação de processo. As falhas de consulta ao fornecedor retornam 502 com JSON `detail`; os detalhes internos de rede não devem ser usados como telemetria de alta cardinalidade. Registre métricas e logs no proxy ou runtime de produção.
