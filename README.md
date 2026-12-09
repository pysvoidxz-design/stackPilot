# USD/BRL · Cotações oficiais

Painel público e responsivo para consulta das taxas de compra e venda do dólar comercial. Os dados são obtidos diretamente da API PTAX de Dados Abertos do Banco Central do Brasil.

## Tecnologias

- HTML5
- CSS3
- JavaScript ES2022
- Canvas API
- API PTAX / OData do Banco Central do Brasil

## Executar localmente

```bash
python -m http.server 8000
```

Acesse `http://localhost:8000`.

## Atualização dos dados

A aplicação consulta `CotacaoDolarPeriodo` ao ser aberta, ao alterar o período e ao solicitar uma atualização manual. A sincronização automática ocorre a cada cinco minutos. As consultas usam `cache: no-store` para evitar respostas antigas no navegador.

Os boletins oficiais podem não estar disponíveis aos finais de semana e feriados. Nesse caso, o painel apresenta a cotação publicada por último dentro da janela solicitada.

## APIs e recursos oficiais

- [Serviço PTAX — Banco Central](https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata)
- [Dólar americano — todos os boletins diários](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios)
- [Recurso CSV/JSON — boletins PTAX](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios/resource/472f1280-edb1-4cc2-ba36-7bfdd04c1fef)

## Estrutura

- `index.html`: estrutura semântica e componentes visuais.
- `styles.css`: identidade visual responsiva e estados de interface.
- `app.js`: consultas PTAX, conversão, tabela e gráfico Canvas.

## Licença

Distribuído nos termos da licença MIT presente neste repositório.
