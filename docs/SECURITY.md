# Segurança de implantação

## Limites do frontend

O navegador precisa baixar HTML, CSS e JavaScript para renderizar o site. Portanto, esses arquivos são públicos por natureza: não armazene chaves, senhas, tokens privados ou lógica confidencial neles. CSP ajuda a limitar a execução de conteúdo não autorizado; não impede que alguém leia o código-fonte.

## Cabeçalhos para arquivos estáticos

Configure os cabeçalhos no servidor que entrega `index.html` e os recursos estáticos. Exemplo Nginx (revise o caminho e a política conforme os recursos efetivamente usados):

```nginx
server_tokens off;

add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://olinda.bcb.gov.br; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

location / {
    root /srv/stackPilot;
    try_files $uri $uri/ /index.html;
}

location /api/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Sirva o site e a API por HTTPS. Configure HSTS somente no servidor de borda depois que HTTPS estiver funcional em todo o domínio e subdomínios abrangidos. Não habilite `unsafe-inline` nem `unsafe-eval` na CSP sem necessidade justificada. A CSP acima permite a conexão direta de fallback ao endpoint oficial `olinda.bcb.gov.br`; retire essa origem se o fallback deixar de ser usado.

## API e CORS

As implementações Rust e Python aceitam requisições same-origin sem exigir CORS. Se separar frontend e API, informe origens completas e confiáveis em `CORS_ORIGINS`, separadas por vírgula (por exemplo, `https://painel.example.com`). Não use curinga em produção. Mantenha `HOST=127.0.0.1` quando houver proxy local; exponha o serviço somente quando sua infraestrutura de rede exigir.

As rotas aceitam somente leitura e limitam `days` a 1–365. As respostas não incluem detalhes internos de rede.

## Verificações

- Use HTTPS e mantenha Rust/Python e dependências atualizados.
- Não faça commit de segredos; use variáveis secretas do ambiente de implantação.
- Revise a CSP sempre que adicionar origens, scripts ou estilos.
- Valide cabeçalhos e CORS no ambiente real após configurar o proxy.
