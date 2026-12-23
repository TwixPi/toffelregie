FROM node:22-alpine
WORKDIR /srv
COPY LICENSE ./
COPY app ./app
RUN mkdir daten material && chown node daten
USER node
ENV DATEN=/srv/daten MATERIAL=/srv/material PORT=8080
VOLUME /srv/daten
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD wget -qO- http://127.0.0.1:8080/gesund || exit 1
CMD ["node", "/srv/app/server.js"]
