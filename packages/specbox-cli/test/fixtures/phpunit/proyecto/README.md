Proyecto de prueba de `specbox phpunit afectadas` (UC-15401). Se monta sobre `../../mutar/php`
(composer.json, composer.lock, phpunit.xml, src/Suma.php y tests/SumaTest.php), con estos ficheros
encima. La cobertura y la lista de `../cobertura` y `../lista.xml` salen de una ejecución real de
PHPUnit 11.5 con pcov en Docker (`docker run … php vendor/bin/phpunit --coverage-xml cobertura
--list-tests-xml lista.xml`), con el proyecto montado en /app.
