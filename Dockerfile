FROM node:22-alpine
WORKDIR /app
COPY package.json server.js ./
COPY public ./public
COPY admin ./admin
ENV PORT=3000 DATA_DIR=/data NODE_ENV=production
# RODO: ustaw przy uruchomieniu, np. -e CONTROLLER_NAME="Jan Kowalski" -e CONTACT_EMAIL="kontakt@example.com"
VOLUME /data
EXPOSE 3000
USER node
CMD ["node", "server.js"]
