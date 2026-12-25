FROM node:22-alpine AS build

WORKDIR /app
COPY f1-react-dashboard/package.json f1-react-dashboard/package-lock.json ./
RUN npm ci

COPY f1-react-dashboard/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY f1-react-dashboard/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
