FROM golang:1.25-alpine AS build
WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download

COPY cmd ./cmd
COPY internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -o /out/admin-api ./cmd/server

FROM alpine:3.22
RUN apk add --no-cache ca-certificates wget \
    && addgroup -S app \
    && adduser -S -G app app
COPY --from=build /out/admin-api /usr/local/bin/admin-api
USER app
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/admin-api"]
