# Imagen de pruebas de `specbox mutar` con PHP (UC-15302): PHP 8.4 CLI con pcov (cobertura para Infection),
# git (Infection lee el diff de la rama) y Composer. No es la imagen de ningún proyecto.
FROM php:8.4-cli
RUN apt-get update \
 && apt-get install -y --no-install-recommends git unzip \
 && rm -rf /var/lib/apt/lists/* \
 && pecl install pcov \
 && docker-php-ext-enable pcov \
 && git config --system --add safe.directory '*'
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
ENV HOME=/tmp COMPOSER_HOME=/tmp/composer
WORKDIR /app
