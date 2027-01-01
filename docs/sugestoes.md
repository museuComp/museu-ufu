# Configuração do formulário de sugestões

Em `localhost`, `127.0.0.1` e `[::1]`, o botão **Enviar sugestão** limpa os campos, remove o anexo e exibe um agradecimento que informa que nenhum dado foi enviado. **Enviar nova sugestão** reabre o formulário com a opção “Geral / Outra”. Mesmo com o endpoint configurado, o teste local não envia dados ao Firebase ou ao Formspree.

Em produção, o agradecimento só aparece após a confirmação do Formspree. Ao iniciar outra sugestão, o formulário mantém a página selecionada no envio anterior.

Nos demais endereços, o portal só exibe o botão flutuante, o menu de sugestões, o atalho e o link no rodapé quando `SUGGESTIONS_ENABLED` está em `true` e o endpoint é válido. A mesma condição vale para o acesso direto à página. Para desativar o recurso sem perder o endereço do Formspree, altere a opção para `false` e gere um novo build.

## Formspree

1. Crie o formulário **Sugestões** no [painel do Formspree](https://formspree.io/forms). Mantenha o formulário de Doações separado.
2. Configure o destinatário das notificações e confirme o endereço de e-mail, se solicitado.
3. Na aba **Integration**, copie a URL completa do formulário. Ela segue o padrão `https://formspree.io/f/<id>`.
4. Cole a URL em `SUGGESTIONS_FORMSPREE_ENDPOINT` no arquivo [enviroment.ts](../enviroment.ts). Esse valor fica visível no navegador. Use apenas a URL de envio, sem credenciais da conta.

O [POST em JSON](https://help.formspree.io/pt-br/articles/building-your-form/submit-forms-with-javascript-ajax/) contém `name`, `email`, `phone`, `page` e `message`. O campo `page` identifica a seção do site, por exemplo `news` ou `games`. Quando há uma imagem, o formulário inclui também `imageUrl`. Se a equipe usar um modelo de e-mail personalizado, confira se ele exibe esse campo.

## Firebase

O formulário usa o projeto padrão de [app.config.ts](../src/app/app.config.ts), **museu-ufu-news**, e o bucket `museu-ufu-news.firebasestorage.app`. Confira se esse é o destino previsto para os anexos do museu.

1. No [console do Firebase](https://console.firebase.google.com/project/museu-ufu-news/storage), confirme que o bucket está ativo. O [Cloud Storage exige o plano Blaze](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024). Confira a conta de faturamento e os alertas de orçamento.
2. Revise as permissões do projeto antes de habilitar o acesso anônimo. Regras que verificam apenas `request.auth != null` também aceitam visitantes autenticados anonimamente. Verifique em especial as coleções e os arquivos que só a equipe pode alterar.
3. Em **Authentication → Sign-in method**, habilite o [provedor anônimo](https://firebase.google.com/docs/auth/web/anonymous-auth). O site usa a sessão do Firebase, se houver, ou abre uma sessão anônima ao enviar uma imagem. O envio sem anexo dispensa essa etapa.
4. Em **Storage → Rules**, incorpore o trecho abaixo ao bloco `match /b/{bucket}/o` das regras existentes. Confira se nenhuma regra mais ampla libera o mesmo caminho. Teste as permissões antes de publicar.

```text
match /suggestions/{uid}/{fileId} {
  function isOwner() {
    return request.auth != null && request.auth.uid == uid;
  }

  allow create: if isOwner()
    && request.resource.size > 0
    && request.resource.size <= 5 * 1024 * 1024
    && request.resource.contentType in ['image/png', 'image/jpeg', 'image/webp'];
  allow get, delete: if isOwner();
}
```

O navegador gera um identificador aleatório para cada imagem. A pasta aparece no primeiro upload. As [regras do Storage](https://firebase.google.com/docs/storage/security/rules-conditions) acima permitem obter o link e apagar o próprio arquivo. Elas não autorizam listar a pasta nem sobrescrever imagens. O tipo informado no upload é um metadado e não garante o conteúdo do arquivo.

**Quem tiver o link de download poderá abrir a imagem.** Restrinja o acesso à caixa de e-mail e ao painel do Formspree. Combine com a equipe o prazo de retenção dos anexos no bucket. Excluir a mensagem no Formspree não apaga o arquivo no Firebase.

## Conferência antes da publicação

Depois de conferir o Firebase, defina `SUGGESTIONS_ENABLED` como `true` em [enviroment.ts](../enviroment.ts) e gere um novo build. Para testar o envio real, use um endereço de homologação fora do localhost. Use dados fictícios e uma imagem sem informações pessoais. Abra `/pt-br/suggestions?page=news` em uma janela privada.

- Envie uma sugestão sem imagem. Confira a seleção de Notícias e o recebimento do e-mail sem o campo `imageUrl`.
- Envie outra com uma imagem de até 5 MB. Abra o link recebido e confira o arquivo em `suggestions/<uid>/<identificador>` no Storage.
- Selecione um arquivo acima do limite ou em formato incompatível. O formulário deve pedir outra imagem ou permitir continuar sem anexo.
- No simulador de regras, confira se outro usuário não consegue ler nem apagar o arquivo pelo caminho no bucket. Apague os dados de teste nos dois serviços ao terminar.

## Falhas no envio

O formulário aguarda até 60 segundos pela autenticação, transferência da imagem e obtenção do link. Ao fim desse prazo, cancela a transferência que ainda estiver em andamento. Se essa etapa falhar, o visitante pode tentar de novo com o mesmo arquivo ou escolher **Enviar sem imagem**. Os campos continuam preenchidos.

A confirmação do Formspree tem um prazo separado de 30 segundos. Se a obtenção do link falhar ou o Formspree recusar o pedido com erro 4xx, o site tenta apagar a imagem. Se a resposta se perder, o pedido expirar ou ocorrer um erro 5xx, a imagem permanece no bucket porque a equipe pode já ter recebido o link. Confira o histórico de envios antes de remover arquivos sem confirmação.
