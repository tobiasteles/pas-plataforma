/** Papéis de usuário. Sem imports de servidor: pode ser usado no middleware e em componentes. */
export type Papel = "student" | "professor" | "admin";

/** Professor ou admin (o admin também pode usar o painel do professor). */
export const ehProfessor = (papel: unknown): boolean => papel === "professor" || papel === "admin";
