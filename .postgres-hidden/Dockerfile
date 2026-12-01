FROM node:22-alpine AS build
WORKDIR /app
COPY package.json .npmrc ./
RUN npm install
COPY . .
ARG VITE_LOCAL_AUTH=true
ENV VITE_LOCAL_AUTH=${VITE_LOCAL_AUTH}
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/build-server ./build-server
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node", "build-server/server.cjs"]
