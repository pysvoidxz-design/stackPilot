# API HTTP

## Base path

Os três servidores expõem os mesmos endpoints na origem em que estão sendo executados. Respostas JSON usam UTF-8. Os erros de upstream são comunicados como HTTP 502; parâmetros inválidos recebem HTTP 400.

### `GET /api/health`

Verifica que o processo está ativo. A verificação não faz uma chamada de rede ao BCB.

```json
{"status":"ok","provider":"Banco Central do Brasil — PTAX"}
```

### `GET /api/quotes?days=30`

Busca a série USD/BRL com `CotacaoDolarPeriodo`. `days` é opcional, padrão `30`, mínimo `1` e máximo `365`. O período é contado em dias corridos até a data UTC atual.

```json
{
  "@odata.context": "...",
  "value": [
    {
      "cotacaoCompra": 5.12,
      "cotacaoVenda": 5.13,
      "dataHoraCotacao": "2026-12-08 13:10:00.000",
      "tipoBoletim": "Fechamento"
    }
  ]
}
```

O envelope de upstream é preservado. Campos adicionais publicados pelo serviço PTAX são repassados sem transformação.

## Exemplo

```bash
curl 'http://127.0.0.1:8000/api/quotes?days=7'
curl 'http://127.0.0.1:8000/api/health'
```

## Cache e upstream

Cada backend armazena em memória a última resposta por intervalo durante 45 segundos. As chamadas são feitas para `CotacaoDolarPeriodo` na API pública do BCB, em formato JSON, com limite de 1000 registros e timeout de rede de 15 segundos (Python/Rust) ou 15 segundos no libcurl (C++). O cache é local ao processo e desaparece ao reiniciar o serviço.
