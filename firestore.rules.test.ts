// Especificação de testes de regras Firestore para os "Dirty Dozen" payloads.
// Execute com Firebase Emulator Suite quando configurado localmente:
// npx firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Bloqueia auto-promoção para super_admin em /users/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Bloqueia escrita não autorizada em /admins/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Bloqueia leitura financeira cross-tenant entre lojas distintas', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Bloqueia escrita de produto em loja de terceiros', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Bloqueia campos fantasmas (Shadow Update) via hasOnly', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Bloqueia ID poisoning (>128 chars ou caracteres inválidos)', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Bloqueia leitura de PII (/users/{uid}/private/info) por outro usuário', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Bloqueia listagem global em /tracking e /user_memberships', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Bloqueia alteração de ownerId e storeId após criação', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Bloqueia auto-reativação de loja suspensa pelo lojista', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Bloqueia falsificação de createdAt/updatedAt diferente de request.time', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Bloqueia gravações com e-mail não verificado', expected: 'PERMISSION_DENIED' },
] as const;
