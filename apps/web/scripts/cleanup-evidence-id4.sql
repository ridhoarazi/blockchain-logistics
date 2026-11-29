-- ---------------------------------------------------------------------------
-- Bersihkan data uji lama yang tidak konsisten: evidence id = 4
-- (order 1, stage 'ship', uploader 0x5555… — bukan pihak order tersebut).
--
-- Jalankan MANUAL (tidak otomatis):
--   mysql -u root blockchain_logistics < apps/web/scripts/cleanup-evidence-id4.sql
--
-- Guard: hanya menghapus baris id=4 yang BELUM punya on_chain_tx.
-- ---------------------------------------------------------------------------

USE blockchain_logistics;

SELECT * FROM order_evidence WHERE id = 4;

DELETE FROM order_evidence
WHERE id = 4
  AND on_chain_tx IS NULL;
