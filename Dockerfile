FROM nginx:1.21.0-alpine as production
ARG CONF_VERSION
# Copy built assets from builder
COPY build /usr/share/nginx/html
# Add your nginx.conf
COPY docker/${CONF_VERSION} /etc/nginx/conf.d
COPY docker/nginx.conf /etc/nginx/nginx.conf
# Expose port
EXPOSE 80
# Start nginx
CMD ["nginx", "-g", "daemon off;"]