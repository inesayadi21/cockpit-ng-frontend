CREATE TABLE app_user (
  id            VARCHAR(64)  PRIMARY KEY,
  name          VARCHAR(80)  NOT NULL UNIQUE,
  team          VARCHAR(80),
  admin         BOOLEAN      NOT NULL DEFAULT FALSE,
  password_hash VARCHAR(100) NOT NULL
);

-- `config` contient les widgets, la grille et les filtres, en JSON : le front les lit et les écrit d'un bloc.
CREATE TABLE dashboard (
  id          VARCHAR(64)   PRIMARY KEY,
  owner_id    VARCHAR(64)   NOT NULL REFERENCES app_user(id),
  name        VARCHAR(200)  NOT NULL,
  description VARCHAR(1000) NOT NULL,
  color       VARCHAR(20)   NOT NULL,
  tags        VARCHAR(2000) NOT NULL,
  access      VARCHAR(40)   NOT NULL,
  status      VARCHAR(20)   NOT NULL,
  archived    BOOLEAN       NOT NULL DEFAULT FALSE,
  config      CLOB          NOT NULL,
  version     INT           NOT NULL DEFAULT 1,
  views       INT           NOT NULL DEFAULT 0,
  created_at  TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at  TIMESTAMP WITH TIME ZONE NOT NULL
);

-- `name` désigne une personne ou une équipe de l'annuaire.
CREATE TABLE dashboard_share (
  dashboard_id VARCHAR(64) NOT NULL REFERENCES dashboard(id) ON DELETE CASCADE,
  name         VARCHAR(80) NOT NULL,
  can_edit     BOOLEAN     NOT NULL,
  PRIMARY KEY (dashboard_id, name)
);

CREATE TABLE dashboard_version (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dashboard_id VARCHAR(64) NOT NULL REFERENCES dashboard(id) ON DELETE CASCADE,
  saved_at     TIMESTAMP WITH TIME ZONE NOT NULL,
  config       CLOB        NOT NULL
);

-- Ce que chacun choisit pour soi, même sur un tableau de bord partagé.
CREATE TABLE dashboard_preference (
  dashboard_id VARCHAR(64) NOT NULL REFERENCES dashboard(id) ON DELETE CASCADE,
  user_id      VARCHAR(64) NOT NULL REFERENCES app_user(id),
  favorite     BOOLEAN     NOT NULL,
  folder       VARCHAR(80),
  PRIMARY KEY (dashboard_id, user_id)
);

CREATE TABLE data_query (
  id         VARCHAR(64)  PRIMARY KEY,
  owner_id   VARCHAR(64)  NOT NULL REFERENCES app_user(id),
  name       VARCHAR(200) NOT NULL,
  shared     BOOLEAN      NOT NULL,
  content    CLOB         NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Pas de lien vers `dashboard` : la trace doit survivre à une suppression.
CREATE TABLE audit_event (
  id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id VARCHAR(64)   NOT NULL REFERENCES app_user(id),
  event   VARCHAR(80)   NOT NULL,
  detail  VARCHAR(2000) NOT NULL,
  at      TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE notification (
  user_id      VARCHAR(64) NOT NULL REFERENCES app_user(id),
  dashboard_id VARCHAR(64) NOT NULL REFERENCES dashboard(id) ON DELETE CASCADE,
  can_edit     BOOLEAN     NOT NULL,
  seen         BOOLEAN     NOT NULL DEFAULT FALSE,
  at           TIMESTAMP WITH TIME ZONE NOT NULL,
  PRIMARY KEY (user_id, dashboard_id)
);
