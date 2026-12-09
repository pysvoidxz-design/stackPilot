# Arquitetura

## Visão geral

O repositório mantém uma aplicação estática no nível superior e três servidores API equivalentes sob `backend/`. Python, C++ e Rust são **alternativas completas**: cada processo implementa `GET /api/health` e `GET /api/quotes?days=N`. Não é necessário iniciar os três ao mesmo tempo.

```text
Navegador
  ├─ index.html + styles.css + app.js
  ├─ tenta GET /api/quotes?days=N na origem
  └─ usa diretamente a API OData PTAX se o proxy n��o estiver disponível

API escolhida
  ├─ backend/python/app.py       FastAPI → HTTPX → PTAX
  ├─ backend/cpp/src/main.cpp    Crow → libcurl → PTAX
  └─ backend/rust/src/main.rs    Axum → Reqwest → PTAX
```

## Caminho da consulta

1. A interface consulta o intervalo selecionado ao carregar a página.
2. O backend valida dias, usa o cache de curta duração ou busca o endpoint OData oficial.
3. O envelope `value` do BCB é repassado ao navegador.
4. JavaScript ordena os boletins por timestamp, atualiza os indicadores e a tabela, e desenha a série de venda no Canvas.
5. A interface repete a leitura a cada 60 segundos, enquanto a aba estiver visível.

## Limites de confiabilidade

A periodicidade do cliente não altera a frequência de publicação do Banco Central. O gráfico representa os boletins retornados pela API, não cotações intradiárias em streaming. Feriados e fins de semana podem deixar a observação mais recente desatualizada em relação à data atual. Cache na memória não é distribuído entre instâncias.

## Segurança e operação

O projeto não coleta credenciais nem dados pessoais. CORS está liberado para facilitar desenvolvimento; em produção, configure a lista `CORS_ORIGINS` no Python e restrinja as origens nos servidores C++/Rust ou por proxy reverso. Use HTTPS no ponto de entrada público e limite requisições conforme a infraestrutura de implantação.
