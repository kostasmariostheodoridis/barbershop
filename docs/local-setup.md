# Τοπική ανάπτυξη

## Εγκατεστημένα
Node.js 24, npm, Next.js, React, TypeScript, Tailwind CSS, Fastify, Zod και Vitest.
Οι εκδόσεις κλειδώνονται στο package-lock.json. Οι βασικές βιβλιοθήκες Next.js, React και Fastify δηλώνουν άδεια MIT στο npm.

## Εντολές από τον φάκελο του έργου
```sh
npm install --cache .npm-cache
npm run dev:web
# Σε δεύτερο terminal:
npm run dev:api
npm run typecheck
npm test
npm run build
```

Ιστοσελίδα: http://127.0.0.1:3000
API health: http://127.0.0.1:3001/health

Το dev:web χρησιμοποιεί Webpack με polling επειδή το Turbopack FSEvent απέτυχε στο παρόν περιβάλλον. Το build επαληθεύτηκε με Turbopack.

## Docker
Το Docker Desktop αντιγράφεται από το επίσημο Apple Silicon installer στο προσωπικό Applications. Η πρώτη εκκίνηση μπορεί να ζητήσει αποδοχή όρων και ρυθμίσεις macOS από τον χρήστη. Δεν χρησιμοποιούμε paid services ούτε λογαριασμό Docker για την εφαρμογή.
Η υποδομή PostgreSQL/Mailpit δεν έχει αρχικοποιηθεί ακόμη.

## Τρέχον όριο
Η αρχική σελίδα παρουσιάζει σταθερά φανταστικά δεδομένα. Δεν υπάρχει ακόμη βάση, authentication, booking engine ή διαχειριστικό.
