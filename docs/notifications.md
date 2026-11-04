# Τοπικές ειδοποιήσεις ραντεβού

Υλοποιήθηκαν επιβεβαίωση, μεταφορά και ακύρωση με ελληνικό απλό κείμενο, κωδικό ραντεβού, σωστή τοπική ώρα, υπηρεσία, κουρέα, αρχική τιμή/διάρκεια και ιδιωτικό σύνδεσμο διαχείρισης. Η μεταφορά δείχνει και την προηγούμενη ώρα. Δεν περιλαμβάνονται στοιχεία άλλων ραντεβού. Το email παραμένει προαιρετικό· χωρίς αυτό δεν δημιουργείται notification job.

## Εκτέλεση και προβολή

1. `npm run infra:up`
2. `npm run db:migrate`
3. `npm run dev:api` και `npm run dev:web`
4. Καταχώριση φανταστικού ραντεβού με email π.χ. fictional@example.invalid.
5. Άνοιγμα [τοπικού Mailpit](http://127.0.0.1:58025). Αν έχει αλλαχτεί το MAILPIT_HTTP_PORT, χρησιμοποιείται η αντίστοιχη θύρα.

Ο worker ξεκινά αυτόματα μετά τον έλεγχο ταυτότητας εγκατάστασης και την εκκίνηση του API, ελέγχει την ουρά περίπου ανά 2 δευτερόλεπτα και σταματά πριν κλείσει η σύνδεση βάσης. Το API πρέπει να τρέχει για τις αποστολές. `npm run notifications:status` δείχνει μόνο πλήθη pending/processing/sent/failed, χωρίς πελατειακά στοιχεία.

Το Mailpit χρησιμοποιείται μέσω του [επίσημου Send API](https://mailpit.axllent.org/docs/usage/sending-messages/). Το MailTransport είναι ανεξάρτητη συνάρτηση, ώστε αργότερα να προστεθεί άλλος provider, π.χ. Brevo. Η τρέχουσα υλοποίηση δέχεται αποκλειστικά HTTP loopback origin, απορρίπτει redirects και δεν έχει SMTP relay ή παραγωγικά διαπιστευτήρια. Δεν αποστέλλονται πραγματικά email. Τα μηνύματα χαρακτηρίζονται δοκιμαστικά. Το Mailpit μπορεί να χάσει το περιεχόμενό του αν αναδημιουργηθεί το container· η ουρά στην PostgreSQL παραμένει μόνιμη.

## Αξιοπιστία

- AFTER INSERT trigger σε appointment_events δημιουργεί ένα job ανά event στην ίδια συναλλαγή. Rollback του ραντεβού αναιρεί και το job. Δεν δημιουργείται δεύτερο event/job από idempotent επανάληψη δημιουργίας, μεταφοράς ή ακύρωσης.
- Το payload κρατά snapshot των στοιχείων τη στιγμή του γεγονότος. Η ουρά δεν ξαναδιαβάζει νεότερη κατάσταση ώστε μια καθυστερημένη επιβεβαίωση να μετατραπεί κατά λάθος σε ακύρωση. Δεν γίνεται backfill παλαιών γεγονότων κατά το migration.
- Ο ιδιωτικός σύνδεσμος παράγεται μόνο κατά την αποστολή με το μυστικό εγκατάστασης και την ίδια HMAC μέθοδο των κρατήσεων. Το token δεν αποθηκεύεται στο job ή στα logs. Τα payloads περιέχουν email/όνομα και αντιμετωπίζονται ως ιδιωτικά δεδομένα βάσης.
- Claim με SKIP LOCKED, μοναδικό lease token και lease 60 δευτερολέπτων. Δύο workers δεν αναλαμβάνουν το ίδιο ενεργό job. Τα γεγονότα κάθε ραντεβού αποστέλλονται κατά σειρά. Μετά από διακοπή ένα ληγμένο lease μπορεί να ανακτηθεί. Παλιός worker δεν μπορεί να επιβεβαιώσει νεότερο lease.
- HTTP timeout 10 δευτερολέπτων. Οι αποτυχίες γίνονται pending με καθυστέρηση 5/10/20/40 δευτερολέπτων· μετά από 5 αποτυχημένες προσπάθειες γίνονται failed για έλεγχο. Ένα αποτυχημένο terminal job δεν εμποδίζει τα μεταγενέστερα γεγονότα. Δεν υπάρχει ακόμη κουμπί επανυποβολής στη διαχείριση.
- Η κράτηση επιβεβαιώνεται ανεξάρτητα από τον worker. Διακοπή ή αποτυχία Mailpit δεν διαγράφει, δεν ακυρώνει και δεν επαναφέρει το ραντεβού. Logs μόνο γενικού σφάλματος και last_error=delivery_failed, χωρίς διευθύνσεις, περιεχόμενο ή provider response.

Η παράδοση είναι at least once: σε διακοπή μετά την παραλαβή από τον provider αλλά πριν από το sent commit μπορεί να παραληφθεί διπλό email. Το σταθερό Message-ID βοηθά στην αναγνώριση αλλά δεν εγγυάται από μόνο του deduplication στον παραλήπτη. Πριν από παραγωγή χρειάζεται provider idempotency/reconciliation και παρακολούθηση της ουράς. Δεν ισχυριζόμαστε exactly-once εξωτερική αποστολή.

## Έλεγχοι

`npm test`: 47 tests συνολικά, με επιπλέον ελέγχους ελληνικών templates/ώρας, σταθερού token/Message-ID, αποκλεισμού απομακρυσμένων origins και καταγραφής επιτυχίας/αποτυχίας worker.

`npm run db:verify-bookings` και αμέσως μετά `npm run db:verify-notifications`: δημιουργούν/χρησιμοποιούν ανεξάρτητη φανταστική δοκιμαστική βάση. Ελέγχουν snapshots, transactional rollback, μοναδικά jobs, σειρά και παράλληλα claims, retry delay, lease recovery, stale acknowledgement, τελική αποτυχία και τρία πραγματικά τοπικά Mailpit μηνύματα με ίδιο token. Η κύρια βάση δεν δέχεται δοκιμαστικές κρατήσεις. Οι δοκιμαστικές βάσεις και τα μηνύματα παραμένουν χωρίς αυτόματη διαγραφή.

## Επόμενα

Optional business messages, owner queue/retry UI and a production provider remain. The current implementation includes the three immediate appointment events and 24-hour reminders.

## Implemented: 24-hour reminders

The reminder feature is implemented. Each confirmed appointment with an email and more than 24 hours of advance notice receives one reminder job per appointment version, due at start_at minus 24 elapsed hours. The calculation remains exactly 86,400 seconds across DST changes. Migration 0012 also schedules existing eligible future appointments once, without replaying immediate event emails.

Creation, rescheduling and cancellation update reminder jobs in the same booking transaction. Rescheduling cancels the previous pending/processing reminder and schedules the new version. Cancellation also cancels reminder retries. Jobs are retained with status cancelled for history. Appointments created or moved within 24 hours receive only their immediate confirmation/update, without a late reminder.

Future reminders never block immediate event emails. A due reminder may be delivered after worker recovery only while the appointment remains in the future and its confirmed version still matches. Expired or superseded reminders are cancelled. The template states the actual appointment date/time and avoids promising that it is tomorrow.

Before delivery, the repository validates the lease, appointment status, version and original start time. A shared appointment row lock remains held until Mailpit accepts the message. Concurrent rescheduling/cancellation therefore commits either before delivery, causing it to be skipped, or after delivery. A mutation may wait for the bounded provider call, subject to the existing database timeout; failure preserves the appointment. External delivery remains at least once, with the previously documented uncertain-acknowledgement duplicate risk.

`npm run db:verify-reminders`, after a fresh `npm run db:verify-bookings` and optionally `npm run db:verify-notifications`, checks scheduling, exact 24 hours/DST, transactional rollback, failed moves, reschedule/replay, cancellation after claim, cancellation of retries, concurrent send/cancel with a verified lock wait, short-notice creation, movement into the 24-hour window, expiration and a real local Mailpit reminder. Only fictional test jobs have their due times advanced to avoid waiting 24 hours. No master appointments are changed.

Current unit/API test total: 47. Remaining notification work: optional business messages, owner queue/retry UI and a production provider. Next platform milestone: live dashboard updates and reconnection synchronization.
