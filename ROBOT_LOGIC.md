# Lógica de Prioridades do Robô PJES

Este documento detalha como o algoritmo de inteligência do **EscalasPJES** decide a distribuição dos plantões extras.

## 1. Hierarquia de Modalidades (Serviços)
O processamento ocorre de forma cronológica (dia a dia). Dentro de cada dia, a prioridade de preenchimento das vagas segue a **ordem de seleção**:
- Se você selecionar "RURAL" antes de "MP" no gerador, o robô tentará completar todo o efetivo da RURAL antes de alocar qualquer policial para o MP naquele dia.

## 2. Sistema de Pontuação (Candidatos)
Para cada vaga, o robô avalia todos os voluntários e atribui uma pontuação baseada em:

### A. Nivelamento Geral (Peso Crítico)
- **Objetivo:** Garantir que todos os voluntários terminem o mês com uma quantidade de cotas equilibrada.
- **Lógica:** Policiais com menos cotas acumuladas no mês ganham prioridade máxima.

### B. Justiça no Plantão Noturno
- **Objetivo:** Evitar que o mesmo policial seja escalado em muitos turnos de noite.
- **Lógica:** Se o turno for noturno, o sistema penaliza quem já trabalhou muitas noites, dando preferência a quem teve mais serviços diurnos.

### C. Prioridade de Folga (P1)
- **Lógica:** O robô integra-se ao módulo P1 e concede pontos extras (+500 pts) se o dia atual for o dia de folga preferencial do policial (1ª ou 2ª folga, conforme definido nas regras de escalonamento).

### D. Agrupamento (Opcional)
- **Lógica:** Se a regra de espaçamento for definida como "Consecutivo", o robô dá um bônus (+300 pts) para quem trabalhou no dia anterior, facilitando a criação de blocos de serviço para o mesmo policial.

### E. Prioridade de Localidade (Prata da Casa) [NOVO]
- **Lógica:** O robô cruza palavras-chave entre a **Unidade P1** do policial (ex: "GT TRINDADE") e o **Nome da Modalidade** (ex: "FÓRUM DE TRINDADE").
- **Bônus:** Se houver match de cidade, o policial ganha **+200 pts**, passando na frente de quem vem de outras cidades (redução de custos e logística).

### F. Bônus de "Fome de Cota" [NOVO]
- **Lógica:** Prioriza quem ainda tem mais saldo de cota para atingir o seu limite solicitado. Isso ajuda a garantir que quem pediu mais serviços tenha a chance de completá-los antes de quem pediu pouco.

## 3. Modo de Recuperação (Garantia de Preenchimento) [NOVO]
Para evitar que vagas fiquem vazias por excesso de rigor nas regras de folga:
1. O robô tenta preencher a vaga seguindo **todas as regras estritas** (espaçamento, folgas, etc).
2. Se não encontrar ninguém, ele entra em **Modo Relaxado**, ignorando apenas as regras de espaçamento de dias, mas mantendo as regras críticas (Limite de Cota, Conflito P1 e Motorista).

## 4. Feedback Visual no Quadro
- **Verde:** Vaga preenchida com sucesso.
- **Vermelho Pulsante:** Déficit de pessoal (vaga que deveria ter sido preenchida mas não encontrou voluntário compatível).

## 5. Critério de Desempate (Antiguidade)
Caso dois candidatos tenham exatamente a mesma pontuação, o robô utiliza a ordem da lista de pessoal como desempate. Como a lista é ordenada por **Posto/Graduação**, a prioridade natural segue a hierarquia militar:
1. Oficiais (por ordem de posto)
2. Praças (por ordem de graduação)
3. Ordem alfabética (em caso de mesma graduação)

---
*Este documento é uma referência técnica para o funcionamento do algoritmo `pjesAlgorithm.ts`.*
