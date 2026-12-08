# MULTILOJAS — Especificação de Segurança Firestore (Phase 0)

## 1. Invariantes de Dados (Multi-Tenant Isolation)
1. **Isolamento Estrito por Estabelecimento (`storeId`)**: Nenhum lojista ou funcionário pode ler ou gravar documentos de um `storeId` ao qual não pertence como proprietário ou membro ativo em `/stores/{storeId}/members/{uid}`.
2. **Proibição de Auto-Promoção a Super Admin**: Usuários comuns não podem criar documentos em `/admins/{uid}` nem definir `role: "super_admin"` em `/users/{uid}`. Apenas o e-mail bootstrap verificado (`casalcurticao29@gmail.com`) ou um Super Admin existente pode gerenciar `/admins`.
3. **Isolamento de PII**: Dados sensíveis pessoais (`email`, `phone`, `cpf`, endereço residencial) ficam em `/users/{uid}/private/info`, legíveis apenas pelo próprio titular ou Super Admin. Dados fiscais/CNPJ e notas administrativas ficam em `/stores/{storeId}/private/legal`.
4. **Integridade Temporal**: Campos `createdAt` e `updatedAt` exigem `request.time` na criação e atualização, e `ownerId`/`storeId` são imutáveis após criação.
5. **Proteção de Rastreamento (`tracking/{trackingId}`)**: O link `ACOMPANHE O PEDIDO` usa um token aleatório de alta entropia; `allow list` é bloqueado (`false`), impedindo enumeração de pedidos em trânsito, e apenas membros da loja podem atualizar coordenadas GPS.

## 2. "Dirty Dozen" Payloads (Vetores de Ataque Bloqueados)
1. **Privilege Escalation (User Profile)**: `users/{uid}` create com `role: "super_admin"` -> `PERMISSION_DENIED`.
2. **Admin Collection Spoofing**: usuário comum tentando `create` em `/admins/{uid}` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Store Read**: Lojista A tentando `get` em `/stores/{storeB}/financial_entries/{id}` -> `PERMISSION_DENIED`.
4. **Cross-Tenant Product Write**: Lojista A tentando `create` em `/stores/{storeB}/products/{id}` com `storeId: storeB` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: `create` em `/stores/{storeA}/products/{id}` incluindo campo fantasma `isAdminApproved: true` -> `PERMISSION_DENIED` (`hasOnly`).
6. **ID Poisoning**: `create` com ID de 1500 caracteres ou caracteres especiais (`../`) -> `PERMISSION_DENIED` (`isValidId`).
7. **PII Leak**: Usuário B tentando `get` em `/users/{userA}/private/info` -> `PERMISSION_DENIED`.
8. **Blanket List Scraping**: Tentativa de `list` em `/tracking` ou `/user_memberships` sem filtro por `uid` -> `PERMISSION_DENIED`.
9. **Immutable Owner Override**: Lojista tentando alterar `ownerId` em `/stores/{storeId}` -> `PERMISSION_DENIED`.
10. **Status Bypass / Suspended Store Abuse**: Lojista de loja suspensa tentando reativar `status: "active"` por conta própria -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Cliente enviando `createdAt` retroativo diferente de `request.time` -> `PERMISSION_DENIED`.
12. **Unverified Email Write**: Token com `email_verified: false` tentando escrever em coleção protegida -> `PERMISSION_DENIED`.
