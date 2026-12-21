# syntax=docker/dockerfile:1

# DENTORA API — production image for Render (Docker web service).
# Stack: PHP 8.3 (Laravel 13 requires ^8.3), Apache 2.4, PostgreSQL extensions.

FROM php:8.3-apache-bookworm

# System packages + PHP extensions required by Laravel 13, PostgreSQL and uploads.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libpq-dev \
        libzip-dev \
        libonig-dev \
        libpng-dev \
        libjpeg62-turbo-dev \
        libfreetype6-dev \
        unzip \
        poppler-utils \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" \
        pdo_pgsql \
        pgsql \
        mbstring \
        zip \
        gd \
        opcache \
        bcmath \
    && apt-get purge -y --auto-remove \
    && rm -rf /var/lib/apt/lists/*

# Composer binary (build-time dependency resolution only).
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Apache modules needed for Laravel's public/.htaccess and hardening headers.
RUN a2enmod rewrite headers \
    && printf '%s\n' \
        'ServerTokens Prod' \
        'ServerSignature Off' \
        'TraceEnable Off' \
        > /etc/apache2/conf-available/dentora-hardening.conf \
    && a2enconf dentora-hardening

WORKDIR /var/www/html

# Application source (vendor/node_modules/tests/.env* are excluded via .dockerignore).
COPY . .

# Production dependencies only (dev packages are never installed in the image).
# A throwaway APP_KEY is used only for package discovery at build time; the real
# APP_KEY is supplied by the platform at runtime and cached in the entrypoint.
RUN composer install \
        --no-dev \
        --no-interaction \
        --no-progress \
        --prefer-dist \
        --optimize-autoloader \
        --no-scripts \
    && APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= \
        php artisan package:discover --ansi \
    && rm -rf /root/.composer/cache

COPY docker/php.ini /usr/local/etc/php/conf.d/zz-dentora.ini
COPY docker/start.sh /usr/local/bin/dentora-start
RUN chmod +x /usr/local/bin/dentora-start \
    && mkdir -p storage/app/public storage/app/private storage/framework/cache/data \
        storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache

# Render assigns the port through PORT; Apache is configured for it at startup.
ENV PORT=10000
EXPOSE 10000

ENTRYPOINT ["/usr/local/bin/dentora-start"]
