from suma import suma


# Prueba débil sembrada (UC-14802, AC-02): sigue en verde aunque se quite la comprobación del negativo.
def test_suma():
    assert suma(2, 3) == 5
