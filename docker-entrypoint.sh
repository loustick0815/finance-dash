#!/bin/sh
set -e
# Schema anlegen/aktualisieren, Standardkategorien einmalig einspielen (idempotent), dann starten.
npm run db:migrate
npm run db:seed
exec npm start
