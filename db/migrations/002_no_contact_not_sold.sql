-- «Без номера с первой встречи» — не продажа, а скрытое объявление (новости, реклама).
DELETE FROM listing_events WHERE type = 'sold' AND old->>'reason' = 'no_contact';
UPDATE listings SET status = 'removed', extra = (extra - 'sold_reason') || '{"removed_reason": "no_contact"}'
WHERE status = 'sold' AND extra->>'sold_reason' = 'no_contact';
