# Dólar em Foco

Painel responsivo para acompanhar as cotações de compra e venda do dólar comercial (USD/BRL), com dados abertos da API PTAX do Banco Central do Brasil.

## Como executar

É um site estático, sem dependências de build. Abra `index.html` em um navegador ou sirva a pasta com qualquer servidor HTTP estático, por exemplo:

```bash
python -m http.server 8000
```

Acesse `http://localhost:8000`. O navegador precisa ter acesso à internet para consultar a API pública do BCB e carregar as fontes web. Se a API estiver indisponível, o painel informa o erro e permite tentar novamente pelo botão de atualização.

## Dados

O site consulta `CotacaoDolarPeriodo` na API OData PTAX, buscando cotações dentro do período selecionado. Os números são atualizados ao abrir a página, ao mudar o período, ao clicar em atualizar e automaticamente a cada cinco minutos. A API publica boletins em dias úteis; em fins de semana e feriados, a última cotação disponível pode ser de uma data anterior.

- [API PTAX do Banco Central](https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata)
- [Conjunto de dados: dólar americano — todos os boletins diários](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios)
- [Recurso de dados abertos](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios/resource/472f1280-edb1-4cc2-ba36-7bfdd04c1fef)

## Nota

Projeto informativo independente, sem vínculo institucional com o Banco Central do Brasil. O conversor é apenas uma estimativa com base na cotação de venda e não considera tarifas, impostos ou condições oferecidas por instituições financeiras.
