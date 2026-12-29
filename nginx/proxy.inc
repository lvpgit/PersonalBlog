client_max_body_size 6m;

# 通过 Docker DNS 按需解析，替换前端容器时不必重启 Nginx。
resolver 127.0.0.11 valid=1s ipv6=off;
set $nuxt http://frontend:3000;
proxy_connect_timeout 1s;

# 保留外部端口，确保分享链接、RSS 和站点地图使用访客实际访问的地址。
proxy_http_version 1.1;
proxy_set_header Connection "";
proxy_set_header Host $http_host;
proxy_set_header X-Forwarded-Host $http_host;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header Forwarded "";
proxy_set_header X-Forwarded-Port "";

# 只缓存带指纹的构建产物，保留 Nuxt 的有效期与压缩格式协商。
location ~ ^/_nuxt/[^/]+\.(js|css|woff2)$ {
    proxy_pass $nuxt;
    proxy_cache assets;
    proxy_cache_lock on;
    add_header X-Asset-Cache $upstream_cache_status;
}

# Nuxt 处理页面、管理端专用接口和同源 API 转发。
location / {
    proxy_pass $nuxt;
}
