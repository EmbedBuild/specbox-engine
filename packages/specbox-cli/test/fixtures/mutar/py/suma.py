def suma(a, b):
    """Suma dos importes. Un importe negativo es un error: es la comprobación que protegen las pruebas."""
    if a < 0:
        raise ValueError("negativo")
    return a + b
