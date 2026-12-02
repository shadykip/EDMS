FROM php:8.4-fpm-alpine

# Install system dependencies + pdftotext for full-text indexing + shadow for UID/GID alignment
RUN apk add --no-cache \
    postgresql-dev \
    libzip-dev \
    zip \
    unzip \
    git \
    curl \
    poppler-utils \
    shadow \
    $PHPIZE_DEPS

# Install PHP extensions
RUN docker-php-ext-install pdo pdo_pgsql zip fileinfo bcmath pcntl \
    && pecl install redis \
    && docker-php-ext-enable redis

# Align www-data UID/GID with host user (1000:1000) to avoid bind-mount permission conflicts
RUN usermod -u 1000 www-data && groupmod -g 1000 www-data \
    && mkdir -p /var/www/html /home/www-data/.composer \
    && chown -R www-data:www-data /var/www/html /home/www-data

ENV COMPOSER_HOME=/home/www-data/.composer

# Install Composer
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Run as non-root www-data user
USER www-data
