# PTAX Pulse

## Monitor cambial brasileiro

Aplicação web responsiva que consulta o serviço público PTAX do Banco Central do Brasil e apresenta as taxas oficiais de compra e venda do dólar comercial americano.

## Tecnologias

- HTML5 sem frameworks
- CSS3 com design responsivo
- JavaScript ES2022
- API PTAX / OData
- Canvas API para gráfico em tempo real
- Intl API para formatação regional

## Recursos

- Consulta direta à API oficial do Banco Central
- Cotação atual de compra e venda
- Conversor BRL/USD baseado na taxa de venda
- Histórico selecionável de 7, 30, 90 ou 180 dias
- Gráfico responsivo com área preenchida e inspeção por cursor
- Atualização automática a cada minuto
- Atualização ao restaurar a aba do navegador
- Atualização manual
- Estados de carregamento e erro
- Tabela com os boletins retornados pela API
- Layout adaptado a desktop, tablet e celular

## Execução

```bash
python -m http.server 8080
```

Depois, acesse `http://localhost:8080`.

## Arquitetura

O projeto utiliza uma arquitetura estática deliberadamente enxuta:

```text
index.html  Estrutura semântica e componentes da interface
styles.css  Sistema visual, responsividade e estados
app.js      Integração PTAX, modelos de dados e renderização
```

## Sincronização

A aplicação solicita `CotacaoDolarPeriodo` ao iniciar, ao alterar o período, ao atualizar manualmente e a cada 60 segundos. A API não publica boletins em todos os horários e datas. Finais de semana e feriados podem apresentar a última cotação disponível.

## Fontes oficiais

- [API PTAX](https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata)
- [Dólar americano — todos os boletins diários](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios)
- [Recurso oficial dos dados](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios/resource/472f1280-edb1-4cc2-ba36-7bfdd04c1fef)

## Licença

MIT.
