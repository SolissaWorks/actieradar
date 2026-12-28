-- Adverteerders, versies van hun advertentie en het logboek.
CREATE TABLE adverteerder (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  naam TEXT NOT NULL,
  email TEXT UNIQUE,                    -- leeg = kan nog niet inloggen
  geblokkeerd INTEGER NOT NULL DEFAULT 0,
  live INTEGER REFERENCES versie(id),   -- de goedgekeurde versie die nu in de app staat
  gemaakt TEXT NOT NULL
);
-- Een versie verandert nooit van inhoud: elke wijziging is een nieuwe rij.
CREATE TABLE versie (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  adverteerder INTEGER NOT NULL REFERENCES adverteerder(id),
  titel TEXT NOT NULL,
  tekst TEXT NOT NULL,
  link TEXT NOT NULL,
  foto TEXT NOT NULL,
  begin TEXT NOT NULL,
  eind TEXT,
  status TEXT NOT NULL CHECK (status IN ('wacht','goed','af','ingetrokken')),
  reden TEXT NOT NULL DEFAULT '',
  gemaakt TEXT NOT NULL
);
CREATE INDEX versie_adverteerder ON versie(adverteerder);
CREATE INDEX versie_foto ON versie(foto);
CREATE UNIQUE INDEX versie_een_wacht ON versie(adverteerder) WHERE status = 'wacht';
CREATE TABLE logboek (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tijd TEXT NOT NULL,
  door TEXT NOT NULL,
  adverteerder INTEGER,
  wat TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT ''
);
-- De twee advertenties die nu in de app staan. De foto's zet de workflow in R2.
INSERT INTO adverteerder (id, naam, gemaakt) VALUES (1, 'Dushi Snackbox', '2026-12-28T12:00:00.000Z'), (2, 'ingat.dulu', '2026-12-28T12:00:00.000Z');
INSERT INTO versie (id, adverteerder, titel, tekst, link, foto, begin, eind, status, gemaakt) VALUES
  (1, 1, 'Dushi Snackbox', 'Curaçaose snacks en snackboxen, ophalen in Almere', 'https://www.dushi-snackbox.nl/', 'start-dushisnackbox.jpg', '2026-12-22', NULL, 'goed', '2026-12-28T12:00:00.000Z'),
  (2, 2, 'ingat.dulu', 'Bekijk deze pagina op Instagram', 'https://www.instagram.com/ingat.dulu/', 'start-ingatdulu.jpg', '2026-12-22', NULL, 'goed', '2026-12-28T12:00:00.000Z');
UPDATE adverteerder SET live = id;
INSERT INTO logboek (tijd, door, adverteerder, wat, details) VALUES
  ('2026-12-28T12:00:00.000Z', 'start', 1, 'overgenomen uit de app', ''), ('2026-12-28T12:00:00.000Z', 'start', 2, 'overgenomen uit de app', '');
