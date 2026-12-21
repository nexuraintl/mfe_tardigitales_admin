# Etapa 1: Construcción de la aplicación
FROM node:22-alpine AS build

WORKDIR /app

# Copiar package.json y package-lock.json (si existe)
COPY package*.json ./

# Instalar dependencias
RUN npm install

# Copiar el código fuente
COPY . .

# Construir la aplicación para producción
RUN npx ng build --base-href=/admin/tardigitales/

# Etapa 2: Servidor web con Nginx (imagen non-root, requerida por Cloud Run)
FROM nginxinc/nginx-unprivileged:alpine

# Copiar los archivos construidos desde la etapa anterior
COPY --from=build --chown=nginx:nginx /app/dist/jcc-portal/browser /usr/share/nginx/html

# Copiar configuración personalizada de Nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Script de arranque para generar runtime-config.json desde variables de entorno (DB_GESTION_CLIENT_ID / CLIENT_ID)
USER root
COPY docker-entrypoint/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-runtime-config.sh && chmod +x /docker-entrypoint.d/40-runtime-config.sh && chown nginx:nginx /usr/share/nginx/html
USER nginx

# Cloud Run enruta al puerto 8080 por defecto
EXPOSE 8080

# Comando para iniciar Nginx
CMD ["nginx", "-g", "daemon off;"]
