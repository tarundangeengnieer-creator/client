FROM node:24-alpine AS build
WORKDIR /workstation
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_GMAIL_PILOT=false
RUN npm run lint && npm run build

FROM nginxinc/nginx-unprivileged:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workstation/dist /usr/share/nginx/html
