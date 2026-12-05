// Suma dos importes. Un importe negativo es un error: es la comprobación que protegen las pruebas.
export function suma(a: number, b: number): number {
  if (a < 0) {
    throw new Error('negativo');
  }
  return a + b;
}
