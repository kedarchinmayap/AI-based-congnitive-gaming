# TEMPLATE (not executed in this workspace). Build from the PROJECT ROOT:
#   docker build -f deployment/frontend.Dockerfile \
#     --build-arg VITE_API_BASE_URL=https://api.example.edu/api \
#     -t cognitive-frontend .
FROM node:20-alpine AS build
WORKDIR /srv/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY deployment/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /srv/frontend/dist /usr/share/nginx/html
EXPOSE 80
