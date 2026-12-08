CREATE TABLE site_stats (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    total INTEGER NOT NULL DEFAULT 0
);

INSERT INTO site_stats (id, total)
VALUES (1, 0);
