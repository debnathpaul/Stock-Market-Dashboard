-- Stock Dashboard schema (MySQL 5.7+)
CREATE DATABASE IF NOT EXISTS stock_dashboard;
USE stock_dashboard;

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100)  NOT NULL,
  email         VARCHAR(150)  NOT NULL UNIQUE,
  password_hash VARCHAR(255)  NOT NULL,          -- bcrypt hash, never plain text
  created_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP
);

-- Cache of the latest stock info fetched from Yahoo Finance
CREATE TABLE IF NOT EXISTS stocks (
  symbol         VARCHAR(20)   PRIMARY KEY,
  name           VARCHAR(200),
  exchange       VARCHAR(50),
  currency       VARCHAR(10),
  last_price     DECIMAL(18,4),
  change_amount  DECIMAL(18,4),
  change_percent DECIMAL(10,4),
  updated_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Which user saved which stock (many-to-many)
CREATE TABLE IF NOT EXISTS watchlist (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  user_id  INT         NOT NULL,
  symbol   VARCHAR(20) NOT NULL,
  added_at TIMESTAMP   DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_user_symbol (user_id, symbol),
  FOREIGN KEY (user_id) REFERENCES users(id)   ON DELETE CASCADE,
  FOREIGN KEY (symbol)  REFERENCES stocks(symbol) ON DELETE CASCADE
);

-- Application record: what users searched for
CREATE TABLE IF NOT EXISTS search_logs (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT          NOT NULL,
  query      VARCHAR(100) NOT NULL,
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
