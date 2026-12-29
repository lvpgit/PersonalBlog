FROM nginx/nginx-unprivileged:1.30.9-alpine AS base
COPY default.conf /etc/nginx/conf.d/default.conf
COPY proxy.inc /etc/nginx/blog-proxy.inc

FROM base AS production
COPY production.conf.template /etc/nginx/templates/site.inc.template

FROM base AS preview
COPY preview.conf /etc/nginx/conf.d/site.inc
